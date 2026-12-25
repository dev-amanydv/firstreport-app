import { FEED_PROGRESS_WINDOW_HOURS } from "@fr/shared";

// The photo a card would like: what is left after about TEXT_BLOCK of text (kicker, 3-line headline, byline,
// ~8 lines of text, action row), between the bounds. fitCard then takes from it when the text needs more.
export const IMAGE_MAX = 240;
export const IMAGE_MIN = 148;
const TEXT_BLOCK = 452;

export function imageHeight(cardHeight: number) {
  return Math.round(Math.min(IMAGE_MAX, Math.max(IMAGE_MIN, cardHeight - TEXT_BLOCK)));
}

// Body and headline type, largest first. The phone's font size setting multiplies every step.
export const TEXT_STEPS = [
  { body: { fontSize: 17, lineHeight: 25 }, headline: { fontSize: 27, lineHeight: 31 } },
  { body: { fontSize: 16, lineHeight: 23.5 }, headline: { fontSize: 25, lineHeight: 29 } },
  { body: { fontSize: 15, lineHeight: 22 }, headline: { fontSize: 23, lineHeight: 27 } },
] as const;
// Long text may squeeze the photo down to this before the type gets smaller, and down to IMAGE_STRIP once the type
// is at its smallest; anything thinner is not worth showing.
export const IMAGE_FLOOR = 100;
export const IMAGE_STRIP = 64;

type FitInput = {
  cardHeight: number;
  // Measured at this step: everything but the photo and the body's own lines, and the body's lines.
  fixedHeight: number;
  bodyHeight: number;
  step: number;
  // As drawn, with the phone's font size applied.
  bodyLineHeight: number;
  readMoreHeight: number;
};
// bodyLines: null when the whole text shows; otherwise the body is cut there and offers "Read more".
export type Fit = { step: number; photo: number; bodyLines: number | null };

// What gives way when a card's text is too tall: the photo down to IMAGE_FLOOR, then the type step by step, then
// the rest of the photo, and only then the end of the text. null means "measure again at the next step".
export function fitCard({ cardHeight, fixedHeight, bodyHeight, step, bodyLineHeight, readMoreHeight }: FitInput): Fit | null {
  const room = Math.floor(cardHeight - fixedHeight - bodyHeight);
  const last = step === TEXT_STEPS.length - 1;
  if (room >= (last ? IMAGE_STRIP : IMAGE_FLOOR)) return { step, photo: Math.min(imageHeight(cardHeight), room), bodyLines: null };
  if (!last) return null;
  if (room >= 0) return { step, photo: 0, bodyLines: null };
  const lines = Math.floor((cardHeight - fixedHeight - readMoreHeight) / bodyLineHeight);
  return { step, photo: 0, bodyLines: Math.max(1, lines) };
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
