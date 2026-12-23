import { and, articles, desc, eq, events, gte, inArray, isNull, lt, sql, startOfToday, type Db } from "@fr/db";
import {
  FILM_DAILY_MAX,
  modeLimits,
  TEXT_MODEL,
  TRIAGE_BATCH,
  TRIAGE_MAX_WAIT_MINUTES,
} from "@fr/shared";
import type { Gemini } from "../gemini/client.js";
import { parseTriage, triagePrompt, triageSchema, type TriageVerdict } from "../prompts/triage.js";

const untriaged = and(eq(articles.status, "new"), isNull(articles.triagedAt));

async function entertainmentCardsToday(db: Db) {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(events)
    .where(and(eq(events.status, "published"), eq(events.category, "entertainment"), gte(events.firstSeenAt, startOfToday())));
  return row?.total ?? 0;
}

// Step 1b. Sorts new headlines into hard news (kept for embedding) and soft news (skipped), newest first.
// A Gemini error leaves them for the next tick; after TRIAGE_MAX_WAIT_MINUTES they are kept without a verdict.
// Major film news is kept only up to FILM_DAILY_MAX a day.
export async function triageArticles(db: Db, gemini: Gemini, now = new Date()) {
  const counts = { kept: 0, dropped: 0, filmCapped: 0, keptUnread: 0, calls: 0 };

  const overdue = new Date(now.getTime() - TRIAGE_MAX_WAIT_MINUTES * 60_000);
  const timedOut = await db
    .update(articles)
    .set({ triagedAt: now })
    .where(and(untriaged, lt(articles.fetchedAt, overdue)))
    .returning({ id: articles.id });
  counts.keptUnread = timedOut.length;

  const { triageMinBatch, triageFlushMinutes } = modeLimits();
  const flushBefore = new Date(now.getTime() - triageFlushMinutes * 60_000);

  let films: number | null = null;
  while (true) {
    const batch = await db
      .select({ id: articles.id, title: articles.title, url: articles.url, fetchedAt: articles.fetchedAt })
      .from(articles)
      .where(untriaged)
      .orderBy(desc(articles.publishedAt))
      .limit(TRIAGE_BATCH);
    if (batch.length === 0) break;
    const oldestWaiting = batch.some((article) => article.fetchedAt <= flushBefore);
    if (batch.length < triageMinBatch && !oldestWaiting) break;

    let verdicts: TriageVerdict[];
    try {
      counts.calls++;
      verdicts = parseTriage(await gemini.askJson("triage", triagePrompt(batch), triageSchema, TEXT_MODEL), batch.length);
    } catch (error) {
      console.warn("triage stopped:", error instanceof Error ? error.message.slice(0, 200) : error);
      break;
    }

    films ??= await entertainmentCardsToday(db);
    const keep: boolean[] = [];
    for (const verdict of verdicts) {
      const capped = verdict.keep && verdict.film && films >= FILM_DAILY_MAX;
      if (capped) counts.filmCapped++;
      else if (verdict.keep && verdict.film) films++;
      keep.push(verdict.keep && !capped);
    }

    const keptIds = batch.filter((_, i) => keep[i]).map((article) => article.id);
    const droppedIds = batch.filter((_, i) => !keep[i]).map((article) => article.id);
    if (keptIds.length) await db.update(articles).set({ triagedAt: now }).where(inArray(articles.id, keptIds));
    if (droppedIds.length) {
      await db.update(articles).set({ triagedAt: now, status: "skipped" }).where(inArray(articles.id, droppedIds));
    }
    counts.kept += keptIds.length;
    counts.dropped += droppedIds.length;
    if (batch.length < TRIAGE_BATCH) break;
  }

  return counts;
}
