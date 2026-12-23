import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { placeById, type Place } from "@fr/shared";

// The reader's place for local news, picked in app/place.tsx. Kept on the phone only; the feed requests carry it.
const KEY = "fr.place";

let current: Place | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// Read before the first render, so the first feed request already has it.
export function loadPlace() {
  loading ??= AsyncStorage.getItem(KEY)
    .then((id) => {
      current = placeById(id);
      emit();
    })
    .catch(() => {});
  return loading;
}

export function choosePlace(place: Place | null) {
  current = place;
  void (place ? AsyncStorage.setItem(KEY, place.id) : AsyncStorage.removeItem(KEY)).catch(() => {});
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getPlace = () => current;
export const usePlace = () => useSyncExternalStore(subscribe, getPlace);
