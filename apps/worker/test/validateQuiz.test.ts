import { describe, expect, it } from "vitest";
import { QUIZ_QUESTIONS } from "@fr/shared";
import { parseQuiz, type QuizSource, type RawQuestion } from "../src/prompts/quiz.js";
import { answerInCard, validateQuiz } from "../src/pipeline/validateQuiz.js";

const cards: QuizSource[] = Array.from({ length: 6 }, (_, i) => ({
  id: `00000000-0000-4000-8000-00000000000${i}`,
  headline: `Card ${i} headline`,
  neutral: `Maharashtra police arrested 12 people in Pune after the protest number ${i}.`,
}));

const good = (card: number): RawQuestion => ({
  card,
  question: `Which municipality was affected by protest number ${card}?`,
  subject: ["policy", "courts", "economy"][card % 3]!,
  topic: "Protests",
  impact: 2,
  durability: 2,
  insight: 1,
  sentences: [0],
  options: ["Mumbai", "Pune", "Nagpur", "Nashik"],
  answer: 1,
});
const quiz = () => Array.from({ length: QUIZ_QUESTIONS }, (_, i) => good(i));

describe("answerInCard", () => {
  it("accepts words and numbers stated in the card, in other forms", () => {
    expect(answerInCard("Pune", cards[0]!)).toBe(true);
    expect(answerInCard("12", cards[0]!)).toBe(true);
    expect(answerInCard("Maharashtra's police", cards[0]!)).toBe(true);
    expect(answerInCard("An arrest", cards[0]!)).toBe(true);
    const tariff = { id: "x", headline: "US proposes 25% tariffs", neutral: "Duties of 25 per cent on Indian goods." };
    expect(answerInCard("25 percent", tariff)).toBe(true);
    expect(answerInCard("25%", tariff)).toBe(true);
  });

  it("rejects answers the card does not state", () => {
    expect(answerInCard("Delhi", cards[0]!)).toBe(false);
    expect(answerInCard("15", cards[0]!)).toBe(false);
    expect(answerInCard("12 people in Delhi Gurugram Noida", cards[0]!)).toBe(false);
  });
});

describe("validateQuiz", () => {
  it("passes a good quiz and maps cards to Event ids", () => {
    const { errors, questions } = validateQuiz(quiz(), cards);
    expect(errors).toEqual([]);
    expect(questions[2]).toEqual({
      topic: "Protests",
      explanation: cards[2]!.neutral,
      eventId: cards[2]!.id,
      question: good(2).question,
      options: ["Mumbai", "Pune", "Nagpur", "Nashik"],
      answerIndex: 1,
    });
  });

  it("rejects the wrong number of questions, unknown or repeated cards", () => {
    expect(validateQuiz(quiz().slice(1), cards).errors[0]).toMatch(/exactly/);
    const repeated = quiz();
    repeated[1] = good(0);
    expect(validateQuiz(repeated, cards).errors.join()).toMatch(/already used/);
    const unknown = quiz();
    unknown[0] = { ...good(0), card: 99 };
    expect(validateQuiz(unknown, cards).errors.join()).toMatch(/not one of the numbered cards/);
  });

  it("filters trivia, weak stories, invented details and invalid evidence even with high ratings", () => {
    for (const patch of [
      { question: "What specific items did the police seize during the raid?" },
      { question: "What time did the outage begin?" },
      { question: "Until when did the outage last?" },
      { options: ["11:05 am", "Pune", "Nagpur", "Nashik"] },
      { impact: 1 },
      { insight: 0 },
      { sentences: [1] },
      { sentences: [0, 2] },
      { question: "What changed for 94 people?" },
      { options: ["11", "12", "13", "14"] },
    ]) {
      const bad = [{ ...good(0), ...patch }, ...quiz().slice(1)];
      expect(validateQuiz(bad, cards).questions).toHaveLength(4);
      expect(validateQuiz([...bad, good(5)], cards).errors).toEqual([]);
    }
  });

  it("accepts an eligibility threshold in context and copies the selected passage only", () => {
    const explanation = "Students under 18 now qualify for free bus transfers across the city.";
    const travel = { ...cards[0]!, neutral: "The city announced the change at 11:05 am. " + explanation };
    const question = {
      ...good(0),
      question: "What is available to students under 18?",
      topic: "Student travel",
      options: ["Free bus transfers", "Free metro rides", "Discounted passes", "Free rail travel"],
      answer: 0,
      sentences: [1],
    };
    expect(validateQuiz([question], [travel]).questions[0]?.explanation).toBe(explanation);
    expect(validateQuiz([{ ...question, sentences: [0, 1] }], [travel]).questions).toEqual([]);
  });

  it("keeps concise review headlines and drops redundant or unsupported ones", () => {
    const title = "Why the transfer is free";
    const withTitle = (reviewTitle: string) => validateQuiz([{ ...good(0), reviewTitle }], cards).questions[0]?.reviewTitle;
    expect(withTitle(title)).toBe(title);
    expect(withTitle(good(0).topic)).toBeUndefined();
    expect(withTitle("The 2040 deadline")).toBeUndefined();
  });

  it("limits each subject to two and avoids recent lessons", () => {
    expect(
      validateQuiz(
        quiz().map((q) => ({ ...q, subject: "policy" })),
        cards,
      ).questions,
    ).toHaveLength(2);
    expect(validateQuiz(quiz(), cards, [good(2).question]).questions).toHaveLength(4);
  });

  it("rejects bad options and answers", () => {
    const check = (q: Partial<RawQuestion>) => {
      const bad = quiz();
      bad[0] = { ...good(0), ...q };
      return validateQuiz(bad, cards).errors.join();
    };
    expect(check({ options: ["Pune", "Mumbai", "Nagpur"] })).toMatch(/has 3 options/);
    expect(check({ options: ["Pune", "pune", "Nagpur", "Nashik"], answer: 0 })).toMatch(/the same/);
    expect(check({ answer: 7 })).toMatch(/not an option index/);
    expect(check({ answer: 0 })).toMatch(/not stated in card/);
    expect(check({ question: "Pune police arrested how many?", options: ["Pune", "a", "b", "c"], answer: 0 })).toMatch(/gives away/);
    expect(check({ question: "" })).toMatch(/empty/);
  });
});

describe("parseQuiz", () => {
  it("throws on a malformed answer and fills gaps with invalid values", () => {
    expect(() => parseQuiz({ nope: 1 })).toThrow();
    expect(parseQuiz({ questions: [{ question: " Q? " }] })).toMatchObject([{ card: -1, question: "Q?", options: [], answer: -1 }]);
  });
});
