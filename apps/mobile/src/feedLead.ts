import { useSyncExternalStore } from "react";
import { Keyboard } from "react-native";
import { router } from "expo-router";
import type { TapTarget } from "./lib/notifications";

// The story a tapped breaking-news notification puts first in Top stories, with the newest stories after it.
// It stays first until the reader taps the FirstReport name, picks a category, or comes back after a long absence.
// n goes up with every tap, so the same story can be opened twice; at is when it was tapped.
export type FeedLead = { id: string; n: number; at: number };

let current: FeedLead | null = null;
let taps = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function clearFeedLead() {
  if (!current) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFeedLead() {
  return useSyncExternalStore(subscribe, () => current);
}

const EVENT_PREFIX = "/event/";

// Opens what a notification or the in-app banner points at: a story in the feed, the quiz, or Today.
export function openNotification(target: TapTarget) {
  // Changing tab does not close it, and it would cover the story.
  Keyboard.dismiss();
  if (target === "/quiz") {
    router.push(target);
    return;
  }
  if (target.startsWith(EVENT_PREFIX)) {
    current = { id: target.slice(EVENT_PREFIX.length), n: ++taps, at: Date.now() };
    emit();
  }
  // Closes any screen on top of the tabs; from Explore or You it only changes tab. A push would stack a second feed.
  if (router.canDismiss()) router.dismissTo("/");
  else router.navigate("/");
}
