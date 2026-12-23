import { eq, quizzes, sql, todayDate, type Database, type Db } from "@fr/db";
import { QUIZ_EVENT_POOL, QUIZ_MODEL, QUIZ_PROMPT_VERSION, QUIZ_QUESTIONS, QUIZ_WINDOW_HOURS } from "@fr/shared";
import type { Gemini } from "./gemini/client.js";
import type { PushClient } from "./push/client.js";
import { notifyQuiz } from "./push/quiz.js";
import { withTickLock } from "./lock.js";
import { validateQuiz } from "./pipeline/validateQuiz.js";
import { parseQuiz, quizPrompt, quizSchema, retryQuizPrompt, type QuizSource } from "./prompts/quiz.js";

export type QuizResult = "exists" | "too_few_cards" | "written" | "failed";

// Keep the top 15, then give less represented sections a chance. One card per story, no local-only news.
export async function quizPool(db: Db, now = new Date(), limit = QUIZ_EVENT_POOL) {
  const rows = await db.execute<QuizSource>(sql`
    with per_story as (
      select distinct on (coalesce(e.story_id, e.id)) e.id, e.headline, e.neutral, e.category, e.first_seen_at,
             (select count(distinct a.source_id) from articles a where a.event_id = e.id) as outlets
      from events e
      where e.status = 'published' and not e.local_only and e.headline is not null and e.neutral is not null
        and e.first_seen_at <= ${now.toISOString()}::timestamptz
        and e.first_seen_at > ${now.toISOString()}::timestamptz - ${QUIZ_WINDOW_HOURS}::int * interval '1 hour'
      order by coalesce(e.story_id, e.id), outlets desc, e.first_seen_at desc
    ), ranked as (
      select *, row_number() over (order by outlets desc, first_seen_at desc, id) as popularity,
        row_number() over (partition by category order by outlets desc, first_seen_at desc, id) as in_section
      from per_story
    )
    select id, headline, neutral from ranked
    order by (popularity <= 15) desc, case when popularity > 15 then in_section end, popularity
    limit ${limit}
  `);
  return [...rows];
}

async function askQuiz(gemini: Gemini, cards: QuizSource[], recent: string[] = []) {
  const pool = cards.slice(0, QUIZ_EVENT_POOL);
  const prompt = quizPrompt(pool, recent);
  const first = await gemini.askJson("quiz", prompt, quizSchema, QUIZ_MODEL);
  const candidates = parseQuiz(first);
  let checked = validateQuiz(candidates, pool, recent);
  if (!checked.errors.length) return checked.questions;

  // Keep passing candidates. Spend the retry on different stories and repairs only.
  const kept = new Set(checked.questions.map((q) => q.eventId));
  const retryPool = [...cards.slice(QUIZ_EVENT_POOL), ...pool.filter((c) => !kept.has(c.id))].slice(0, QUIZ_EVENT_POOL);
  const retry = quizPrompt(retryPool, [...recent, ...checked.questions.map((q) => q.question)]);
  const second = await gemini.askJson("validate_retry", retryQuizPrompt(retry, checked.errors), quizSchema, QUIZ_MODEL);
  const extra = parseQuiz(second).map((q) => {
    const source = retryPool[q.card];
    return { ...q, card: source ? cards.indexOf(source) : -1 };
  });
  // Out-of-range first-round indices must never become valid in the larger pool.
  checked = validateQuiz([...candidates.filter((q) => pool[q.card]), ...extra], cards, recent);
  if (!checked.errors.length) return checked.questions;
  console.error(`ALERT: daily quiz failed validation: ${checked.errors.join("; ").slice(0, 500)}`);
  return null;
}

// Writes today's quiz (IST) once. Safe to re-run: an existing quiz is left alone.
export async function writeDailyQuiz(db: Db, gemini: Gemini, now = new Date()): Promise<QuizResult> {
  const quizDate = todayDate(now);
  const [existing] = await db.select({ id: quizzes.id }).from(quizzes).where(eq(quizzes.quizDate, quizDate));
  if (existing) return "exists";

  const cards = await quizPool(db, now, QUIZ_EVENT_POOL * 2);
  if (cards.length < QUIZ_QUESTIONS) return "too_few_cards";

  const previous = await db
    .select({ questions: quizzes.questions })
    .from(quizzes)
    .where(sql`${quizzes.quizDate} >= ${quizDate}::date - 7 and ${quizzes.quizDate} < ${quizDate}::date`);
  const questions = await askQuiz(
    gemini,
    cards,
    previous.flatMap((row) => row.questions.map((q) => q.question)),
  );
  if (!questions) return "failed";
  await db.insert(quizzes).values({ quizDate, questions, genVersion: QUIZ_PROMPT_VERSION }).onConflictDoNothing({ target: quizzes.quizDate });
  return "written";
}

// Runs between ticks, so the pool never changes under it.
// Then pushes "Today's quiz is ready" once, if pushes are on.
export async function runDailyQuiz(database: Database, gemini: Gemini, push: PushClient | null = null) {
  try {
    const result = await withTickLock(database, () => writeDailyQuiz(database.db, gemini));
    console.log(`quiz: ${result}`);
    if (push && (result === "written" || result === "exists")) {
      try {
        console.log("quiz push:", JSON.stringify(await notifyQuiz(database.db, push)));
      } catch (error) {
        console.warn("quiz push failed:", error instanceof Error ? error.message.slice(0, 200) : error);
      }
    }
    return result;
  } catch (error) {
    console.warn("quiz stopped:", error instanceof Error ? error.message.slice(0, 200) : error);
    return "failed" as const;
  }
}
