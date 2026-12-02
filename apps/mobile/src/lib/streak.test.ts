import { describe, expect, it } from "vitest";
import { STREAK_MIN_CARDS } from "@fr/shared";
import { cardsLeftToday, dayOf, NO_STREAK, parseStreak, recordActivity, visibleStreak, type StreakState } from "./streak";

// Noon in India on the given day.
const at = (day: string) => new Date(`${day}T06:30:00Z`);

function readCards(state: StreakState, day: string, count = STREAK_MIN_CARDS) {
  for (let i = 0; i < count; i++) state = recordActivity(state, at(day), { card: `${day}-${i}` });
  return state;
}

describe("dayOf", () => {
  it("uses India time", () => {
    expect(dayOf(new Date("2026-12-01T18:29:00Z"))).toBe("2026-12-01");
    expect(dayOf(new Date("2026-12-01T18:31:00Z"))).toBe("2026-12-02");
  });
});

describe("recordActivity", () => {
  it("counts a day after enough distinct cards, once", () => {
    let state = readCards(NO_STREAK, "2026-12-01", STREAK_MIN_CARDS - 1);
    expect(state.current).toBe(0);
    expect(cardsLeftToday(state, at("2026-12-01"))).toBe(1);
    expect(recordActivity(state, at("2026-12-01"), { card: "2026-12-01-0" }).current).toBe(0);
    state = recordActivity(state, at("2026-12-01"), { card: "new" });
    expect(state).toMatchObject({ lastDay: "2026-12-01", current: 1, best: 1 });
    expect(cardsLeftToday(state, at("2026-12-01"))).toBe(0);
    expect(recordActivity(state, at("2026-12-01"), { card: "more" })).toBe(state);
  });

  it("counts a day for a finished quiz alone", () => {
    expect(recordActivity(NO_STREAK, at("2026-12-01"), "quiz")).toMatchObject({ lastDay: "2026-12-01", current: 1 });
  });

  it("drops partial progress from an earlier day", () => {
    const state = readCards(NO_STREAK, "2026-12-01", STREAK_MIN_CARDS - 1);
    expect(recordActivity(state, at("2026-12-02"), { card: "x" }).today).toEqual({ day: "2026-12-02", cards: ["x"], quiz: false });
  });

  it("grows on consecutive days and covers one missed day a week with the freeze", () => {
    let state = readCards(NO_STREAK, "2026-11-30"); // Monday
    state = readCards(state, "2026-12-01");
    state = readCards(state, "2026-12-03"); // missed Wednesday 2nd: frozen
    expect(state).toMatchObject({ current: 3, best: 3 });
    state = readCards(state, "2026-12-05"); // missed Friday 4th: same week, no freeze left
    expect(state).toMatchObject({ current: 1, best: 3 });
    state = readCards(state, "2026-12-08"); // missed 6th and 7th: two days
    expect(state.current).toBe(1);
    state = readCards(state, "2026-12-10"); // missed Wednesday 9th: a new week's freeze
    expect(state.current).toBe(2);
  });
});

describe("visibleStreak", () => {
  it("stays alive while today can still extend it", () => {
    const state = readCards(readCards(NO_STREAK, "2026-12-01"), "2026-12-02");
    expect(visibleStreak(state, at("2026-12-02"))).toBe(2);
    expect(visibleStreak(state, at("2026-12-03"))).toBe(2);
    expect(visibleStreak(state, at("2026-12-04"))).toBe(2); // the freeze would cover the 3rd
    expect(visibleStreak(state, at("2026-12-05"))).toBe(0);
    expect(visibleStreak(NO_STREAK, at("2026-12-05"))).toBe(0);
  });
});

describe("parseStreak", () => {
  it("round-trips and rejects junk", () => {
    const state = readCards(NO_STREAK, "2026-12-01");
    expect(parseStreak(JSON.stringify(state))).toEqual(state);
    expect(parseStreak("nope")).toBe(NO_STREAK);
    expect(parseStreak(JSON.stringify({ ...state, current: -1 }))).toBe(NO_STREAK);
    expect(parseStreak(null)).toBe(NO_STREAK);
  });
});
