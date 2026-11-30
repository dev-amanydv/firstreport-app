import { createContext, useContext, type RefObject } from "react";
import type { HostInstance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TOUR_VERSION, type TourEvent, type TourTarget } from "./lib/tour";

// Whether this phone has finished (or skipped) the current version of the onboarding tour.
const KEY = "fr.tourDone";
let due: Promise<boolean> | null = null;
let offered = false;

export function loadTourDue() {
  due ??= AsyncStorage.getItem(KEY)
    .catch(() => null)
    .then((raw) => !(Number(raw) >= TOUR_VERSION));
  return due;
}

// True once per app launch, and only while the tour is still due: Home opens it from here.
export async function takeTourDue() {
  if (offered) return false;
  offered = true;
  return loadTourDue();
}

export function markTourDone() {
  due = Promise.resolve(false);
  void AsyncStorage.setItem(KEY, String(TOUR_VERSION)).catch(() => {});
}

// Provided only by the tour screen: refs to the controls it points at, and what the reader does with them.
// Everywhere else it is null and the card behaves as usual.
export type TourHooks = {
  targets: Record<TourTarget, RefObject<HostInstance | null>>;
  onEvent: (event: TourEvent) => void;
};

export const TourContext = createContext<TourHooks | null>(null);
export const useTour = () => useContext(TourContext);
