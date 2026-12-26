import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, createAudioPlaylist, setAudioModeAsync, type AudioPlayer, type AudioPlaylist, type AudioPlaylistStatus } from "expo-audio";
import { Directory, File, Paths } from "expo-file-system";
import { LISTEN_DOWNLOAD_TRIES, LISTEN_RETRY_MS, LISTEN_WAIT_MAX_MS, type CardPayload } from "@fr/shared";
import { fetchAudioUrl, fetchListenFeed, HttpError, type AudioPart, type FeedTabId } from "./api/client";
import { getLang, parseLang, type Lang } from "./lib/i18n";
import { listenQueue, parseListenMode, toAppend, toPrepare, type Clips, type ListenMode } from "./lib/listen";
import { onReadingStart, stopReading } from "./readAloud";

// Driving mode: the day's stories read one after another, with the app open, behind another app or with the
// screen locked. The phone's player holds one track per story, so its own Next (lock screen, car buttons) is the
// next story. Clips are downloaded a few ahead and joined in order.
//
// There are no timers here: Android freezes them while the app is in the background. Everything moves on player
// events; while there is nothing to play, a silent clip keeps the app alive and its events drive the retries.

export type ListenPhase =
  | "loading" // the first clip, or a "tell me more", is on its way
  | "playing"
  | "paused"
  | "waiting" // the clips on the phone ran out and the next one is not here
  | "done"
  | "unavailable" // no voice at all: switched off, over the month's cap, or no stories
  | "untranslated"; // Hindi is chosen and no story of the past day is in Hindi yet
type State = { phase: ListenPhase; mode: ListenMode; lang: Lang; cards: CardPayload[]; index: number; more: boolean };

let state: State = { phase: "loading", mode: "headlines", lang: "en", cards: [], index: 0, more: false };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const MODE_KEY = "fr.listenMode";
// Unset until the reader picks one here; until then driving mode follows the app's language.
const LANG_KEY = "fr.listenLang";
export const isOver = (phase: ListenPhase) => phase === "done" || phase === "unavailable" || phase === "untranslated";
const SILENCE = require("../assets/silence.mp3");

let playlist: AudioPlaylist | null = null;
let silence: AudioPlayer | null = null;

let category: FeedTabId = null;
let active = false;
// Bumped by every start, stop and mode change, so an answer meant for an earlier one is dropped.
let run = 0;
let clips: Clips = [];
// What the player holds, in its order: a story, or its "tell me more".
let tracks: { card: number; more: boolean }[] = [];
let track = 0;
// The next story to join the player.
let pointer = 0;
// Whether the reader wants sound. A call pauses the player without changing this.
let wanted = true;
// The player has nothing left to play, though more stories may be coming.
let ended = false;
let waitingSince = 0;
// Bumped by every jump, so a "tell me more" that arrives late never pulls the reader back.
let moreRequest = 0;
let heard = new Set<string>();
// Clips on the phone this session, so switching modes and back downloads nothing again.
const files = new Map<string, string>();
const downloadFailures = new Map<string, number>();

function getPlaylist() {
  if (!playlist) {
    playlist = createAudioPlaylist({ updateInterval: 500 });
    playlist.addListener("playlistStatusUpdate", onStatus);
  }
  return playlist;
}

function keepAlive(on: boolean) {
  if (on && !silence) {
    silence = createAudioPlayer(SILENCE, { updateInterval: 1_000 });
    silence.loop = true;
    silence.addListener("playbackStatusUpdate", onSilence);
  }
  if (on) {
    if (!waitingSince) waitingSince = Date.now();
    silence!.play();
  } else {
    waitingSince = 0;
    silence?.pause();
  }
}

function onSilence() {
  if (!active || !waitingSince) return;
  if (Date.now() - waitingSince > LISTEN_WAIT_MAX_MS) {
    wanted = false;
    keepAlive(false);
    set({ phase: "paused" });
    return;
  }
  prepare();
}

// The lock screen and the car's display.
function showTrack() {
  const card = state.cards[state.index];
  if (!card) return;
  const metadata = { title: card.headline, artist: "FirstReport", albumTitle: `${state.index + 1} / ${state.cards.length}` };
  getPlaylist().updateLockScreenMetadata(metadata);
}

function onStatus(status: AudioPlaylistStatus) {
  if (!active || !tracks.length) return;
  // A file the player cannot read: carry on from the next story.
  if ("error" in status && status.error && !ended) return skipBroken();
  if (status.didJustFinish && !ended && status.currentIndex === track) {
    // A clip that joined at the very moment the last one ended is not started by the player itself.
    return track + 1 < tracks.length ? playTrack(track + 1) : onEnded();
  }
  // An event sent before the last change to the track list speaks of tracks that have moved.
  if (status.trackCount !== tracks.length) return;
  if (ended || state.phase === "loading") return;

  const current = tracks[status.currentIndex];
  if (current && status.currentIndex !== track) {
    track = status.currentIndex;
    set({ index: current.card, more: current.more });
    showTrack();
  }
  if (status.playing) {
    wanted = true;
    if (state.phase !== "playing") set({ phase: "playing" });
  } else if (status.isLoaded && !status.isBuffering && state.phase === "playing") set({ phase: "paused" });
  prepare();
}

function skipBroken() {
  if (state.index + 1 < state.cards.length) begin(state.cards, state.index + 1);
  else finish();
}

function onEnded() {
  ended = true;
  append();
  if (!ended) return;
  if (pointer >= state.cards.length) return finish();
  set({ phase: wanted ? "waiting" : "paused", index: pointer, more: false });
  keepAlive(wanted);
  prepare();
}

function finish() {
  keepAlive(false);
  playlist?.pause();
  playlist?.clearLockScreenControls();
  set({ phase: tracks.length ? "done" : "unavailable", more: false });
}

// Plays the track at this place in the player, from its start.
function playTrack(index: number) {
  const next = tracks[index];
  if (!next) return;
  moreRequest++;
  ended = false;
  wanted = true;
  track = index;
  keepAlive(false);
  const player = getPlaylist();
  player.skipTo(index);
  player.play();
  set({ phase: "playing", index: next.card, more: next.more });
  showTrack();
  prepare();
}

// Hands the player every clip that is next in line, and starts it if it had run dry.
function append() {
  const { ready, next } = toAppend(clips, state.cards.length, pointer);
  pointer = next;
  const first = tracks.length;
  for (const clip of ready) {
    tracks.push({ card: clip.index, more: false });
    getPlaylist().add({ uri: clip.uri });
  }
  if (ended && ready.length && wanted && !(state.phase === "loading" && state.more)) playTrack(first);
  else if (ended && !ready.length && pointer >= state.cards.length && state.phase !== "done" && !state.more) finish();
}

function prepare() {
  if (!active || isOver(state.phase)) return;
  const from = ended ? pointer : state.index;
  for (const index of toPrepare(clips, state.cards.length, from, state.mode, Date.now())) void load(index);
}

// A refusal is final for this session; no signal, or a server in trouble, is worth another try.
const refused = (error: unknown) => error instanceof HttpError && (error.status === 503 || error.status === 404);

const clipKey = (card: CardPayload, part: AudioPart) => `${card.id}-${state.lang}-${part}`;

async function clipFile(card: CardPayload, part: AudioPart): Promise<string> {
  const key = clipKey(card, part);
  const stored = files.get(key);
  if (stored) return stored;
  const url = (part === "headline" ? card.headlineAudioUrl : card.audioUrl) ?? (await fetchAudioUrl(card.id, part, state.lang));
  try {
    const file = await File.downloadFileAsync(url, new File(clipFolder(), `${key}.mp3`), { idempotent: true });
    files.set(key, file.uri);
    return file.uri;
  } catch (error) {
    downloadFailures.set(key, (downloadFailures.get(key) ?? 0) + 1);
    throw error;
  }
}

function clipFolder() {
  const folder = new Directory(Paths.cache, "listen");
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  return folder;
}

async function load(index: number) {
  const card = state.cards[index]!;
  const mine = run;
  clips[index] = { state: "loading" };
  const part: AudioPart = state.mode === "full" ? "card" : "headline";
  try {
    // A story that cannot be voiced in full (the month's characters) is still worth its headline.
    const uri = await clipFile(card, part).catch((error: unknown) => {
      if (part === "card" && refused(error)) return clipFile(card, "headline");
      throw error;
    });
    if (mine !== run) return;
    clips[index] = { state: "ready", uri };
  } catch (error) {
    if (mine !== run) return;
    const hopeless = refused(error) || (downloadFailures.get(clipKey(card, part)) ?? 0) >= LISTEN_DOWNLOAD_TRIES;
    clips[index] = hopeless ? { state: "skipped" } : { state: "retry", at: Date.now() + LISTEN_RETRY_MS };
    if (!hopeless && state.phase === "loading" && !state.more) set({ phase: "waiting" });
  }
  append();
  prepare();
}

// Reads these cards from one of them on, in the current mode.
function begin(cards: CardPayload[], from: number) {
  run++;
  clips = [];
  tracks = [];
  track = 0;
  pointer = from;
  ended = true;
  wanted = true;
  const player = getPlaylist();
  player.pause();
  player.clear();
  set({ cards, index: from, more: false, phase: cards.length ? "loading" : "unavailable" });
  if (!cards.length) return;
  heard = new Set([...heard, ...cards.map((card) => card.id)]);
  const card = cards[from]!;
  player.setActiveForLockScreen(
    true,
    { title: card.headline, artist: "FirstReport", albumTitle: `${from + 1} / ${cards.length}` },
    { showNextTrack: true, showPreviousTrack: true },
  );
  keepAlive(true);
  prepare();
}

// null when the feed cannot be reached.
async function fetchQueue(): Promise<CardPayload[] | null> {
  const mine = run;
  try {
    const feed = await fetchListenFeed(category, state.lang);
    return mine === run ? listenQueue(feed.items, Date.now(), state.lang, heard) : null;
  } catch {
    return null;
  }
}

export async function startListening(from: FeedTabId) {
  stopReading();
  active = true;
  const mine = ++run;
  category = from;
  heard = new Set();
  files.clear();
  downloadFailures.clear();
  set({ phase: "loading", cards: [], index: 0, more: false });
  // Sound with the ringer on silent, in place of other apps' sound (the lock-screen controls need that), and
  // on after the app is left.
  const [stored, storedLang] = await Promise.all([
    AsyncStorage.getItem(MODE_KEY).catch(() => null),
    AsyncStorage.getItem(LANG_KEY).catch(() => null),
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix", shouldPlayInBackground: true }).catch(() => {}),
  ]);
  if (mine !== run) return;
  // The last session's clips.
  try {
    const folder = new Directory(Paths.cache, "listen");
    if (folder.exists) folder.delete();
  } catch {
    // Left for the system to clear.
  }
  set({ mode: parseListenMode(stored), lang: parseLang(storedLang) ?? getLang() });
  await beginDay();
}

// The day's stories in the current language, from the newest.
async function beginDay() {
  const mine = run;
  const queue = await fetchQueue();
  if (mine !== run) return;
  if (queue?.length) begin(queue, 0);
  else set({ phase: queue && state.lang !== "en" ? "untranslated" : "unavailable" });
}

// Starts the day again in the other language: the two do not hold the same stories.
export function setListenLang(lang: Lang) {
  if (!active || lang === state.lang) return;
  void AsyncStorage.setItem(LANG_KEY, lang).catch(() => {});
  run++;
  moreRequest++;
  heard = new Set();
  clips = [];
  tracks = [];
  ended = true;
  wanted = true;
  playlist?.pause();
  playlist?.clear();
  keepAlive(false);
  set({ lang, phase: "loading", cards: [], index: 0, more: false });
  void beginDay();
}

export function stopListening() {
  if (!active) return;
  active = false;
  run++;
  tracks = [];
  keepAlive(false);
  playlist?.pause();
  playlist?.clear();
  playlist?.clearLockScreenControls();
}

export function pauseListening() {
  if (!active || isOver(state.phase)) return;
  wanted = false;
  playlist?.pause();
  keepAlive(false);
  set({ phase: "paused" });
}

export function toggleListening() {
  if (state.phase === "paused") {
    wanted = true;
    if (!ended) {
      if (state.more && !tracks[track]?.more) {
        // Resumed before the full story came: back to the headline.
        return playTrack(track);
      }
      getPlaylist().play();
      return set({ phase: "playing" });
    }
    const waitingFor = tracks.findIndex((item) => !item.more && item.card >= state.index);
    if (waitingFor >= 0) return playTrack(waitingFor);
    set({ phase: "waiting" });
    keepAlive(true);
    append();
    prepare();
  } else pauseListening();
}

export function nextStory() {
  if (track + 1 < tracks.length && !ended) return playTrack(track + 1);
  if (ended) return;
  playlist?.pause();
  wanted = true;
  onEnded();
}

export function previousStory() {
  if (!state.cards.length || state.phase === "loading") return;
  // Run dry, the last story played is the one before.
  if (ended && tracks.length) return playTrack(tracks.length - 1);
  if (track > 0) return playTrack(track - 1);
  if (state.index > 0) return begin(state.cards, state.index - 1);
  if (tracks.length) playTrack(0);
}

// Reads the current story in full, then carries on. A second tap moves on to the next story.
// Answers whether it could.
export async function tellMeMore(): Promise<boolean> {
  if (state.more) {
    if (state.phase !== "loading") nextStory();
    return true;
  }
  const card = state.cards[state.index];
  if (!card || !tracks.length || (state.phase !== "playing" && state.phase !== "paused") || ended) return true;
  const mine = ++moreRequest;
  const session = run;
  const at = track;
  playlist?.pause();
  set({ phase: "loading", more: true });
  keepAlive(true);
  const uri = await clipFile(card, "card").catch(() => null);
  if (session !== run || mine !== moreRequest || !active) return true;
  const pausedMeanwhile = state.phase === "paused";
  if (!uri) {
    set({ more: false });
    if (!pausedMeanwhile) playTrack(at);
    return false;
  }
  tracks.splice(at + 1, 0, { card: tracks[at]!.card, more: true });
  getPlaylist().insert({ uri }, at + 1);
  if (pausedMeanwhile) {
    // Paused while it was loading: ready to play, but silent.
    track = at + 1;
    getPlaylist().skipTo(at + 1);
    keepAlive(false);
  } else playTrack(at + 1);
  return true;
}

// Carries on from the same story in the other mode.
export function setListenMode(mode: ListenMode) {
  if (mode === state.mode) return;
  void AsyncStorage.setItem(MODE_KEY, mode).catch(() => {});
  const over = isOver(state.phase);
  set({ mode });
  if (state.cards.length) begin(state.cards, over ? 0 : state.index);
}

// After the last story: whatever has come in since. Answers whether there was anything.
export async function checkForNew(): Promise<boolean> {
  const queue = await fetchQueue();
  if (!active || !queue?.length) return false;
  begin(queue, 0);
  return true;
}

// A card's own speaker, tapped on a screen opened over driving mode.
onReadingStart(pauseListening);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const useListening = () => useSyncExternalStore(subscribe, () => state);
