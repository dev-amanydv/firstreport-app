import { eq, quizzes, sql, todayDate, type Database, type Db } from "@fr/db";
import { QUIZ_EVENT_POOL, QUIZ_MODEL, QUIZ_PROMPT_VERSION, QUIZ_QUESTIONS, QUIZ_WINDOW_HOURS } from "@fr/shared";
import type { Gemini } from "./gemini/client.js";
import { withTickLock } from "./lock.js";
import { validateQuiz } from "./pipeline/validateQuiz.js";
import { parseQuiz, quizPrompt, quizSchema, retryQuizPrompt, type QuizSource } from "./prompts/quiz.js";

export type QuizResult = "exists" | "too_few_cards" | "written" | "failed";

// The most-covered published cards of the last QUIZ_WINDOW_HOURS, at most one per Story, so the quiz spans topics.
export async function quizPool(db: Db) {
  const rows = await db.execute<QuizSource>(sql`
    select id, headline, neutral from (
      select distinct on (coalesce(e.story_id, e.id)) e.id, e.headline, e.neutral, e.first_seen_at,
             (select count(distinct a.source_id) from articles a where a.event_id = e.id) as outlets
      from events e
      where e.status = 'published' and e.headline is not null and e.neutral is not null
        and e.first_seen_at > now() - ${QUIZ_WINDOW_HOURS}::int * interval '1 hour'
      order by coalesce(e.story_id, e.id), outlets desc, e.first_seen_at desc
    ) per_story
    order by outlets desc, first_seen_at desc, id
    limit ${QUIZ_EVENT_POOL}
  `);
  return [...rows];
}

async function askQuiz(gemini: Gemini, cards: QuizSource[]) {
  const prompt = quizPrompt(cards);
  const first = await gemini.askJson("quiz", prompt, quizSchema, QUIZ_MODEL);
  let checked = validateQuiz(parseQuiz(first), cards);
  if (!checked.errors.length) return checked.questions;

  const second = await gemini.askJson("validate_retry", retryQuizPrompt(prompt, first, checked.errors), quizSchema, QUIZ_MODEL);
  checked = validateQuiz(parseQuiz(second), cards);
  if (!checked.errors.length) return checked.questions;
  console.error(`ALERT: daily quiz failed validation: ${checked.errors.join("; ").slice(0, 500)}`);
  return null;
}

// Writes today's quiz (IST) once. Safe to re-run: an existing quiz is left alone.
export async function writeDailyQuiz(db: Db, gemini: Gemini, now = new Date()): Promise<QuizResult> {
  const quizDate = todayDate(now);
  const [existing] = await db.select({ id: quizzes.id }).from(quizzes).where(eq(quizzes.quizDate, quizDate));
  if (existing) return "exists";

  const cards = await quizPool(db);
  if (cards.length < QUIZ_QUESTIONS) return "too_few_cards";

  const questions = await askQuiz(gemini, cards);
  if (!questions) return "failed";
  await db.insert(quizzes).values({ quizDate, questions, genVersion: QUIZ_PROMPT_VERSION }).onConflictDoNothing({ target: quizzes.quizDate });
  return "written";
}

// Runs between ticks, so the pool never changes under it.
export async function runDailyQuiz(database: Database, gemini: Gemini) {
  try {
    const result = await withTickLock(database, () => writeDailyQuiz(database.db, gemini));
    console.log(`quiz: ${result}`);
    return result;
  } catch (error) {
    console.warn("quiz stopped:", error instanceof Error ? error.message.slice(0, 200) : error);
    return "failed" as const;
  }
}
