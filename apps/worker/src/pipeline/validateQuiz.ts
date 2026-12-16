import type { QuizQuestionRow } from "@fr/db";
import { QUIZ_ANSWER_MIN_OVERLAP, QUIZ_OPTION_MAX_WORDS, QUIZ_OPTIONS, QUIZ_QUESTION_MAX_WORDS, QUIZ_QUESTIONS } from "@fr/shared";
import { sentences, subjects, type QuizSource, type RawQuestion } from "../prompts/quiz.js";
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

const normal = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const recall =
  /\b(?:what|which|exact|at what) (?:time|hour|minute|date|day|month|year|city|venue|number)\b|\b(?:when|where|how many|how much|how long)\b|\b(?:casualties|death toll|body count)\b/i;
const inventory =
  /\b(?:seized?|confiscated?|recovered)\b.*\b(?:raid|probe|search|arrest|police)\b|\b(?:police|raid|probe|search)\b.*\b(?:seized?|confiscated?|recovered)\b/i;
const clock = /\b\d{1,2}(?::\d\d\b|\s*[ap]\.?m\b)/i;
const rating = (q: RawQuestion) => q.impact + q.durability + q.insight;

function check(q: RawQuestion, card: QuizSource, explanation: string): string | undefined {
  if (!q.question) return "the question is empty";
  if (wordCount(q.question) > QUIZ_QUESTION_MAX_WORDS) return "question too long";
  if (q.options.length !== QUIZ_OPTIONS) return `has ${q.options.length} options, expected ${QUIZ_OPTIONS}`;
  if (q.options.some((o) => !normal(o) || wordCount(o) > QUIZ_OPTION_MAX_WORDS)) return "empty or long option";
  if (new Set(q.options.map(normal)).size !== QUIZ_OPTIONS) return "two options are the same";
  const answer = q.options[q.answer];
  if (!Number.isInteger(q.answer) || !answer) return "answer is not an option index";
  if (answer.length >= 4 && normal(q.question).includes(normal(answer))) return "question gives away the answer";
  if (
    recall.test(q.question) ||
    inventory.test(q.question) ||
    [q.question, explanation, ...q.options].some((s) => clock.test(s)) ||
    !words(answer).length
  )
    return "incidental detail or numeric recall";
  if (!subjects.includes(q.subject) || !normal(q.topic) || wordCount(q.topic) > 5) return "invalid subject or topic";
  if (![q.impact, q.durability, q.insight].every((n) => n === 1 || n === 2) || rating(q) < 5) return "insufficient learning value";

  const passage = { ...card, headline: "", neutral: explanation };
  if (!answerInCard(answer, passage)) return "answer not stated in card evidence";
  if (wordCount(explanation) < 8 || wordCount(explanation) > 36) return "explanation needs 8–36 words copied verbatim from the evidence";
  if (numbersIn(q.question).some((n) => !numbersIn(card.headline + " " + card.neutral).includes(n))) return "unsupported number in question";
}

export function validateQuiz(raw: RawQuestion[], cards: QuizSource[], recent: string[] = []) {
  const errors: string[] = [];
  const questions: QuizQuestionRow[] = [];
  const used = new Set<string>();
  const lessons = new Set(recent.map(normal));
  const counts = new Map<string, number>();
  const ranked = raw.map((q, i) => ({ q, i })).sort((a, b) => rating(b.q) - rating(a.q));
  for (const { q, i } of ranked) {
    const card = Number.isInteger(q.card) ? cards[q.card] : undefined;
    const count = counts.get(q.subject) ?? 0;
    const reject = (reason: string) => errors.push(`question ${i + 1}: ${reason}`);
    if (!card) {
      reject("not one of the numbered cards");
      continue;
    }
    const source = sentences(card.neutral);
    const indices = q.sentences;
    if (!indices.length || indices.length > 2 || indices.some((n, j) => !Number.isInteger(n) || !source[n] || n !== indices[0]! + j)) {
      reject("select one or two consecutive source sentences");
      continue;
    }
    const explanation = indices.map((n) => source[n]).join(" ");
    const issue = check(q, card, explanation);
    if (issue) {
      reject(issue);
      continue;
    }
    if (used.has(card.id) || lessons.has(normal(q.question)) || lessons.has(normal(explanation))) {
      reject("story or lesson already used");
      continue;
    }
    if (count >= 2) {
      reject("too many questions on one subject");
      continue;
    }
    counts.set(q.subject, count + 1);
    used.add(card.id);
    lessons.add(normal(q.question));
    lessons.add(normal(explanation));
    const title = q.reviewTitle;
    const showTitle =
      title &&
      wordCount(title) <= 8 &&
      title.length <= 64 &&
      !numbersIn(title).length &&
      ![q.topic, q.question, q.options[q.answer]!, explanation].some((s) => normal(s) === normal(title));
    questions.push({
      eventId: card.id,
      topic: q.topic,
      ...(showTitle ? { reviewTitle: title } : {}),
      explanation,
      question: q.question,
      options: q.options,
      answerIndex: q.answer,
    });
    if (questions.length === QUIZ_QUESTIONS) return { errors: [], questions };
  }
  errors.unshift(`found ${questions.length} useful questions, need exactly ${QUIZ_QUESTIONS}`);
  return { errors, questions };
}
