import { FEED_PROGRESS_WINDOW_HOURS } from "@fr/shared";

// The text below the photo (kicker, 3-line headline, byline, ~8 lines of text, action row) needs about
// TEXT_BLOCK; the photo gets the rest, between the bounds. Shorter phones lose photo, never text.
export const IMAGE_MAX = 240;
export const IMAGE_MIN = 148;
const TEXT_BLOCK = 452;

export function imageHeight(cardHeight: number) {
  return Math.round(Math.min(IMAGE_MAX, Math.max(IMAGE_MIN, cardHeight - TEXT_BLOCK)));
}

// Only the cards next to the current one are mounted; the rest are empty pages.
export const RENDER_BEHIND = 2;
export const RENDER_AHEAD = 2;
// Photos are downloaded further ahead than cards are mounted, so a quick run of swipes still finds them ready.
export const IMAGE_PREFETCH_AHEAD = 5;

export function isRendered(page: number, current: number) {
  return page >= current - RENDER_BEHIND && page <= current + RENDER_AHEAD;
}

// The feed with a notification's story first and not repeated further down. The past day's total already counts a
// story from that day; an older one adds itself, so the "all caught up" page keeps its place.
export function withLead<T extends { id: string; firstSeenAt: string }>(items: T[], windowTotal: number, lead: T | null, now: Date) {
  if (!lead) return { items, windowTotal };
  const older = now.getTime() - Date.parse(lead.firstSeenAt) > FEED_PROGRESS_WINDOW_HOURS * 3_600_000;
  return {
    items: [lead, ...items.filter((item) => item.id !== lead.id)],
    windowTotal: older && windowTotal > 0 ? windowTotal + 1 : windowTotal,
  };
}

// Where the "all caught up" page goes: after the last card of the past day, once that card has loaded
// (or after the last card there is). null while it has not loaded, or when the past day has no cards.
export function finishPosition(loaded: number, windowTotal: number, more: boolean) {
  if (windowTotal <= 0 || loaded === 0) return null;
  if (loaded >= windowTotal) return windowTotal;
  return more ? null : loaded;
}
