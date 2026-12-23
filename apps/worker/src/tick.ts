import { and, articles, count, eq, gte, ne, sources, startOfToday, type Database, type Db } from "@fr/db";
import { appMode, DAILY_BUDGET_SOFT, modeLimits, TICK_LOCK_ID, translateLanguages } from "@fr/shared";
import { spentToday, type Gemini } from "./gemini/client.js";
import { ingestSource } from "./ingest/ingestSource.js";
import { assignArticles } from "./pipeline/assignEvents.js";
import { budgetBrake } from "./pipeline/budget.js";
import { translateNews } from "./pipeline/translate.js";
import { embedArticles } from "./pipeline/embed.js";
import { triageArticles } from "./pipeline/triage.js";
import { linkStories } from "./pipeline/linkStories.js";
import { checkMaterialChanges } from "./pipeline/materialChanges.js";
import { updateSummaries } from "./pipeline/updateSummaries.js";
import { writeCards } from "./pipeline/writeCards.js";
import { notifyBreaking } from "./push/breaking.js";
import type { PushClient } from "./push/client.js";
import { checkReceipts } from "./push/receipts.js";

export type ArticleCaps = { perDay: number; perHour: number };
// push is null while pushes are off (PUSH_ENABLED); step 13 is then skipped.
type TickOptions = { dryRun: boolean; gemini: Gemini | null; articleCaps?: ArticleCaps | null; push?: PushClient | null; now?: Date };

// Testing mode caps new articles per day, paced per hour so evening news still gets in. Production has no cap:
// the budget brake guards cost. Articles the triage skipped do not count.
export function defaultArticleCaps(): ArticleCaps | null {
  const { articlesPerDay, articlesPerHour } = modeLimits();
  if (articlesPerDay === null || articlesPerHour === null) return null;
  return { perDay: articlesPerDay, perHour: articlesPerHour };
}

async function insertedSince(db: Db, since: Date | ReturnType<typeof startOfToday>) {
  const [row] = await db
    .select({ inserted: count() })
    .from(articles)
    .where(and(gte(articles.fetchedAt, since), ne(articles.status, "skipped")));
  return row?.inserted ?? 0;
}

async function ingestAll(db: Db, dryRun: boolean, caps: ArticleCaps | null, now?: Date) {
  let remaining = Number.POSITIVE_INFINITY;
  if (caps) {
    const lastHour = new Date(Date.now() - 3600_000);
    remaining = Math.min(caps.perDay - (await insertedSince(db, startOfToday())), caps.perHour - (await insertedSince(db, lastHour)));
  }
  const allowance = { remaining };

  const activeSources = await db.select().from(sources).where(eq(sources.active, true));
  const results = await Promise.all(
    activeSources.map(async (source) => ({
      source: source.name,
      ...(await ingestSource(db, source, allowance, dryRun, now)),
    })),
  );
  console.table(results);
  return results;
}

async function runStep<T>(name: string, step: () => Promise<T>) {
  const startedAt = Date.now();
  try {
    const result = await step();
    console.log(`${name}: ${JSON.stringify(result)} in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
    return result;
  } catch (error) {
    console.error(`${name} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}

async function runSteps(db: Db, { dryRun, gemini, articleCaps = defaultArticleCaps(), push = null, now }: TickOptions) {
  const startedAt = new Date();
  console.log(`mode: ${appMode()}`);
  const ingest = await ingestAll(db, dryRun, articleCaps, now);
  let triage = null;
  let embed = null;
  let assign = null;
  let cards = null;
  let stories = null;
  let summaries = null;
  let material = null;
  let notify = null;
  let translate = null;

  if (dryRun) {
    console.log("dry run: nothing written, later steps skipped");
  } else if (!gemini) {
    console.log("GEMINI_API_KEY is not set: Gemini steps skipped");
  } else {
    triage = await runStep("triage", () => triageArticles(db, gemini));
    embed = await runStep("embed", () => embedArticles(db, gemini));
    assign = await runStep("assign", () => assignArticles(db, gemini));
    const brake = await budgetBrake(db);
    console.log(`budget: $${brake.spentUsd.toFixed(3)} today${brake.skipMaterial ? ", material check skipped" : ""}`);
    if (!brake.pauseCards) cards = await runStep("cards", () => writeCards(db, gemini, new Date()));
    stories = await runStep("stories", () => linkStories(db, gemini));
    // Step 13, right after Stories are linked (the Story cooldown needs story_id) and before the slower steps.
    if (push) {
      notify = await runStep("notify", async () => ({
        breaking: await notifyBreaking(db, push),
        receipts: await checkReceipts(db, push),
      }));
    }
    summaries = await runStep("summaries", () => updateSummaries(db, gemini));
    if (!brake.skipMaterial) material = await runStep("material", () => checkMaterialChanges(db, gemini));
    // Translations give way first: past the soft budget the money left is for English cards.
    if (translateLanguages().length && (await spentToday(db)) <= DAILY_BUDGET_SOFT) {
      translate = await runStep("translate", () => translateNews(db, gemini));
    }
  }

  console.log(`tick finished in ${((Date.now() - startedAt.getTime()) / 1000).toFixed(1)}s`);
  return { ingest, triage, embed, assign, cards, stories, summaries, material, notify, translate };
}

export async function runTick({ db, client }: Database, options: TickOptions) {
  if (options.dryRun) return runSteps(db, options);

  const connection = await client.reserve();
  try {
    const [row] = await connection`select pg_try_advisory_lock(${TICK_LOCK_ID}) as locked`;
    if (!row?.locked) {
      console.log("tick already running, skipping");
      return null;
    }
    try {
      return await runSteps(db, options);
    } finally {
      await connection`select pg_advisory_unlock(${TICK_LOCK_ID})`;
    }
  } finally {
    connection.release();
  }
}
