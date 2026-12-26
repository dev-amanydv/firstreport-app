import { PgBoss } from "pg-boss";
import { createDb, databaseUrl } from "@fr/db";
import {
  AGENT_EXPIRE_SECONDS,
  AGENT_QUEUE,
  appMode,
  modeLimits,
  NIGHTLY_CRON,
  NIGHTLY_EXPIRE_SECONDS,
  PUSH_EXPIRE_SECONDS,
  PUSH_QUEUE,
  PUSH_TEST_QUEUE,
  pushTestSchema,
  QUIZ_CRON,
  QUIZ_EXPIRE_SECONDS,
  REGEN_EXPIRE_SECONDS,
  REGEN_QUEUE,
  TICK_CRON,
  TICK_EXPIRE_SECONDS,
  TIMEZONE,
} from "@fr/shared";
import { runAgentJob } from "./agentTranslate.js";
import { geminiFromEnv } from "./gemini/client.js";
import { withTickLock } from "./lock.js";
import { sendBreakingNow } from "./push/breaking.js";
import { expoClient, pushClientFromEnv } from "./push/client.js";
import { sendTestPush } from "./push/test.js";
import { runNightly } from "./nightly.js";
import { runDailyQuiz } from "./quiz.js";
import { regenCard, type RegenJob } from "./pipeline/regenCard.js";
import { runTick } from "./tick.js";

const TICK_QUEUE = "tick";
const NIGHTLY_QUEUE = "nightly";
const QUIZ_QUEUE = "quiz";

const database = createDb(databaseUrl());
const gemini = geminiFromEnv(database.db);
const push = pushClientFromEnv();
const boss = new PgBoss(databaseUrl());
boss.on("error", (error) => console.error("pg-boss error", error));

await boss.start();

// There is one worker, so a job still active at its start belongs to one that was stopped halfway (a deploy). It would
// block its singleton queue until it expired: an hour without news on 2026-12-26.
async function clearDeadJobs(queue: string) {
  // The default limit is the oldest 1,000 jobs, less than the week of ticks pg-boss keeps.
  const dead = (await boss.findJobs(queue, { limit: 100_000 })).filter((job) => job.state === "active").map((job) => job.id);
  if (!dead.length) return;
  await boss.fail(queue, dead, { message: "the worker was stopped halfway" });
  console.warn(`${queue}: cleared ${dead.length} job(s) left by a stopped worker`);
}

await boss.createQueue(TICK_QUEUE, { policy: "singleton", expireInSeconds: TICK_EXPIRE_SECONDS, retryLimit: 0 });
await clearDeadJobs(TICK_QUEUE);
await boss.schedule(TICK_QUEUE, TICK_CRON);
await boss.work(TICK_QUEUE, async () => {
  await runTick(database, { dryRun: false, gemini, push });
});

await boss.createQueue(NIGHTLY_QUEUE, { policy: "singleton", expireInSeconds: NIGHTLY_EXPIRE_SECONDS, retryLimit: 0 });
await clearDeadJobs(NIGHTLY_QUEUE);
await boss.schedule(NIGHTLY_QUEUE, NIGHTLY_CRON, null, { tz: TIMEZONE });
await boss.work(NIGHTLY_QUEUE, async () => {
  await runNightly(database);
});

await boss.createQueue(QUIZ_QUEUE, { policy: "singleton", expireInSeconds: QUIZ_EXPIRE_SECONDS, retryLimit: 0 });
await clearDeadJobs(QUIZ_QUEUE);
await boss.schedule(QUIZ_QUEUE, QUIZ_CRON, null, { tz: TIMEZONE });
await boss.work(QUIZ_QUEUE, async () => {
  if (!gemini) return console.warn("GEMINI_API_KEY is not set: daily quiz skipped");
  await runDailyQuiz(database, gemini, push);
});

// Admin regenerate / flip to contested, sent by the API. Runs between ticks so it never races one.
await boss.createQueue(REGEN_QUEUE, { expireInSeconds: REGEN_EXPIRE_SECONDS, retryLimit: 0 });
await boss.work<RegenJob>(REGEN_QUEUE, async ([job]) => {
  if (!job) return;
  if (!gemini) return console.warn("GEMINI_API_KEY is not set: admin regen skipped");
  try {
    const result = await withTickLock(database, () => regenCard(database.db, gemini, job.data));
    console.log(`admin regen ${job.data.eventId}: ${result}`);
  } catch (error) {
    console.warn(`admin regen ${job.data.eventId} stopped:`, error instanceof Error ? error.message.slice(0, 200) : error);
  }
});

// Admin "Send as breaking", sent by the API. Runs under the tick lock so it never races the tick's own pick.
await boss.createQueue(PUSH_QUEUE, { expireInSeconds: PUSH_EXPIRE_SECONDS, retryLimit: 0 });
await boss.work<{ eventId: string }>(PUSH_QUEUE, async ([job]) => {
  if (!job) return;
  if (!push) return console.warn("PUSH_ENABLED is not true: admin push skipped");
  try {
    const result = await withTickLock(database, () => sendBreakingNow(database.db, push, job.data.eventId));
    console.log(`admin push ${job.data.eventId}: ${result}`);
  } catch (error) {
    console.warn(`admin push ${job.data.eventId} stopped:`, error instanceof Error ? error.message.slice(0, 200) : error);
  }
});

// Test pushes from the hidden admin endpoint. The job's return value is what the API answers with.
await boss.createQueue(PUSH_TEST_QUEUE, { expireInSeconds: PUSH_EXPIRE_SECONDS, retryLimit: 0 });
await boss.work(PUSH_TEST_QUEUE, async ([job]) => {
  if (!job) return;
  const test = pushTestSchema.parse(job.data);
  const result = await sendTestPush(database.db, expoClient(), test);
  console.log(`test push ${test.kind}: ${result.ok}/${result.recipients} accepted${result.note ? ` (${result.note})` : ""}`);
  return result;
});

// The hourly Claude translation task, through the API's /agent routes. Not under the tick lock: it only adds
// translations, and a card changed meanwhile is refused by its hash. Jobs hold whole texts, so they go after an hour.
await boss.createQueue(AGENT_QUEUE, { expireInSeconds: AGENT_EXPIRE_SECONDS, retryLimit: 0, deleteAfterSeconds: 3600 });
await boss.work(AGENT_QUEUE, { pollingIntervalSeconds: 0.5 }, async ([job]) => job && runAgentJob(database.db, job.data));

console.log(`worker started, tick schedule: ${TICK_CRON}, nightly: ${NIGHTLY_CRON}, quiz: ${QUIZ_CRON} ${TIMEZONE}`);
const { dailySpendStopUsd } = modeLimits();
console.log(push ? "push notifications: on" : "push notifications: off (PUSH_ENABLED is not true)");
console.log(`mode: ${appMode()}${dailySpendStopUsd === null ? "" : ` (Gemini stops at $${dailySpendStopUsd}/day)`}`);

async function shutdown() {
  await boss.stop();
  await database.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
