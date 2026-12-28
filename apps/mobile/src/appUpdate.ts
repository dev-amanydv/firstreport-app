import { useSyncExternalStore } from "react";
import { Linking, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useAppConfig } from "./api/client";
import { parseUpdatePrompts, promptsFor, recordUpdatePrompt, updateStatus, type UpdatePrompts } from "./lib/appUpdate";

// Whether a newer version of the app is out, from /v1/config, and what this phone has already said about it.
const KEY = "fr.appUpdate";
export const APP_VERSION = Constants.expoConfig?.version ?? "";

let prompts: UpdatePrompts | null = null;
// Until the phone's own record is read, nothing is shown: the sheet must not open a third time.
let loaded = false;
const listeners = new Set<() => void>();

function set(next: UpdatePrompts | null) {
  prompts = next;
  listeners.forEach((listener) => listener());
}

export async function loadUpdatePrompts() {
  const stored = parseUpdatePrompts(await AsyncStorage.getItem(KEY).catch(() => null));
  loaded = true;
  set(stored);
}

function save(next: UpdatePrompts) {
  set(next);
  void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

export const updatePrompts = (version: string) => promptsFor(prompts, version);
export const markUpdatePrompted = (version: string) => save(recordUpdatePrompt(updatePrompts(version), new Date()));
export function markUpdateSeen(version: string) {
  if (!updatePrompts(version).seen) save({ ...updatePrompts(version), seen: true });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppUpdate() {
  const release = useAppConfig().data?.updates?.[Platform.OS === "ios" ? "ios" : "android"];
  const state = useSyncExternalStore(subscribe, () => prompts);
  const ready = useSyncExternalStore(subscribe, () => loaded);
  const status = ready ? updateStatus(APP_VERSION, release) : "none";
  return { release, status, unseen: status === "available" && !promptsFor(state, release!.version).seen };
}

// The store's own page: it does the download and the install. False if nothing on the phone could open it.
export function openStore(url: string) {
  return Linking.openURL(url).then(
    () => true,
    () => false,
  );
}
