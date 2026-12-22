import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import { fetchAudioUrl } from "./api/client";

// Read aloud: one player for the whole app, so only one card ever speaks. The MP3 is the card's file in R2
// (card.audioUrl), or, for a card no one has played yet, the one the API voices on this first tap.

export type Phase = "idle" | "loading" | "playing" | "paused";
type State = { cardId: string | null; phase: Phase };

let state: State = { cardId: null, phase: "idle" };
// Cards whose audio could not be had this session (over the month's cap, or an error): their speaker hides.
let failed: ReadonlySet<string> = new Set();
const urls = new Map<string, string>();
// Bumped on every new request or stop, so a slow answer for a card the reader has left is dropped.
let request = 0;
let player: AudioPlayer | null = null;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
function set(next: Partial<State>) {
  state = { ...state, ...next };
  emit();
}

function onStatus(status: AudioStatus) {
  if (!state.cardId || state.phase === "idle") return;
  if (status.didJustFinish) set({ cardId: null, phase: "idle" });
  else if (status.playing && !status.isBuffering && state.phase === "loading") set({ phase: "playing" });
}

function getPlayer() {
  if (!player) {
    player = createAudioPlayer(null);
    player.addListener("playbackStatusUpdate", onStatus);
  }
  return player;
}

// Driving mode (src/listen.ts) pauses when a card's speaker is tapped.
let beforeReading = () => {};
export const onReadingStart = (callback: () => void) => {
  beforeReading = callback;
};

export function stopReading() {
  request++;
  player?.pause();
  if (state.cardId) set({ cardId: null, phase: "idle" });
}

// Stops only if this card is the one speaking (a card leaving the screen must not silence another).
export function stopReadingCard(cardId: string) {
  if (state.cardId === cardId) stopReading();
}

export async function toggleReading(card: { id: string; audioUrl?: string | null }) {
  const audio = getPlayer();
  if (state.cardId === card.id) {
    if (state.phase === "playing") {
      audio.pause();
      set({ phase: "paused" });
    } else if (state.phase === "paused") {
      audio.play();
      set({ phase: "playing" });
    } else stopReading();
    return;
  }

  beforeReading();
  const mine = ++request;
  audio.pause();
  set({ cardId: card.id, phase: "loading" });
  try {
    const url = urls.get(card.id) ?? card.audioUrl ?? (await fetchAudioUrl(card.id));
    if (mine !== request) return;
    urls.set(card.id, url);
    // Plays with the ringer on silent (the reader asked for it), and lowers other apps' sound meanwhile. Set on
    // every play: the mode is the whole app's, and driving mode sets its own.
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers", shouldPlayInBackground: false });
    if (mine !== request) return;
    audio.replace({ uri: url });
    audio.play();
  } catch {
    if (mine !== request) return;
    failed = new Set(failed).add(card.id);
    set({ cardId: null, phase: "idle" });
  }
}

// Going to the background ends the reading, so coming back never finds a half-read card paused.
AppState.addEventListener("change", (next) => {
  if (next !== "active") stopReading();
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// This card's phase ("idle" unless it is the one speaking), and whether its audio is unavailable.
export function useReading(cardId: string): { phase: Phase; unavailable: boolean } {
  const phase = useSyncExternalStore(subscribe, () => (state.cardId === cardId ? state.phase : "idle"));
  const unavailable = useSyncExternalStore(subscribe, () => failed.has(cardId));
  return { phase, unavailable };
}
