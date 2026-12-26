import { inArray, sql, storySummaries, type Db } from "@fr/db";
import {
  AGENT_BATCH,
  AGENT_MAX_PER_RUN,
  AGENT_WINDOW_HOURS,
  agentJobSchema,
  translateLanguages,
  type AgentBatch,
  type AgentResult,
  type AgentSubmit,
  type TargetLang,
} from "@fr/shared";
import { cardSource, pendingCards, saveCard, saveSummary, summarySource, type PendingCard, type PendingSummary } from "./pipeline/translate.js";
import { validateTranslation } from "./pipeline/validateTranslation.js";
import { parseTranslation, translatePrompt, type TranslationSource } from "./prompts/translate.js";

// The hourly Claude scheduled task: it writes the Hindi that Gemini's daily money did not reach. The API passes its
// requests on as jobs; this hands out untranslated cards and saves only answers that pass the same code checks as
// Gemini's. No Gemini call: the task re-reads its own work for changed meaning.

// More than a day ever holds; the count is only told to the task.
const MAX_PENDING = 2_000;
const pending = (db: Db, lang: TargetLang) => pendingCards(db, lang, MAX_PENDING, { windowHours: AGENT_WINDOW_HOURS, retryFailed: true });

// Each card's story so far with no good translation yet. It goes along with the card, or the tick would spend
// Gemini's money on the summaries of every card translated here.
async function summariesOf(db: Db, lang: TargetLang, cards: PendingCard[]) {
  if (!cards.length) return new Map<string, PendingSummary>();
  const rows = await db
    .select({
      eventId: storySummaries.asOfEventId,
      id: storySummaries.id,
      summary: storySummaries.summary,
      entities: sql<string[]>`array(select distinct unnest(m.entities) from events m where m.story_id = ${storySummaries.storyId} and m.status = 'published')`,
    })
    .from(storySummaries)
    .where(
      sql`${inArray(storySummaries.asOfEventId, cards.map((card) => card.id))} and not exists (
        select 1 from summary_translations st where st.summary_id = ${storySummaries.id} and st.lang = ${lang} and st.status = 'ok'
      )`,
    );
  return new Map(rows.map((row) => [row.eventId, row]));
}

async function nextBatch(db: Db, lang: TargetLang, skip: string[]): Promise<AgentBatch> {
  const left = (await pending(db, lang)).filter((card) => !skip.includes(card.id));
  const cards = left.slice(0, AGENT_BATCH);
  const summaries = await summariesOf(db, lang, cards);
  const stories = [];
  for (const card of cards) {
    const summary = summaries.get(card.id);
    stories.push({
      id: card.id,
      hash: card.hash,
      instructions: translatePrompt(lang, await cardSource(db, lang, card)),
      summary: summary ? { instructions: translatePrompt(lang, await summarySource(db, lang, summary)) } : null,
    });
  }
  return { stories, remaining: left.length, maxPerRun: AGENT_MAX_PER_RUN };
}

function checked(lang: TargetLang, source: TranslationSource, answer: unknown) {
  try {
    const translation = parseTranslation(answer, source);
    return { translation, problems: validateTranslation(lang, source, translation) };
  } catch (error) {
    return { translation: null, problems: [error instanceof Error ? error.message : String(error)] };
  }
}

// A card and its story so far are saved together or not at all; a rejected text is never stored.
async function submit(db: Db, lang: TargetLang, items: AgentSubmit["items"]): Promise<AgentResult[]> {
  const results: AgentResult[] = [];
  for (const item of items) {
    // Read again for each: the card may have been rewritten, hidden or translated since it was handed out.
    const card = (await pending(db, lang)).find((one) => one.id === item.id);
    if (!card || card.hash !== item.hash) {
      results.push({ id: item.id, status: "outdated", problems: [] });
      continue;
    }
    const main = checked(lang, await cardSource(db, lang, card), item);
    const summary = item.summary && (await summariesOf(db, lang, [card])).get(card.id);
    const story = summary ? checked(lang, await summarySource(db, lang, summary), item.summary) : null;
    const problems = [...main.problems, ...(story?.problems ?? []).map((problem) => `summary: ${problem}`)];
    if (problems.length) {
      results.push({ id: item.id, status: "rejected", problems });
      continue;
    }
    await saveCard(db, lang, card, main.translation, []);
    if (summary && story) await saveSummary(db, lang, summary, story.translation, []);
    results.push({ id: item.id, status: "saved", problems: [] });
  }
  return results;
}

export async function runAgentJob(db: Db, data: unknown, languages = translateLanguages()) {
  const job = agentJobSchema.parse(data);
  const [lang] = languages;
  if (job.action === "next") {
    return lang ? nextBatch(db, lang, job.skip) : ({ stories: [], remaining: 0, maxPerRun: 0 } satisfies AgentBatch);
  }
  if (!lang) throw new Error("TRANSLATE_LANGUAGES is not set");
  const results = await submit(db, lang, job.items);
  const count = (status: AgentResult["status"]) => results.filter((result) => result.status === status).length;
  console.log(`agent translations: ${count("saved")} saved, ${count("rejected")} rejected, ${count("outdated")} outdated`);
  return { results };
}
