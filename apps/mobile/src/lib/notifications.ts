import { t } from "./i18n";
import {
  pushDataSchema,
  PUSH_ASK_AFTER_CARDS,
  PUSH_ASK_GAP_DAYS,
  PUSH_ASK_MAX,
  STREAK_MIN_CARDS,
  STREAK_REMINDER_HOUR,
  STREAK_REMINDER_MIN_DAYS,
  STREAK_REMINDER_MINUTE,
  TIMEZONE_UTC_OFFSET_MINUTES,
} from "@fr/shared";
import { cardsLeftToday, countsToday, dayOf, visibleStreak, type StreakState } from "./streak";

// Pure rules for notifications: what the reader chose, when to ask for permission, when the streak reminder fires
// and which links a tap may open. The store (src/notifications.ts) does the device work.

// What the reader wants. breaking and quiz are sent by the server; streak is a reminder the phone sets itself.
export type NotifyPrefs = { breaking: boolean; quiz: boolean; streak: boolean };
export const DEFAULT_PREFS: NotifyPrefs = { breaking: true, quiz: true, streak: true };

// The soft ask: the first day the app was opened, how many times the sheet was shown, and the last day it was.
export type AskState = { firstDay: string | null; asks: number; lastAskDay: string | null };
export const NO_ASKS: AskState = { firstDay: null, asks: 0, lastAskDay: null };

// "undetermined": the phone has not asked yet (or can ask again). "blocked": denied and the system will not ask
// again, so only the phone's settings can turn it on.
export type PermissionState = "unknown" | "undetermined" | "granted" | "blocked";

export function permissionState(status: string, canAskAgain: boolean): PermissionState {
  if (status === "granted") return "granted";
  if (canAskAgain) return "undetermined";
  return "blocked";
}

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

// The sheet after PUSH_ASK_AFTER_CARDS cards of a visit, never on the day of the first launch, never in a visit
// that already showed the sign-in or update sheet, at most PUSH_ASK_MAX times and PUSH_ASK_GAP_DAYS apart.
export function softAskDue(input: {
  ask: AskState;
  permission: PermissionState;
  now: Date;
  visitCards: number;
  sheetShownThisVisit: boolean;
}) {
  const { ask, permission, now, visitCards, sheetShownThisVisit } = input;
  if (permission !== "undetermined" || sheetShownThisVisit || visitCards < PUSH_ASK_AFTER_CARDS) return false;
  const today = dayOf(now);
  if (!ask.firstDay || dayNumber(today) <= dayNumber(ask.firstDay)) return false;
  if (ask.asks >= PUSH_ASK_MAX) return false;
  return !ask.lastAskDay || dayNumber(today) - dayNumber(ask.lastAskDay) >= PUSH_ASK_GAP_DAYS;
}

export function recordFirstDay(ask: AskState, now: Date): AskState {
  return ask.firstDay ? ask : { ...ask, firstDay: dayOf(now) };
}

export function recordAsk(ask: AskState, now: Date): AskState {
  return { ...ask, asks: ask.asks + 1, lastAskDay: dayOf(now) };
}

// Today's reminder time in India, as an instant.
export function reminderTime(now: Date) {
  const day = dayOf(now);
  const midnight = Date.parse(`${day}T00:00:00Z`) - TIMEZONE_UTC_OFFSET_MINUTES * 60_000;
  return new Date(midnight + (STREAK_REMINDER_HOUR * 60 + STREAK_REMINDER_MINUTE) * 60_000);
}

// When to remind the reader to keep their streak today, or null: only with a streak of STREAK_REMINDER_MIN_DAYS or
// more that today has not counted for yet, and only before the reminder time has passed.
export function streakReminder(state: StreakState, now: Date) {
  const days = visibleStreak(state, now);
  if (days < STREAK_REMINDER_MIN_DAYS || countsToday(state, now)) return null;
  const at = reminderTime(now);
  if (at.getTime() <= now.getTime()) return null;
  // Cards left is counted now; by the evening the reader may have read some, but then the reminder is re-set.
  const left = cardsLeftToday(state, now) || STREAK_MIN_CARDS;
  return {
    at,
    title: `Keep your ${days}-day streak`,
    body: `Read ${left === 1 ? "1 more story" : `${left} stories`} before midnight to make it ${days + 1}.`,
  };
}

const EVENT_URL = /^\/event\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TapTarget = "/" | "/quiz" | `/event/${string}`;

// Where a tapped notification leads, or null for anything unexpected: a notification is data from outside.
export function tapTarget(data: unknown): TapTarget | null {
  const parsed = pushDataSchema.safeParse(data);
  if (!parsed.success) return null;
  const { url } = parsed.data;
  if (url === "/" || url === "/quiz") return url;
  if (EVENT_URL.test(url)) return url as TapTarget;
  return null;
}

// The banner shows only an https photo.
export function bannerImage(data: unknown) {
  const parsed = pushDataSchema.safeParse(data);
  const image = parsed.success ? parsed.data.image : undefined;
  return image?.startsWith("https://") ? image : null;
}

// Stored values are untrusted: anything malformed falls back to the defaults.
export function parsePrefs(raw: string | null): NotifyPrefs {
  try {
    const value = JSON.parse(raw ?? "") as Partial<NotifyPrefs>;
    return {
      breaking: typeof value.breaking === "boolean" ? value.breaking : DEFAULT_PREFS.breaking,
      quiz: typeof value.quiz === "boolean" ? value.quiz : DEFAULT_PREFS.quiz,
      streak: typeof value.streak === "boolean" ? value.streak : DEFAULT_PREFS.streak,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

export function parseAsk(raw: string | null): AskState {
  try {
    const value = JSON.parse(raw ?? "") as Partial<AskState>;
    return {
      firstDay: isDay(value.firstDay) ? value.firstDay : null,
      asks: typeof value.asks === "number" && Number.isInteger(value.asks) && value.asks >= 0 ? value.asks : 0,
      lastAskDay: isDay(value.lastAskDay) ? value.lastAskDay : null,
    };
  } catch {
    return NO_ASKS;
  }
}

// The Account row's value.
export function prefsSummary(prefs: NotifyPrefs, permission: PermissionState) {
  if (permission === "blocked") return t("Blocked");
  if (permission !== "granted") return t("Off");
  const on = [prefs.breaking && t("Breaking"), prefs.quiz && t("quiz"), prefs.streak && t("streak")].filter(Boolean) as string[];
  if (!on.length) return t("Off");
  const text = on.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
