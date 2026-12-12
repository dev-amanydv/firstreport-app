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

export function isRendered(page: number, current: number) {
  return page >= current - RENDER_BEHIND && page <= current + RENDER_AHEAD;
}

// Position n of the window's N cards, as a 0–1 bar. Past the window the bar stays full.
export function progress(index: number, windowTotal: number) {
  if (windowTotal <= 0) return 1;
  return Math.min(1, (index + 1) / windowTotal);
}

// Where the "all caught up" page goes: after the last card of the past day, once that card has loaded
// (or after the last card there is). null while it has not loaded, or when the past day has no cards.
export function finishPosition(loaded: number, windowTotal: number, more: boolean) {
  if (windowTotal <= 0 || loaded === 0) return null;
  if (loaded >= windowTotal) return windowTotal;
  return more ? null : loaded;
}
