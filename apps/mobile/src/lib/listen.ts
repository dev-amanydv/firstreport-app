import { FEED_PROGRESS_WINDOW_HOURS, LISTEN_AHEAD, LISTEN_PARALLEL_DOWNLOADS, LISTEN_QUEUE_MAX, type CardPayload, type Lang } from "@fr/shared";

// Driving mode's rules, with no player in them (src/listen.ts holds that).

export type ListenMode = keyof typeof LISTEN_AHEAD;

export const parseListenMode = (raw: string | null): ListenMode => (raw === "full" ? "full" : "headlines");

// What one session reads: the feed's order, the past day only, in one language, and nothing already heard.
export function listenQueue(items: CardPayload[], now: number, lang: Lang, heard: ReadonlySet<string> = new Set()): CardPayload[] {
  const oldest = now - FEED_PROGRESS_WINDOW_HOURS * 3_600_000;
  return items.filter((card) => Date.parse(card.firstSeenAt) > oldest && (card.lang ?? "en") === lang && !heard.has(card.id)).slice(0, LISTEN_QUEUE_MAX);
}

// A story's clip: being fetched, on the phone, waiting for another try, or given up on.
export type Clip = { state: "loading" } | { state: "ready"; uri: string } | { state: "retry"; at: number } | { state: "skipped" };
// One entry per story; undefined = not asked for yet.
export type Clips = (Clip | undefined)[];

// The stories to fetch now: from the one playing to LISTEN_AHEAD beyond it, nearest first, a few at a time.
export function toPrepare(clips: Clips, total: number, current: number, mode: ListenMode, now: number): number[] {
  const loading = clips.filter((clip) => clip?.state === "loading").length;
  const wanted: number[] = [];
  // Skipped stories do not use up the reserve.
  for (let index = current, ahead = 0; index < total && ahead <= LISTEN_AHEAD[mode]; index++) {
    const clip = clips[index];
    if (clip?.state === "skipped") continue;
    ahead++;
    if (!clip || (clip.state === "retry" && clip.at <= now)) wanted.push(index);
  }
  return wanted.slice(0, Math.max(0, LISTEN_PARALLEL_DOWNLOADS - loading));
}

// The clips that can join the player now. Stories play in order, so it stops at the first one not here yet.
export function toAppend(clips: Clips, total: number, from: number): { ready: { index: number; uri: string }[]; next: number } {
  const ready: { index: number; uri: string }[] = [];
  let next = from;
  for (; next < total; next++) {
    const clip = clips[next];
    if (clip?.state === "ready") ready.push({ index: next, uri: clip.uri });
    else if (clip?.state !== "skipped") break;
  }
  return { ready, next };
}

// Long headlines are set smaller, so none ever scrolls or is cut.
export function headlineSize(headline: string, screenHeight: number): number {
  const size = headline.length > 85 ? 32 : headline.length > 65 ? 36 : 40;
  return screenHeight < 720 ? Math.round(size * 0.8) : size;
}
