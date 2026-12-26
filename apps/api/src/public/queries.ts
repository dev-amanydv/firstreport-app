import {
  and,
  articles,
  asc,
  cardTextHash,
  desc,
  eq,
  events,
  eventTranslations,
  gte,
  isNotNull,
  or,
  quizzes,
  sql,
  sources,
  stories,
  storySummaries,
  storyTranslations,
  summaryTranslations,
  todayDate,
  translationOf,
  type Db,
} from "@fr/db";
import {
  CARD_MAX_SOURCES,
  EXPLORE_DEVELOPING_LIMIT,
  EXPLORE_DEVELOPING_MIN_EVENTS,
  EXPLORE_DEVELOPING_WINDOW_HOURS,
  EXPLORE_MOST_COVERED_LIMIT,
  EXPLORE_MOST_COVERED_MIN_SOURCES,
  EXPLORE_TOPICS_LIMIT,
  EXPLORE_TOPICS_MIN_EVENTS,
  EXPLORE_WINDOW_HOURS,
  FEED_BOOST_MAX_ARTICLES,
  FEED_BOOST_MINUTES,
  FEED_PROGRESS_WINDOW_HOURS,
  LOCAL_BOOST_CITY_HOURS,
  LOCAL_BOOST_STATE_HOURS,
  perspectivesEnabled,
  SEARCH_WINDOW_DAYS,
  stateIdOf,
  TOUR_FALLBACK_WINDOW_HOURS,
  TOUR_MIN_EVENTS,
  TOUR_WINDOW_HOURS,
  type CardPayload,
  type Category,
  type Explore,
  type Lang,
  type Place,
  type Quiz,
  type SearchResult,
  type Tour,
} from "@fr/shared";
import { currentAudioHash, currentHeadlineAudioHash } from "../tts/speech.js";

// Newest first, with a small boost for Events that many outlets cover.
const sortKey = sql`(${events.firstSeenAt} + least(${events.articleCount}, ${FEED_BOOST_MAX_ARTICLES}::int) * (${FEED_BOOST_MINUTES}::int * interval '1 minute'))`;

// With a reader's place, cards from their city, then from elsewhere in their state, are moved up by a fixed time. It
// depends only on the card and the place, so a cursor stays valid from page to page.
const inPlace = (id: string) => sql`${id}::text = any(${events.places})`;
function placedSortKey(place: Place | undefined) {
  if (!place) return sortKey;
  const state = sql`when ${inPlace(stateIdOf(place))} then ${LOCAL_BOOST_STATE_HOURS}::int`;
  const boost =
    place.kind === "city"
      ? sql`case when ${inPlace(place.id)} then ${LOCAL_BOOST_CITY_HOURS}::int ${state} else 0 end`
      : sql`case when ${inPlace(place.id)} then ${LOCAL_BOOST_CITY_HOURS}::int else 0 end`;
  return sql`(${sortKey} + ${boost} * interval '1 hour')`;
}

// Which cards a feed may show: only the reader's state for the local tab; otherwise everything but other states'
// local-only news.
function placeFilter(place: Place | undefined, localScope: boolean) {
  if (!place) return eq(events.localOnly, false);
  const theirs = inPlace(stateIdOf(place));
  return localScope ? theirs : or(eq(events.localOnly, false), theirs);
}

const cardColumns = {
  id: events.id,
  headline: events.headline,
  category: events.category,
  places: events.places,
  firstSeenAt: events.firstSeenAt,
  imageUrl: events.imageUrl,
  neutral: events.neutral,
  contested: events.contested,
  leftText: events.leftText,
  rightText: events.rightText,
  storyId: events.storyId,
  storyEventCount: stories.eventCount,
  storyLabel: stories.label,
  audioUrl: events.audioUrl,
  audioTextHash: events.audioTextHash,
  headlineAudioUrl: events.headlineAudioUrl,
  headlineAudioHash: events.headlineAudioHash,
  translatedHeadline: eventTranslations.headline,
  translatedNeutral: eventTranslations.neutral,
  translatedAudioUrl: eventTranslations.audioUrl,
  translatedAudioHash: eventTranslations.audioHash,
  translatedHeadlineAudioUrl: eventTranslations.headlineAudioUrl,
  translatedHeadlineAudioHash: eventTranslations.headlineAudioHash,
  translatedLabel: storyTranslations.label,
};

// lang: the language asked for; undefined when the request named none (older apps).
type MaybeLang = Lang | undefined;

// The translation a reader may see: checked, and made from the card's current English text.
export const translationJoin = (lang: MaybeLang) =>
  and(
    eq(eventTranslations.eventId, events.id),
    sql`${eventTranslations.lang} = ${lang ?? "en"}`,
    eq(eventTranslations.status, "ok"),
    eq(eventTranslations.sourceHash, cardTextHash),
  );
const labelJoin = (lang: MaybeLang) =>
  and(
    eq(storyTranslations.storyId, stories.id),
    sql`${storyTranslations.lang} = ${lang ?? "en"}`,
    eq(storyTranslations.sourceLabel, stories.label),
  );

type CardRow = {
  id: string;
  headline: string | null;
  category: Category | null;
  places: string[];
  firstSeenAt: Date;
  imageUrl: string | null;
  neutral: string | null;
  contested: boolean | null;
  leftText: string | null;
  rightText: string | null;
  storyId: string | null;
  storyEventCount: number | null;
  storyLabel: string | null;
  audioUrl: string | null;
  audioTextHash: string | null;
  headlineAudioUrl: string | null;
  headlineAudioHash: string | null;
  translatedHeadline: string | null;
  translatedNeutral: string | null;
  translatedAudioUrl: string | null;
  translatedAudioHash: string | null;
  translatedHeadlineAudioUrl: string | null;
  translatedHeadlineAudioHash: string | null;
  translatedLabel: string | null;
};

// One article per outlet, newest first, at most CARD_MAX_SOURCES per Event.
async function sourcesFor(db: Db, eventIds: string[]) {
  const bySource = new Map<string, { name: string; url: string }[]>();
  if (!eventIds.length) return bySource;

  const rows = await db.execute<{ event_id: string; name: string; url: string }>(sql`
    select event_id, name, url from (
      select event_id, name, url, published_at, row_number() over (partition by event_id order by published_at desc) as rank
      from (
        select distinct on (a.event_id, a.source_id) a.event_id, s.name, a.url, a.published_at
        from ${articles} a join ${sources} s on s.id = a.source_id
        where a.event_id in ${eventIds}
        order by a.event_id, a.source_id, a.published_at desc
      ) newest_per_source
    ) ranked
    where rank <= ${CARD_MAX_SOURCES}
    order by event_id, rank
  `);
  for (const row of rows) {
    const list = bySource.get(row.event_id) ?? [];
    list.push({ name: row.name, url: row.url });
    bySource.set(row.event_id, list);
  }
  return bySource;
}

// The outlet of the earliest member article whose image the Event uses.
async function imageCreditsFor(db: Db, eventIds: string[]) {
  const credits = new Map<string, string>();
  if (!eventIds.length) return credits;

  const rows = await db.execute<{ event_id: string; name: string }>(sql`
    select distinct on (e.id) e.id as event_id, s.name
    from ${events} e
    join ${articles} a on a.event_id = e.id and a.image_url = e.image_url
    join ${sources} s on s.id = a.source_id
    where e.id in ${eventIds}
    order by e.id, a.published_at
  `);
  for (const row of rows) credits.set(row.event_id, row.name);
  return credits;
}

function toCard(row: CardRow, cardSources: { name: string; url: string }[], imageCredit: string | null, lang: MaybeLang): CardPayload {
  const perspectives = perspectivesEnabled();
  // Left/right are not translated, so a contested card stays in English as a whole.
  const translated = lang && lang !== "en" && row.translatedHeadline && row.translatedNeutral && !(perspectives && row.contested) ? lang : null;
  const said = translated
    ? {
        headline: row.translatedHeadline,
        neutral: row.translatedNeutral,
        audioUrl: row.translatedAudioUrl,
        audioHash: row.translatedAudioHash,
        headlineAudioUrl: row.translatedHeadlineAudioUrl,
        headlineAudioHash: row.translatedHeadlineAudioHash,
      }
    : { ...row, audioHash: row.audioTextHash };
  const card: CardPayload = {
    id: row.id,
    ...(lang ? { lang: translated ?? "en" } : {}),
    headline: said.headline ?? "",
    category: row.category ?? "other",
    ...(row.places.length ? { places: row.places } : {}),
    firstSeenAt: row.firstSeenAt.toISOString(),
    imageUrl: row.imageUrl,
    imageCredit: row.imageUrl ? imageCredit : null,
    neutral: said.neutral ?? "",
    sources: cardSources,
    // Only while it still speaks the card's current text; after a rewrite the next tap voices it again.
    audioUrl: said.audioUrl && said.audioHash === currentAudioHash(said, translated ?? "en") ? said.audioUrl : null,
    headlineAudioUrl:
      said.headlineAudioUrl && said.headlineAudioHash === currentHeadlineAudioHash(said, translated ?? "en") ? said.headlineAudioUrl : null,
    story: row.storyId ? { id: row.storyId, eventCount: row.storyEventCount ?? 1, label: (translated ? row.translatedLabel : row.storyLabel) ?? "" } : null,
  };
  // While perspectives are disabled the keys are left out entirely, even for cards stored with them.
  if (!perspectives) return card;
  const contested = row.contested ?? false;
  return { ...card, contested, left: contested ? row.leftText : null, right: contested ? row.rightText : null };
}

async function withSources(db: Db, rows: CardRow[], lang: MaybeLang) {
  const ids = rows.map((row) => row.id);
  const [bySource, credits] = await Promise.all([sourcesFor(db, ids), imageCreditsFor(db, ids)]);
  return rows.map((row) => toCard(row, bySource.get(row.id) ?? [], credits.get(row.id) ?? null, lang));
}

// The cursor carries the sort key as Postgres text, so no microseconds are lost in a JS Date.
type Cursor = { key: string; id: string };

export function encodeCursor(cursor: Cursor) {
  return Buffer.from(JSON.stringify([cursor.key, cursor.id])).toString("base64url");
}

export function decodeCursor(value: string): Cursor | null {
  try {
    const [key, id] = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (typeof key !== "string" || typeof id !== "string" || Number.isNaN(Date.parse(key))) return null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return { key, id };
  } catch {
    return null;
  }
}

type FeedOptions = { category?: Category; cursor?: Cursor; limit: number; lang?: Lang; place?: Place; localScope?: boolean; translatedOnly?: boolean };

export async function feed(db: Db, { category, cursor, limit, lang, place, localScope = false, translatedOnly = false }: FeedOptions) {
  const sortKey = placedSortKey(place);
  const shown = and(eq(events.status, "published"), placeFilter(place, localScope), category ? eq(events.category, category) : undefined);
  const rows = await db
    .select({ ...cardColumns, sortKey: sql<string>`${sortKey}::text` })
    .from(events)
    .leftJoin(stories, eq(stories.id, events.storyId))
    .leftJoin(eventTranslations, translationJoin(lang))
    .leftJoin(storyTranslations, labelJoin(lang))
    .where(
      and(
        shown,
        translatedOnly ? isNotNull(eventTranslations.eventId) : undefined,
        cursor ? sql`(${sortKey}, ${events.id}) < (${cursor.key}::timestamptz, ${cursor.id}::uuid)` : undefined,
      ),
    )
    .orderBy(desc(sortKey), desc(events.id))
    .limit(limit + 1);

  const [windowCount] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(events)
    .where(
      and(
        shown,
        sql`${events.firstSeenAt} > now() - ${FEED_PROGRESS_WINDOW_HOURS}::int * interval '1 hour'`,
      ),
    );

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: await withSources(db, page, lang),
    nextCursor: rows.length > limit && last ? encodeCursor({ key: last.sortKey, id: last.id }) : null,
    windowTotal: windowCount?.total ?? 0,
  };
}

// A published Event's card; for a merged Event, the id of the Event it was merged into.
export async function eventCard(db: Db, id: string, lang?: Lang) {
  const [row] = await db
    .select({ ...cardColumns, status: events.status, mergedIntoId: events.mergedIntoId })
    .from(events)
    .leftJoin(stories, eq(stories.id, events.storyId))
    .leftJoin(eventTranslations, translationJoin(lang))
    .leftJoin(storyTranslations, labelJoin(lang))
    .where(eq(events.id, id));
  if (row?.status === "merged" && row.mergedIntoId) return { mergedIntoId: row.mergedIntoId };
  if (row?.status !== "published") return null;
  const [card] = await withSources(db, [row], lang);
  return { card: card! };
}

export async function timeline(db: Db, storyId: string, lang?: Lang) {
  const rows = await db
    .select({ id: events.id, headline: sql<string>`coalesce(${eventTranslations.headline}, ${events.headline}, '')`, firstSeenAt: events.firstSeenAt })
    .from(events)
    .leftJoin(eventTranslations, translationJoin(lang))
    .where(and(eq(events.storyId, storyId), eq(events.status, "published")))
    .orderBy(asc(events.firstSeenAt), asc(events.id));
  return rows.map((row) => ({ id: row.id, headline: row.headline, firstSeenAt: row.firstSeenAt.toISOString() }));
}

export async function summary(db: Db, storyId: string, asOfEventId: string, lang?: Lang) {
  const [row] = await db
    .select({
      storyId: storySummaries.storyId,
      asOfEventId: storySummaries.asOfEventId,
      summary: storySummaries.summary,
      createdAt: storySummaries.createdAt,
      translated: summaryTranslations.summary,
    })
    .from(storySummaries)
    .leftJoin(
      summaryTranslations,
      and(
        eq(summaryTranslations.summaryId, storySummaries.id),
        sql`${summaryTranslations.lang} = ${lang ?? "en"}`,
        eq(summaryTranslations.status, "ok"),
      ),
    )
    .where(and(eq(storySummaries.storyId, storyId), eq(storySummaries.asOfEventId, asOfEventId)));
  if (!row) return null;
  return {
    storyId: row.storyId,
    asOfEventId: row.asOfEventId,
    summary: row.translated ?? row.summary,
    ...(lang ? { lang: row.translated ? lang : ("en" as const) } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

// The onboarding tour: the newest published Event of a recent active Story with several Events, with the
// Story's timeline and its story-so-far as of that Event, so every step has something to show and the app
// needs no other request. Only Events that already have their summary qualify. Passes run from the strictest
// to the loosest (see TOUR_* in config); within one, cards with a photo come first, then longer Stories,
// then the newest.
const TOUR_PASSES = [
  { minEvents: TOUR_MIN_EVENTS, windowHours: TOUR_WINDOW_HOURS },
  { minEvents: 2, windowHours: TOUR_WINDOW_HOURS },
  { minEvents: 2, windowHours: TOUR_FALLBACK_WINDOW_HOURS },
];

export async function tour(db: Db, lang?: Lang): Promise<Tour | null> {
  for (const pass of TOUR_PASSES) {
    const [row] = await db.execute<{ id: string; story_id: string }>(sql`
      select latest.id, s.id as story_id
      from ${stories} s
      join lateral (
        select e.id, e.image_url, e.first_seen_at from ${events} e
        where e.story_id = s.id and e.status = 'published'
        order by e.first_seen_at desc, e.id desc limit 1
      ) latest on true
      where s.status = 'active'
        and s.event_count >= ${pass.minEvents}
        and s.last_event_at > now() - ${pass.windowHours}::int * interval '1 hour'
        and exists (select 1 from ${storySummaries} ss where ss.as_of_event_id = latest.id)
      order by (latest.image_url is not null) desc, s.event_count desc, latest.first_seen_at desc, latest.id
      limit 1
    `);
    if (!row) continue;
    const [result, items, storySoFar] = await Promise.all([eventCard(db, row.id, lang), timeline(db, row.story_id, lang), summary(db, row.story_id, row.id, lang)]);
    const card = result && "card" in result ? result.card : undefined;
    if (!card || !storySoFar) continue;
    return { card, timeline: { items }, summary: storySoFar };
  }
  return null;
}

// Timestamps come back from raw queries as epoch milliseconds, so no driver-specific parsing is needed.
const iso = (ms: number | string) => new Date(Number(ms)).toISOString();

// The Explore tab: developing Stories, the Events most outlets covered today, and today's topics.
export async function explore(db: Db, lang: Lang = "en"): Promise<Explore> {
  const [developing, mostCovered, topics] = await Promise.all([
    db.execute<{ id: string; label: string; event_count: number; last_event_ms: string; event_id: string; headline: string | null; image_url: string | null }>(sql`
      select s.id, coalesce(st.label, s.label) as label, s.event_count, extract(epoch from s.last_event_at) * 1000 as last_event_ms,
             latest.id as event_id, latest.headline, image.image_url
      from ${stories} s
      join lateral (
        select e.id, coalesce(t.headline, e.headline) as headline
        from ${events} e left join event_translations t on ${translationOf("e", lang)}
        where e.story_id = s.id and e.status = 'published'
        order by e.first_seen_at desc, e.id desc limit 1
      ) latest on true
      left join lateral (
        select e.image_url from ${events} e
        where e.story_id = s.id and e.status = 'published' and e.image_url is not null
        order by e.first_seen_at desc limit 1
      ) image on true
      left join story_translations st on st.story_id = s.id and st.lang = ${lang} and st.source_label = s.label
      where s.status = 'active'
        and s.event_count >= ${EXPLORE_DEVELOPING_MIN_EVENTS}
        and s.last_event_at > now() - ${EXPLORE_DEVELOPING_WINDOW_HOURS}::int * interval '1 hour'
      order by s.last_event_at desc, s.id
      limit ${EXPLORE_DEVELOPING_LIMIT}
    `),
    db.execute<{ id: string; headline: string | null; image_url: string | null; category: Category | null; first_seen_ms: string; source_count: number }>(sql`
      select e.id, coalesce(t.headline, e.headline) as headline, e.image_url, e.category, extract(epoch from e.first_seen_at) * 1000 as first_seen_ms,
             count(distinct a.source_id)::int as source_count
      from ${events} e join ${articles} a on a.event_id = e.id
      left join event_translations t on ${translationOf("e", lang)}
      where e.status = 'published' and e.first_seen_at > now() - ${EXPLORE_WINDOW_HOURS}::int * interval '1 hour'
      group by e.id, t.headline
      having count(distinct a.source_id) >= ${EXPLORE_MOST_COVERED_MIN_SOURCES}
      order by source_count desc, e.first_seen_at desc, e.id
      limit ${EXPLORE_MOST_COVERED_LIMIT}
    `),
    // Grouped case-insensitively; the name shown is the spelling used most often.
    db.execute<{ name: string; label: string | null; count: number }>(sql`
      select topics.name, nt.name as label, topics.count
      from (
        select lower(entity) as key, mode() within group (order by entity) as name, count(distinct id)::int as count
        from (
          select e.id, trim(unnest(e.entities)) as entity from ${events} e
          where e.status = 'published' and e.first_seen_at > now() - ${EXPLORE_WINDOW_HOURS}::int * interval '1 hour'
        ) mentions
        where entity <> ''
        group by lower(entity)
        having count(distinct id) >= ${EXPLORE_TOPICS_MIN_EVENTS}
      ) topics
      left join name_translations nt on nt.lang = ${lang} and nt.name_key = topics.key
      order by topics.count desc, topics.name
      limit ${EXPLORE_TOPICS_LIMIT}
    `),
  ]);

  return {
    developing: developing.map((row) => ({
      storyId: row.id,
      label: row.label,
      eventCount: row.event_count,
      lastEventAt: iso(row.last_event_ms),
      latestEvent: { id: row.event_id, headline: row.headline ?? "", imageUrl: row.image_url },
    })),
    mostCovered: mostCovered.map((row) => ({
      id: row.id,
      headline: row.headline ?? "",
      imageUrl: row.image_url,
      firstSeenAt: iso(row.first_seen_ms),
      category: row.category ?? "other",
      sourceCount: row.source_count,
    })),
    topics: topics.map((row) => ({ name: row.name, ...(row.label ? { label: row.label } : {}), count: row.count })),
  };
}

// Full-text search over published cards from the last SEARCH_WINDOW_DAYS, best match first.
// events.search_doc is a stored tsvector (headline, entities, card text) with a GIN index.
export async function search(db: Db, query: string, limit: number, lang: Lang = "en"): Promise<SearchResult> {
  const rows = await db.execute<{ id: string; headline: string | null; image_url: string | null; category: Category | null; first_seen_ms: string }>(sql`
    select e.id, coalesce(t.headline, e.headline) as headline, e.image_url, e.category, extract(epoch from e.first_seen_at) * 1000 as first_seen_ms
    from ${events} e cross join websearch_to_tsquery('english', ${query}) q
    left join event_translations t on ${translationOf("e", lang)}
    where e.search_doc @@ q
      and e.status = 'published' and e.first_seen_at > now() - ${SEARCH_WINDOW_DAYS}::int * interval '1 day'
    order by ts_rank(e.search_doc, q) desc, e.first_seen_at desc, e.id
    limit ${limit}
  `);
  return {
    items: rows.map((row) => ({
      id: row.id,
      headline: row.headline ?? "",
      imageUrl: row.image_url,
      firstSeenAt: iso(row.first_seen_ms),
      category: row.category ?? "other",
    })),
  };
}

// Today's quiz, or yesterday's until today's is written (QUIZ_CRON), so there is one to play after midnight.
export async function latestQuiz(db: Db, now = new Date()): Promise<Quiz | null> {
  const yesterday = todayDate(new Date(now.getTime() - 86_400_000));
  const [row] = await db
    .select({ date: quizzes.quizDate, questions: quizzes.questions })
    .from(quizzes)
    .where(gte(quizzes.quizDate, yesterday))
    .orderBy(desc(quizzes.quizDate))
    .limit(1);
  return row ?? null;
}
