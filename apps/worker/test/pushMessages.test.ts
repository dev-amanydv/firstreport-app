import { describe, expect, it } from "vitest";
import { PUSH_BODY_MAX_CHARS, PUSH_CHANNEL_BREAKING, PUSH_CHANNEL_DAILY } from "@fr/shared";
import { breakingMessage, firstSentence, inQuietHours, localDayStart, localHour, quizMessage } from "../src/push/messages.js";

// 06:30 UTC is 12:00 in India.
const ist = (hour: number, minute = 0) => new Date(Date.UTC(2026, 11, 19, hour, minute) - 330 * 60_000);

describe("quiet hours", () => {
  it("reads the hour in India time", () => {
    expect(localHour(ist(12))).toBe(12);
    expect(localHour(ist(0, 15))).toBe(0);
  });

  it("is quiet from 22:00 until 07:00", () => {
    expect(inQuietHours(ist(21, 59))).toBe(false);
    expect(inQuietHours(ist(22))).toBe(true);
    expect(inQuietHours(ist(3))).toBe(true);
    expect(inQuietHours(ist(6, 59))).toBe(true);
    expect(inQuietHours(ist(7))).toBe(false);
    expect(inQuietHours(ist(12))).toBe(false);
  });

  it("finds midnight in India of the given day", () => {
    expect(localDayStart(ist(12)).toISOString()).toBe(ist(0).toISOString());
    expect(localDayStart(ist(0, 1)).toISOString()).toBe(ist(0).toISOString());
  });
});

describe("firstSentence", () => {
  it("keeps the first sentence only", () => {
    expect(firstSentence("The RBI cut the repo rate. EMIs will fall.")).toBe("The RBI cut the repo rate.");
  });

  it("does not stop inside a number or an initial", () => {
    expect(firstSentence("The rate is now 5.25% after the U.S. move. More follows.")).toBe("The rate is now 5.25% after the U.S. move.");
  });

  it("cuts a long sentence at a word with an ellipsis", () => {
    const long = "Rescue teams from the NDRF and the state police are searching the river for passengers of vehicles that were on the bridge when it gave way";
    const body = firstSentence(long);
    expect(body.length).toBeLessThanOrEqual(PUSH_BODY_MAX_CHARS);
    expect(body.endsWith("…")).toBe(true);
    expect(long.startsWith(body.slice(0, -1))).toBe(true);
  });
});

describe("breakingMessage", () => {
  const card = { id: "e1", headline: "Bridge collapses in Kesarganj", neutral: "A bridge fell. Rescue is on.", category: "national", imageUrl: "https://img.test/a.jpg" };

  it("uses the card's headline, first sentence and photo, on the high-priority channel", () => {
    expect(breakingMessage(card)).toMatchObject({
      title: "Bridge collapses in Kesarganj",
      subtitle: "Breaking · National",
      body: "A bridge fell.",
      data: { kind: "breaking", url: "/event/e1", image: "https://img.test/a.jpg" },
      channelId: PUSH_CHANNEL_BREAKING,
      priority: "high",
      collapseId: "e1",
      richContent: { image: "https://img.test/a.jpg" },
    });
  });

  it("sends no picture that is not https", () => {
    expect(breakingMessage({ ...card, imageUrl: "http://img.test/a.jpg" }).richContent).toBeUndefined();
    expect(breakingMessage({ ...card, imageUrl: null }).richContent).toBeUndefined();
  });
});

describe("quizMessage", () => {
  it("opens the quiz from the daily channel and replaces itself per day", () => {
    expect(quizMessage("2026-12-19")).toMatchObject({ data: { kind: "quiz", url: "/quiz" }, channelId: PUSH_CHANNEL_DAILY, collapseId: "quiz-2026-12-19" });
  });
});
