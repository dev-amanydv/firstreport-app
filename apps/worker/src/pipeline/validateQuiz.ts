import type { QuizQuestionRow } from "@fr/db";
import {
  QUIZ_ANSWER_MIN_OVERLAP,
  QUIZ_OPTION_MAX_WORDS,
  QUIZ_OPTIONS,
  QUIZ_QUESTION_MAX_WORDS,
  QUIZ_QUESTIONS,
} from "@fr/shared";
import type { QuizSource, RawQuestion } from "../prompts/quiz.js";
import { numbersIn, wordCount } from "./validateCard.js";

const STOPWORDS = new Set(
  "a an and are as at be by for from has have in is it its of on or the to was were will with who what which".split(" "),
);

function words(text: string) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !STOPWORDS.has(word) && !/^\d/.test(word));
}

// "arrested" matches "arrest", "Maharashtra's" matches "Maharashtra": long words compare on their first 5 letters.
const stem = (word: string) => (word.length > 5 ? word.slice(0, 5) : word);

// "25%", "25 per cent" and "25 percent" are the same answer.
const spellPercent = (text: string) => text.replace(/%/g, " percent").replace(/\bper\s+cent\b/gi, "percent");

// The correct option must come from its card: every number in it, and most of its words.
export function answerInCard(rawAnswer: string, card: QuizSource) {
  const answer = spellPercent(rawAnswer);
  const text = spellPercent(`${card.headline} ${card.neutral}`);
  const known = new Set(numbersIn(text));
  if (numbersIn(answer).some((number) => !known.has(number))) return false;

  const answerWords = words(answer);
  if (!answerWords.length) return numbersIn(answer).length > 0;
  const cardStems = new Set(words(text).map(stem));
  const found = answerWords.filter((word) => cardStems.has(stem(word))).length;
  return found / answerWords.length >= QUIZ_ANSWER_MIN_OVERLAP;
}

export function validateQuiz(raw: RawQuestion[], cards: QuizSource[]) {
  const errors: string[] = [];
  if (raw.length !== QUIZ_QUESTIONS) errors.push(`there are ${raw.length} questions; write exactly ${QUIZ_QUESTIONS}`);

  const usedCards = new Set<number>();
  raw.forEach((q, i) => {
    const label = `question ${i + 1}`;
    const card = Number.isInteger(q.card) ? cards[q.card] : undefined;
    if (!card) return errors.push(`${label}: "card" ${q.card} is not one of the numbered cards`);
    if (usedCards.has(q.card)) errors.push(`${label}: card ${q.card} is already used by another question`);
    usedCards.add(q.card);

    if (!q.question) errors.push(`${label}: the question is empty`);
    else if (wordCount(q.question) > QUIZ_QUESTION_MAX_WORDS) {
      errors.push(`${label}: the question has ${wordCount(q.question)} words; the limit is ${QUIZ_QUESTION_MAX_WORDS}`);
    }

    if (q.options.length !== QUIZ_OPTIONS) return errors.push(`${label}: it has ${q.options.length} options; write exactly ${QUIZ_OPTIONS}`);
    if (q.options.some((option) => !option)) errors.push(`${label}: an option is empty`);
    if (new Set(q.options.map((option) => option.toLowerCase())).size !== q.options.length) errors.push(`${label}: two options are the same`);
    const long = q.options.find((option) => wordCount(option) > QUIZ_OPTION_MAX_WORDS);
    if (long) errors.push(`${label}: the option "${long}" is longer than ${QUIZ_OPTION_MAX_WORDS} words`);

    const answer = Number.isInteger(q.answer) ? q.options[q.answer] : undefined;
    if (answer === undefined) return errors.push(`${label}: "answer" ${q.answer} is not an option index`);
    if (!answerInCard(answer, card)) errors.push(`${label}: the correct option "${answer}" is not stated in card ${q.card}`);
    if (answer.length >= 4 && q.question.toLowerCase().includes(answer.toLowerCase())) {
      errors.push(`${label}: the question gives away the answer "${answer}"`);
    }
  });

  const questions: QuizQuestionRow[] = raw.map((q) => ({
    eventId: cards[q.card]?.id ?? "",
    question: q.question,
    options: q.options,
    answerIndex: q.answer,
  }));
  return { errors, questions };
}
