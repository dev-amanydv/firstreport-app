import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { NO_STREAK, parseStreak, recordActivity, type StreakState } from "./lib/streak";

// The reading streak, on this phone only. Feed reports each card the reader rests on; the quiz reports a finish.
const KEY = "fr.streak";
let state: StreakState = NO_STREAK;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function loadStreak() {
  loading ??= AsyncStorage.getItem(KEY)
    .catch(() => null)
    .then((raw) => {
      state = parseStreak(raw);
      listeners.forEach((listener) => listener());
    });
  return loading;
}

// Waits for the stored streak, so an early card never overwrites it.
async function record(what: { card: string } | "quiz") {
  await loadStreak();
  const next = recordActivity(state, new Date(), what);
  if (next === state) return;
  state = next;
  listeners.forEach((listener) => listener());
  void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

export const recordCardRead = (id: string) => record({ card: id });
export const recordQuizDone = () => record("quiz");

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// For the streak reminder (src/notifications.ts), which re-sets itself whenever the streak changes.
export const getStreak = () => state;
export const subscribeStreak = subscribe;

export function useStreak() {
  return useSyncExternalStore(subscribe, () => state);
}
