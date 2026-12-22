import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLang, parseLang, setCurrentLang, type Lang } from "./lib/i18n";

// The reader's language, chosen on the first-launch screen or under Account → Language. Kept on the phone only.
const KEY = "fr.lang";
const ASKED_KEY = "fr.langAsked";
const ENGLISH_NOTE_KEY = "fr.langEnglishNote";
// Written once someone has read a card or finished the tour: they already use the app.
const READ_KEYS = ["fr.streak", "fr.cardsSeen", "fr.tourDone"];

type State = { chosen: Lang | null; hasReadBefore: boolean; asked: boolean };
let state: State = { chosen: null, hasReadBefore: true, asked: true };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// Read before the first render, so nothing shows in the wrong language.
export function loadLanguage() {
  loading ??= Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(ASKED_KEY), ...READ_KEYS.map((key) => AsyncStorage.getItem(key))])
    .then(([raw, asked, ...read]) => {
      state = { chosen: parseLang(raw ?? null), asked: !!asked, hasReadBefore: read.some(Boolean) };
      setCurrentLang(state.chosen ?? "en");
      emit();
    })
    .catch(() => {});
  return loading;
}

export function chooseLanguage(next: Lang) {
  setCurrentLang(next);
  state = { ...state, chosen: next, asked: true };
  void AsyncStorage.setItem(KEY, next).catch(() => {});
  emit();
}

export function markLanguageAsked() {
  state = { ...state, asked: true };
  void AsyncStorage.setItem(ASKED_KEY, "1").catch(() => {});
  emit();
}

// True once per phone: the first English card met after choosing Hindi gets a note saying why.
let noteTaken = false;
export async function takeEnglishNote() {
  if (noteTaken) return false;
  noteTaken = true;
  if (await AsyncStorage.getItem(ENGLISH_NOTE_KEY).catch(() => "1")) return false;
  void AsyncStorage.setItem(ENGLISH_NOTE_KEY, "1").catch(() => {});
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useLanguageState = () => useSyncExternalStore(subscribe, () => state);
export const useLang = () => useSyncExternalStore(subscribe, getLang);
