import { useSyncExternalStore } from "react";
import type { TapTarget } from "./lib/notifications";

// A breaking-news push that arrived while the app was open, shown by <InAppBanner /> instead of the system banner.
// A new one replaces the current one.
export type Banner = { id: number; headline: string; image: string | null; url: TapTarget };

let current: Banner | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function showBanner(banner: Omit<Banner, "id">) {
  current = { ...banner, id: nextId++ };
  emit();
}

// Only clears the banner it was asked about, so a late timer never hides a newer one.
export function hideBanner(id: number) {
  if (current?.id !== id) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBanner() {
  return useSyncExternalStore(subscribe, () => current);
}
