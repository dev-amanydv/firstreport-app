import { describe, expect, it } from "vitest";
import type { Quiz } from "@fr/shared";
import { editionDate, quizEntryLine, reviewGroups, isFinished, parseAnswers, quizDateLabel, score, shareResult, withAnswer } from "./quiz";

const quiz: Quiz = {
  date: "2026-12-02",
  questions: [0, 1, 2].map((answerIndex) => ({
    eventId: "00000000-0000-4000-8000-000000000001",
    question: "Q?",
    options: ["a", "b", "c", "d"],
    answerIndex,
  })),
};

describe("quiz", () => {
  it("scores and shares without spoilers", () => {
    expect(score(quiz, [0, 3, 2])).toBe(2);
    expect(isFinished(quiz, [0, 3])).toBe(false);
    expect(quizDateLabel("2026-12-02")).toBe("2 Dec");
    expect(shareResult(quiz, [0, 3, 2])).toContain("2/3 🟩🟥🟩");
  });

  it("keeps the edition date and puts misses first without changing the quiz", () => {
    expect(editionDate(quiz.date)).toBe("2 December 2026");
    expect(quizEntryLine(quiz, [])).toBe("3 questions · about 2 min");
    expect(quizEntryLine(quiz, [0, 3])).toBe("1 question left");
    expect(quizEntryLine(quiz, [0, 3, 2])).toBe("2/3 · See result");
    expect(reviewGroups(quiz, [0, 3, 2]).missed.map((row) => row.index)).toEqual([1]);
    expect(reviewGroups(quiz, [0, 1, 2]).correct).toHaveLength(3);
    expect(reviewGroups(quiz, [1, 2, 3]).missed).toHaveLength(3);
    expect(quiz.questions[0]?.answerIndex).toBe(0);
  });

  it("only takes the next answer and keeps a week", () => {
    let all = withAnswer({}, "2026-12-02", 0, 1);
    expect(withAnswer(all, "2026-12-02", 0, 2)).toBe(all);
    all = withAnswer(all, "2026-12-02", 1, 2);
    expect(all["2026-12-02"]).toEqual([1, 2]);
    for (let d = 10; d < 20; d++) all = withAnswer(all, `2026-11-${d}`, 0, 0);
    expect(Object.keys(all)).toHaveLength(7);
    expect(all["2026-12-02"]).toEqual([1, 2]);
  });

  it("drops malformed stored answers", () => {
    expect(parseAnswers(JSON.stringify({ "2026-12-02": [1, 2], bad: [1], "2026-12-01": ["x"] }))).toEqual({ "2026-12-02": [1, 2] });
    expect(parseAnswers("[]")).toEqual({});
    expect(parseAnswers(null)).toEqual({});
  });
});
