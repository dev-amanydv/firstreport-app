import { describe, expect, it } from "vitest";
import { PUSH_ASK_AFTER_CARDS, PUSH_ASK_GAP_DAYS, PUSH_ASK_MAX, STREAK_MIN_CARDS } from "@fr/shared";
import {
  bannerImage,
  DEFAULT_PREFS,
  NO_ASKS,
  parseAsk,
  parsePrefs,
  permissionState,
  prefsSummary,
  recordAsk,
  recordFirstDay,
  reminderTime,
  softAskDue,
  streakReminder,
  tapTarget,
} from "./notifications";
import { NO_STREAK, recordActivity, type StreakState } from "./streak";

// A time in India on the given day.
const at = (day: string, hour = 12, minute = 0) => new Date(Date.parse(`${day}T00:00:00Z`) + ((hour * 60 + minute) - 330) * 60_000);

function readDays(days: string[]): StreakState {
  let state = NO_STREAK;
  for (const day of days) for (let i = 0; i < STREAK_MIN_CARDS; i++) state = recordActivity(state, at(day), { card: `${day}-${i}` });
  return state;
}

describe("permissionState", () => {
  it("tells undetermined from blocked", () => {
    expect(permissionState("granted", false)).toBe("granted");
    expect(permissionState("undetermined", true)).toBe("undetermined");
    expect(permissionState("denied", true)).toBe("undetermined");
    expect(permissionState("denied", false)).toBe("blocked");
  });
});

describe("softAskDue", () => {
  const ask = { firstDay: "2026-12-01", asks: 0, lastAskDay: null };
  const base = { ask, permission: "undetermined" as const, now: at("2026-12-03"), visitCards: PUSH_ASK_AFTER_CARDS, signInShownThisVisit: false };

  it("asks on a later day after enough cards", () => {
    expect(softAskDue(base)).toBe(true);
  });

  it("never asks on the first day, too early in a visit, or after the sign-in sheet", () => {
    expect(softAskDue({ ...base, now: at("2026-12-01") })).toBe(false);
    expect(softAskDue({ ...base, ask: NO_ASKS })).toBe(false);
    expect(softAskDue({ ...base, visitCards: PUSH_ASK_AFTER_CARDS - 1 })).toBe(false);
    expect(softAskDue({ ...base, signInShownThisVisit: true })).toBe(false);
  });

  it("asks only while the phone can still ask", () => {
    expect(softAskDue({ ...base, permission: "granted" })).toBe(false);
    expect(softAskDue({ ...base, permission: "blocked" })).toBe(false);
  });

  it("keeps a gap between asks and stops after the last one", () => {
    const once = recordAsk(ask, at("2026-12-03"));
    expect(softAskDue({ ...base, ask: once, now: at("2026-12-04") })).toBe(false);
    const later = new Date(at("2026-12-03").getTime() + PUSH_ASK_GAP_DAYS * 86_400_000);
    expect(softAskDue({ ...base, ask: once, now: later })).toBe(true);
    const done = { ...ask, asks: PUSH_ASK_MAX, lastAskDay: "2026-11-01" };
    expect(softAskDue({ ...base, ask: done })).toBe(false);
  });

  it("keeps the first day once set", () => {
    const first = recordFirstDay(NO_ASKS, at("2026-12-01"));
    expect(first.firstDay).toBe("2026-12-01");
    expect(recordFirstDay(first, at("2026-12-05"))).toBe(first);
  });
});

describe("streakReminder", () => {
  it("reminds at 20:30 India time when a streak is at risk today", () => {
    const state = readDays(["2026-12-01", "2026-12-02"]);
    const reminder = streakReminder(state, at("2026-12-03", 9));
    expect(reminder?.at.toISOString()).toBe(reminderTime(at("2026-12-03")).toISOString());
    expect(reminder?.at.toISOString()).toBe("2026-12-03T15:00:00.000Z");
    expect(reminder).toMatchObject({ title: "Keep your 2-day streak", body: `Read ${STREAK_MIN_CARDS} stories before midnight to make it 3.` });
  });

  it("counts the cards still needed", () => {
    let state = readDays(["2026-12-01", "2026-12-02"]);
    for (let i = 0; i < STREAK_MIN_CARDS - 1; i++) state = recordActivity(state, at("2026-12-03"), { card: `x${i}` });
    expect(streakReminder(state, at("2026-12-03", 10))?.body).toBe("Read 1 more story before midnight to make it 3.");
  });

  it("stays quiet once today counts, for short streaks, and after the reminder time", () => {
    expect(streakReminder(readDays(["2026-12-01", "2026-12-02", "2026-12-03"]), at("2026-12-03", 9))).toBeNull();
    expect(streakReminder(readDays(["2026-12-02"]), at("2026-12-03", 9))).toBeNull();
    expect(streakReminder(readDays(["2026-12-01", "2026-12-02"]), at("2026-12-03", 21))).toBeNull();
  });
});

describe("tapTarget", () => {
  it("opens a card, the quiz or Today", () => {
    expect(tapTarget({ kind: "breaking", url: "/event/0b6f3c3e-1d2a-4c55-9a43-3f0e2b9d7a11" })).toBe("/event/0b6f3c3e-1d2a-4c55-9a43-3f0e2b9d7a11");
    expect(tapTarget({ kind: "quiz", url: "/quiz" })).toBe("/quiz");
    expect(tapTarget({ kind: "streak", url: "/" })).toBe("/");
  });

  it("ignores anything else", () => {
    expect(tapTarget({ kind: "breaking", url: "https://evil.test" })).toBeNull();
    expect(tapTarget({ kind: "breaking", url: "/event/../profile" })).toBeNull();
    expect(tapTarget({ url: "/quiz" })).toBeNull();
    expect(tapTarget(null)).toBeNull();
  });

  it("shows only an https photo in the banner", () => {
    expect(bannerImage({ kind: "breaking", url: "/", image: "https://img.test/a.jpg" })).toBe("https://img.test/a.jpg");
    expect(bannerImage({ kind: "breaking", url: "/", image: "http://img.test/a.jpg" })).toBeNull();
  });
});

describe("stored values", () => {
  it("falls back to defaults on bad data", () => {
    expect(parsePrefs("nope")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ breaking: false, quiz: "yes" }))).toEqual({ ...DEFAULT_PREFS, breaking: false });
    expect(parseAsk(JSON.stringify({ firstDay: "2026-12-01", asks: -1 }))).toEqual({ firstDay: "2026-12-01", asks: 0, lastAskDay: null });
  });

  it("summarises the choices for the Account row", () => {
    expect(prefsSummary(DEFAULT_PREFS, "granted")).toBe("Breaking, quiz, streak");
    expect(prefsSummary({ breaking: false, quiz: true, streak: false }, "granted")).toBe("Quiz");
    expect(prefsSummary(DEFAULT_PREFS, "undetermined")).toBe("Off");
    expect(prefsSummary(DEFAULT_PREFS, "blocked")).toBe("Blocked");
  });
});
