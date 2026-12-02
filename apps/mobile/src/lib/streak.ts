import { STREAK_MIN_CARDS, TIMEZONE_UTC_OFFSET_MINUTES } from "@fr/shared";

// The daily reading streak, kept on the phone. A day (in India time) counts once the reader has read
// STREAK_MIN_CARDS different cards or finished the quiz. One missed day a week is covered by a free freeze;
// a longer gap starts the streak again.
export type StreakState = {
  // The last day that counted, "YYYY-MM-DD", or null before the first.
  lastDay: string | null;
  current: number;
  best: number;
  // The week whose freeze was used (see missedWeek), so there is one per week.
  freezeWeek: number | null;
  // Progress towards today, which has not counted yet while `cards` is short.
  today: { day: string; cards: string[]; quiz: boolean };
};

export const NO_STREAK: StreakState = { lastDay: null, current: 0, best: 0, freezeWeek: null, today: { day: "", cards: [], quiz: false } };

export function dayOf(now: Date) {
  return new Date(now.getTime() + TIMEZONE_UTC_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
// The week (Monday to Sunday; day 0, 1 Jan 1970, was a Thursday) of the one missed day after `lastDay`.
// Its freeze covers that day, once per week.
const missedWeek = (lastDay: string) => Math.floor((dayNumber(lastDay) + 1 + 3) / 7);

export function countsToday(state: StreakState, now: Date) {
  return state.lastDay === dayOf(now);
}

// Records a card read (an id) or a finished quiz ("quiz"). Returns the same object when nothing changed.
export function recordActivity(state: StreakState, now: Date, what: { card: string } | "quiz"): StreakState {
  const day = dayOf(now);
  const today = state.today.day === day ? state.today : { day, cards: [], quiz: false };
  if (state.lastDay === day) return state;

  let next: StreakState["today"];
  if (what === "quiz") next = { ...today, quiz: true };
  else if (today.cards.includes(what.card)) return state.today === today ? state : { ...state, today };
  else next = { ...today, cards: [...today.cards, what.card] };

  if (!next.quiz && next.cards.length < STREAK_MIN_CARDS) return { ...state, today: next };

  let current = 1;
  let freezeWeek = state.freezeWeek;
  if (state.lastDay && dayNumber(day) - dayNumber(state.lastDay) === 1) current = state.current + 1;
  else if (state.lastDay && dayNumber(day) - dayNumber(state.lastDay) === 2 && state.freezeWeek !== missedWeek(state.lastDay)) {
    current = state.current + 1;
    freezeWeek = missedWeek(state.lastDay);
  }
  return { lastDay: day, current, best: Math.max(state.best, current), freezeWeek, today: { day, cards: [], quiz: next.quiz } };
}

// The streak as shown now: still alive while today can extend it (directly or with the week's freeze).
export function visibleStreak(state: StreakState, now: Date) {
  if (!state.lastDay) return 0;
  const gap = dayNumber(dayOf(now)) - dayNumber(state.lastDay);
  if (gap <= 1) return state.current;
  if (gap === 2 && state.freezeWeek !== missedWeek(state.lastDay)) return state.current;
  return 0;
}

// Cards still needed today, 0 once today counts.
export function cardsLeftToday(state: StreakState, now: Date) {
  if (countsToday(state, now)) return 0;
  const cards = state.today.day === dayOf(now) ? state.today.cards.length : 0;
  return Math.max(0, STREAK_MIN_CARDS - cards);
}

const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

// Stored state is untrusted: anything malformed starts again from nothing.
export function parseStreak(raw: string | null): StreakState {
  try {
    const value = JSON.parse(raw ?? "") as Partial<StreakState>;
    const today = value.today;
    if (
      (value.lastDay === null || isDay(value.lastDay)) &&
      isCount(value.current) &&
      isCount(value.best) &&
      (value.freezeWeek === null || isCount(value.freezeWeek)) &&
      today &&
      (today.day === "" || isDay(today.day)) &&
      Array.isArray(today.cards) &&
      typeof today.quiz === "boolean"
    ) {
      return {
        lastDay: value.lastDay,
        current: value.current,
        best: Math.max(value.best, value.current),
        freezeWeek: value.freezeWeek,
        today: { day: today.day, cards: today.cards.filter((id): id is string => typeof id === "string").slice(0, STREAK_MIN_CARDS), quiz: today.quiz },
      };
    }
  } catch {}
  return NO_STREAK;
}
