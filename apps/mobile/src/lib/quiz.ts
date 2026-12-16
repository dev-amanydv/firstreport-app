import type { Quiz } from "@fr/shared";
import { APP_LINK } from "./share";

// The reader's answers (option indices, in question order) per quiz date. Only the last few days are kept.
export type QuizAnswers = Record<string, number[]>;
const DAYS_KEPT = 7;

export function score(quiz: Quiz, answers: number[]) {
  return answers.filter((answer, i) => quiz.questions[i]?.answerIndex === answer).length;
}

export const isFinished = (quiz: Quiz, answers: number[]) => answers.length >= quiz.questions.length;

// "2 Dec", from "2026-12-02", without depending on the phone's locale data.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function quizDateLabel(date: string) {
  const [, month, day] = date.split("-").map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]}`;
}

// Wordle-style: the score and one square per question, no spoilers.
export function shareResult(quiz: Quiz, answers: number[]) {
  const squares = quiz.questions.map((question, i) => (answers[i] === question.answerIndex ? "🟩" : "🟥")).join("");
  return `FirstReport Daily Quiz · ${quizDateLabel(quiz.date)}\n${score(quiz, answers)}/${quiz.questions.length} ${squares}\n\nHow would you score? ${APP_LINK}`;
}

export function withAnswer(all: QuizAnswers, date: string, index: number, answer: number): QuizAnswers {
  const current = all[date] ?? [];
  if (current.length !== index) return all;
  const next = { ...all, [date]: [...current, answer] };
  const keep = Object.keys(next).sort().slice(-DAYS_KEPT);
  return Object.fromEntries(keep.map((day) => [day, next[day]!]));
}

// Stored state is untrusted: anything malformed is dropped.
export function parseAnswers(raw: string | null): QuizAnswers {
  try {
    const value = JSON.parse(raw ?? "") as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        ([date, answers]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Array.isArray(answers) && answers.every((a) => Number.isInteger(a) && a >= 0),
      ),
    ) as QuizAnswers;
  } catch {
    return {};
  }
}

export function editionDate(date: string) {
  const [year, month, day] = date.split("-");
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${Number(day)} ${months[Number(month) - 1]} ${year}`;
}

export function reviewGroups(quiz: Quiz, answers: number[]) {
  const rows = quiz.questions.map((q, index) => ({ q, index }));
  return {
    missed: rows.filter(({ q, index }) => q.answerIndex !== answers[index]),
    correct: rows.filter(({ q, index }) => q.answerIndex === answers[index]),
  };
}

export function quizEntryLine(quiz: Quiz, answers: number[]) {
  const total = quiz.questions.length;
  if (isFinished(quiz, answers)) return `${score(quiz, answers)}/${total} · See result`;
  const left = total - answers.length;
  return answers.length ? `${left} question${left === 1 ? "" : "s"} left` : `${total} questions · about 2 min`;
}
