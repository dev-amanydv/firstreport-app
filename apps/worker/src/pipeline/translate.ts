import {
  and,
  cardTextHash,
  count,
  eq,
  eventTranslations,
  gte,
  inArray,
  llmCalls,
  nameTranslations,
  sql,
  startOfToday,
  storyTranslations,
  summaryTranslations,
  type Db,
} from "@fr/db";
import {
  dayFraction,
  modeLimits,
  translateLanguages,
  TRANSLATION_CHECK_RESERVE_USD,
  TRANSLATION_DAILY_USD,
  TRANSLATION_MAX_WORDS,
  TRANSLATION_MODEL,
  TRANSLATION_SUMMARY_MAX_WORDS,
  TRANSLATION_WINDOW_HOURS,
  TRANSLATIONS_PER_TICK,
  type TargetLang,
} from "@fr/shared";
import type { Gemini } from "../gemini/client.js";
import { googleTranslate, translateWithinCap } from "../googleTranslate.js";
import {
  parseTranslateCheck,
  parseTranslation,
  retryTranslatePrompt,
  TRANSLATE_PROMPT_VERSION,
  translateCheckPrompt,
  translateCheckSchema,
  translatePrompt,
  translateSchema,
  type Translation,
  type TranslationSource,
} from "../prompts/translate.js";
import { validateTranslation } from "./validateTranslation.js";

export type TranslationAttempt = { translation: Translation | null; errors: string[]; retried: boolean; firstErrors: string[] };

// Code checks first; the paid meaning check runs only on a text that passes them.
async function check(gemini: Gemini, lang: TargetLang, source: TranslationSource, raw: unknown) {
  let translation: Translation;
  try {
    translation = parseTranslation(raw, source);
  } catch (error) {
    return { translation: null, errors: [error instanceof Error ? error.message : String(error)] };
  }
  return verify(gemini, lang, source, translation);
}

async function verify(gemini: Gemini, lang: TargetLang, source: TranslationSource, translation: Translation) {
  const errors = validateTranslation(lang, source, translation);
  if (errors.length) return { translation, errors };
  const answer = await gemini.askJson("translate_check", translateCheckPrompt(lang, source, translation), translateCheckSchema, TRANSLATION_MODEL);
  return { translation, errors: parseTranslateCheck(answer) };
}

// One translation and one corrective retry, each checked by code and then by Gemini. Gemini errors propagate.
export async function translateText(gemini: Gemini, lang: TargetLang, source: TranslationSource): Promise<TranslationAttempt> {
  const prompt = translatePrompt(lang, source);
  const schema = translateSchema(source);
  const first = await gemini.askJson("translate", prompt, schema, TRANSLATION_MODEL);
  const checked = await check(gemini, lang, source, first);
  if (!checked.errors.length) return { ...checked, retried: false, firstErrors: [] };

  const second = await gemini.askJson("translate", retryTranslatePrompt(prompt, first, checked.errors), schema, TRANSLATION_MODEL);
  return { ...(await check(gemini, lang, source, second)), retried: true, firstErrors: checked.errors };
}

// The entities the text really names; a card's entity list can hold some that it does not mention.
export function namesIn(entities: string[], text: string) {
  const byKey = new Map(entities.map((name) => [name.trim().toLowerCase(), name.trim()]));
  const escape = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...byKey.values()].filter((name) => name && new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, "iu").test(text));
}

export async function loadKnownNames(db: Db, lang: TargetLang, names: string[]) {
  if (!names.length) return {};
  const rows = await db
    .select({ key: nameTranslations.nameKey, name: nameTranslations.name })
    .from(nameTranslations)
    .where(and(eq(nameTranslations.lang, lang), inArray(nameTranslations.nameKey, names.map((name) => name.toLowerCase()))));
  const byKey = new Map(rows.map((row) => [row.key, row.name]));
  return Object.fromEntries(names.flatMap((name) => (byKey.has(name.toLowerCase()) ? [[name, byKey.get(name.toLowerCase())!]] : [])));
}

async function saveNames(db: Db, lang: TargetLang, newNames: Record<string, string>) {
  const rows = Object.entries(newNames).map(([english, name]) => ({ lang, nameKey: english.toLowerCase(), name }));
  if (rows.length) await db.insert(nameTranslations).values(rows).onConflictDoNothing();
}

type Google = NonNullable<ReturnType<typeof googleTranslate>>;

export type PendingCard = {
  id: string;
  headline: string;
  neutral: string;
  entities: string[];
  hash: string;
  storyId: string | null;
  // Set only when the Story shows its name on cards and has none in this language yet.
  storyLabel: string | null;
};

// Recent published cards with no translation of their current text: news for everyone before news that only one
// state sees, then most outlets first, then newest.
// A failed one is tried again only once the English or the prompt version changes, unless retryFailed.
export async function pendingCards(
  db: Db,
  lang: TargetLang,
  limit: number,
  { windowHours = TRANSLATION_WINDOW_HOURS, retryFailed = false }: { windowHours?: number; retryFailed?: boolean } = {},
) {
  const rows = await db.execute<PendingCard>(sql`
    select events.id, events.headline, events.neutral, events.entities, ${cardTextHash} as hash, events.story_id as "storyId",
      case when s.event_count > 1 and not exists (
        select 1 from story_translations st where st.story_id = s.id and st.lang = ${lang} and st.source_label = s.label
      ) then s.label end as "storyLabel"
    from events left join stories s on s.id = events.story_id
    where events.status = 'published' and events.headline is not null and events.neutral is not null
      and events.first_seen_at > now() - ${windowHours}::int * interval '1 hour'
      and not exists (
        select 1 from event_translations t
        where t.event_id = events.id and t.lang = ${lang} and t.source_hash = ${cardTextHash}
          and (t.status = 'ok' or (not ${retryFailed}::boolean and t.prompt_version = ${TRANSLATE_PROMPT_VERSION}))
      )
    order by events.local_only, (select count(distinct a.source_id) from articles a where a.event_id = events.id) desc, events.first_seen_at desc, events.id
    limit ${limit}
  `);
  return [...rows];
}

export type PendingSummary = { id: string; summary: string; entities: string[] };

// Recent stories so far, only for Events whose card is translated, so an English card never opens a Hindi summary.
async function pendingSummaries(db: Db, lang: TargetLang) {
  const rows = await db.execute<PendingSummary>(sql`
    select ss.id, ss.summary,
      array(select distinct unnest(m.entities) from events m where m.story_id = ss.story_id and m.status = 'published') as entities
    from story_summaries ss
    join events on events.id = ss.as_of_event_id
    join event_translations t on t.event_id = events.id and t.lang = ${lang} and t.status = 'ok' and t.source_hash = ${cardTextHash}
    where events.status = 'published' and ss.created_at > now() - ${TRANSLATION_WINDOW_HOURS}::int * interval '1 hour'
      and not exists (
        select 1 from summary_translations st
        where st.summary_id = ss.id and st.lang = ${lang} and (st.status = 'ok' or st.prompt_version = ${TRANSLATE_PROMPT_VERSION})
      )
    order by ss.created_at desc, ss.id
    limit ${TRANSLATIONS_PER_TICK}
  `);
  return [...rows];
}

export async function translationSpendToday(db: Db) {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${llmCalls.costUsd}), 0)` })
    .from(llmCalls)
    .where(and(inArray(llmCalls.purpose, ["translate", "translate_check"]), gte(llmCalls.createdAt, startOfToday())));
  return Number(row?.total ?? 0);
}

async function cardsLeftToday(db: Db, lang: TargetLang) {
  const { translationsPerDay } = modeLimits();
  if (translationsPerDay === null) return TRANSLATIONS_PER_TICK;
  const [row] = await db
    .select({ done: count() })
    .from(eventTranslations)
    .where(and(eq(eventTranslations.lang, lang), gte(eventTranslations.createdAt, startOfToday())));
  return Math.max(0, Math.min(TRANSLATIONS_PER_TICK, translationsPerDay - (row?.done ?? 0)));
}

export async function cardSource(db: Db, lang: TargetLang, card: PendingCard): Promise<TranslationSource> {
  const names = namesIn(card.entities, `${card.headline}\n${card.neutral}`);
  return {
    headline: card.headline,
    text: card.neutral,
    storyLabel: card.storyLabel,
    names,
    knownNames: await loadKnownNames(db, lang, names),
    maxWords: TRANSLATION_MAX_WORDS,
  };
}

async function translateCard(db: Db, gemini: Gemini, lang: TargetLang, card: PendingCard) {
  const { translation, errors } = await translateText(gemini, lang, await cardSource(db, lang, card));
  return saveCard(db, lang, card, translation, errors);
}

// Google's translation of a card, held to the same checks. It knows none of our name spellings and gives none back, so
// only names already on the list are looked for; Gemini's check covers the rest. null = no free characters left now.
async function translateCardWithGoogle(db: Db, gemini: Gemini, google: Google, lang: TargetLang, card: PendingCard, now: Date) {
  const texts = await translateWithinCap(db, google, lang, card.id, [card.headline, card.neutral], now);
  if (!texts) return null;
  const knownNames = await loadKnownNames(db, lang, namesIn(card.entities, `${card.headline}\n${card.neutral}`));
  const source = { headline: card.headline, text: card.neutral, storyLabel: null, names: Object.keys(knownNames), knownNames, maxWords: TRANSLATION_MAX_WORDS };
  const translation = { headline: texts[0]!, text: texts[1]!, storyLabel: null, newNames: {} };
  const { errors } = await verify(gemini, lang, source, translation);
  return saveCard(db, lang, card, translation, errors);
}

export async function saveCard(db: Db, lang: TargetLang, card: PendingCard, translation: Translation | null, errors: string[]) {
  const ok = !!translation && !errors.length;
  // A failed attempt keeps its text for the admin; it is never served.
  const row = {
    status: ok ? ("ok" as const) : ("failed" as const),
    headline: translation?.headline ?? null,
    neutral: translation?.text ?? null,
    sourceHash: card.hash,
    errors,
    promptVersion: TRANSLATE_PROMPT_VERSION,
    createdAt: new Date(),
  };
  await db
    .insert(eventTranslations)
    .values({ eventId: card.id, lang, ...row })
    .onConflictDoUpdate({ target: [eventTranslations.eventId, eventTranslations.lang], set: row });
  if (!ok) return errors;

  await saveNames(db, lang, translation.newNames);
  if (card.storyId && card.storyLabel && translation.storyLabel) {
    const label = { sourceLabel: card.storyLabel, label: translation.storyLabel };
    await db
      .insert(storyTranslations)
      .values({ storyId: card.storyId, lang, ...label })
      .onConflictDoUpdate({ target: [storyTranslations.storyId, storyTranslations.lang], set: label });
  }
  return [];
}

export async function summarySource(db: Db, lang: TargetLang, summary: PendingSummary): Promise<TranslationSource> {
  const names = namesIn(summary.entities, summary.summary);
  return {
    headline: null,
    text: summary.summary,
    storyLabel: null,
    names,
    knownNames: await loadKnownNames(db, lang, names),
    maxWords: TRANSLATION_SUMMARY_MAX_WORDS,
  };
}

async function translateSummary(db: Db, gemini: Gemini, lang: TargetLang, summary: PendingSummary) {
  const { translation, errors } = await translateText(gemini, lang, await summarySource(db, lang, summary));
  return saveSummary(db, lang, summary, translation, errors);
}

export async function saveSummary(db: Db, lang: TargetLang, summary: PendingSummary, translation: Translation | null, errors: string[]) {
  const ok = !!translation && !errors.length;
  const row = {
    status: ok ? ("ok" as const) : ("failed" as const),
    summary: translation?.text ?? null,
    errors,
    promptVersion: TRANSLATE_PROMPT_VERSION,
    createdAt: new Date(),
  };
  await db
    .insert(summaryTranslations)
    .values({ summaryId: summary.id, lang, ...row })
    .onConflictDoUpdate({ target: [summaryTranslations.summaryId, summaryTranslations.lang], set: row });
  if (ok) await saveNames(db, lang, translation.newNames);
  return errors;
}

// Step 14, last in the tick so cards rewritten by step 12 are covered too. The day's money is let out evenly, so each
// tick takes the few most-covered fresh cards; a translated card's story so far goes right after it. Once Gemini's
// share is used, Google Translate takes further cards on its free characters. Whatever is left waits for the next
// tick and is read in English meanwhile.
export async function translateNews(db: Db, gemini: Gemini, languages = translateLanguages(), google = googleTranslate(), now = new Date()) {
  const counts = { cards: 0, google: 0, summaries: 0, failed: 0, stopped: null as "spend" | "error" | null };
  const total = TRANSLATION_DAILY_USD * dayFraction(now);
  const geminiShare = (TRANSLATION_DAILY_USD - (google ? TRANSLATION_CHECK_RESERVE_USD : 0)) * dayFraction(now);

  // True when the work was done and passed its checks.
  async function run(what: string, id: string, limit: number, work: () => Promise<string[] | null>) {
    if ((await translationSpendToday(db)) >= limit) {
      counts.stopped = "spend";
      return false;
    }
    try {
      const errors = await work();
      if (!errors) {
        counts.stopped = "spend";
        return false;
      }
      if (!errors.length) return true;
      counts.failed++;
      console.warn(`${what} translation failed for ${id}: ${errors.join("; ")}`);
    } catch (error) {
      counts.stopped = "error";
      console.warn(`translation stopped at ${what} ${id}:`, error instanceof Error ? error.message.slice(0, 200) : error);
    }
    return false;
  }

  async function summaries(lang: TargetLang) {
    for (const summary of await pendingSummaries(db, lang)) {
      if (await run("summary", summary.id, geminiShare, () => translateSummary(db, gemini, lang, summary))) counts.summaries++;
      if (counts.stopped) return;
    }
  }

  for (const lang of languages) {
    await summaries(lang);
    if (!counts.stopped) {
      for (const card of await pendingCards(db, lang, await cardsLeftToday(db, lang))) {
        if (await run("card", card.id, geminiShare, () => translateCard(db, gemini, lang, card))) {
          counts.cards++;
          await summaries(lang);
        }
        if (counts.stopped) break;
      }
    }
    // Only a used-up share hands over to Google: after an error Gemini could not check its work either.
    if (google && counts.stopped === "spend") {
      counts.stopped = null;
      for (const card of await pendingCards(db, lang, await cardsLeftToday(db, lang))) {
        if (await run("google card", card.id, total, () => translateCardWithGoogle(db, gemini, google, lang, card, now))) counts.google++;
        if (counts.stopped) break;
      }
    }
    if (counts.stopped) return counts;
  }
  return counts;
}
