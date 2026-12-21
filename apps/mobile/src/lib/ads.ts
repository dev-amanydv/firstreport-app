import { AD_EVERY, AD_FIRST_AFTER, AD_MAX_PER_DAY, AD_MAX_PER_VISIT, type AdPayload } from "@fr/shared";
import { RENDER_AHEAD } from "./layout";
import { dayOf } from "./streak";

// Pure rules for house ads in the feed. The store (src/ads.ts) keeps the counts; Feed places the pages.

// One ad page, placed after `after` cards (so after = 6 sits between the 6th and 7th card).
export type AdSlot = { after: number; adId: string };

// What the phone remembers: its first day (no ads then), today's count, and the ads shown lately (for rotation).
export type AdHistory = { firstDay: string | null; day: string | null; shownToday: number; recent: string[] };
export const NO_AD_HISTORY: AdHistory = { firstDay: null, day: null, shownToday: 0, recent: [] };
const RECENT_MAX = 12;
const DAY_MS = 24 * 60 * 60_000;

export function parseAdHistory(raw: string | null): AdHistory {
  try {
    const value = JSON.parse(raw ?? "") as Partial<AdHistory>;
    return {
      firstDay: typeof value.firstDay === "string" ? value.firstDay : null,
      day: typeof value.day === "string" ? value.day : null,
      shownToday: typeof value.shownToday === "number" ? value.shownToday : 0,
      recent: Array.isArray(value.recent) ? value.recent.filter((id): id is string => typeof id === "string").slice(-RECENT_MAX) : [],
    };
  } catch {
    return NO_AD_HISTORY;
  }
}

// The reader's first day. Older markers win, so a reader who used the app before ads came (an update, not a new
// install) is not held back a day: the notify ask's first day, or, with nothing dated, yesterday when they have
// already read cards.
export function recordFirstAdDay(history: AdHistory, now: Date, earlier: { day?: string | null; readBefore?: boolean } = {}): AdHistory {
  const known = [history.firstDay, earlier.day].filter((day): day is string => !!day).sort();
  if (known[0]) return known[0] === history.firstDay ? history : { ...history, firstDay: known[0] };
  const firstDay = earlier.readBefore ? dayOf(new Date(now.getTime() - DAY_MS)) : dayOf(now);
  return { ...history, firstDay };
}

export function shownToday(history: AdHistory, now: Date) {
  return history.day === dayOf(now) ? history.shownToday : 0;
}

export function recordAdShown(history: AdHistory, adId: string, now: Date): AdHistory {
  const today = dayOf(now);
  return { ...history, day: today, shownToday: shownToday(history, now) + 1, recent: [...history.recent, adId].slice(-RECENT_MAX) };
}

// No ads on the day a reader first opens the app: their first visit stays about the news.
export function adsAllowedToday(history: AdHistory, now: Date) {
  return history.firstDay !== null && history.firstDay < dayOf(now);
}

// The ad to show next: the one shown least lately for its weight (a weight-2 ad comes up twice as often),
// ties going to the older ad.
export function pickAd(ads: AdPayload[], recent: string[]): AdPayload | null {
  let best: AdPayload | null = null;
  let bestScore = Infinity;
  for (const ad of ads) {
    const score = recent.filter((id) => id === ad.id).length / ad.weight;
    if (score < bestScore) {
      best = ad;
      bestScore = score;
    }
  }
  return best;
}

// New slots for the cards loaded so far. Slots already placed never move or go away, and a new one is only
// placed beyond the pages already mounted (RENDER_AHEAD past the current card), so nothing shifts under the
// reader. Positions are AD_FIRST_AFTER, then every AD_EVERY cards; each needs a card after it, and none sits
// next to the "all caught up" page. `budget` is how many more ads this visit and day still allow, not counting
// placed slots the reader has not reached yet.
export function nextAdSlots(input: {
  cardCount: number;
  currentCard: number;
  placed: AdSlot[];
  finishAfter: number | null;
  budget: number;
  ads: AdPayload[];
  recent: string[];
}): AdSlot[] {
  const { cardCount, currentCard, placed, finishAfter, ads } = input;
  const ahead = placed.filter((slot) => slot.after > currentCard).length;
  let left = input.budget - ahead;
  const added: AdSlot[] = [];
  const recent = [...input.recent, ...placed.map((slot) => slot.adId)];
  const last = placed.reduce((max, slot) => Math.max(max, slot.after), 0);
  for (let after = AD_FIRST_AFTER; after < cardCount && left > 0; after += AD_EVERY) {
    if (after <= last || after <= currentCard + RENDER_AHEAD || after === finishAfter) continue;
    const ad = pickAd(ads, recent);
    if (!ad) break;
    added.push({ after, adId: ad.id });
    recent.push(ad.id);
    left -= 1;
  }
  return added;
}

export function adBudget(input: { shownThisVisit: number; shownToday: number }) {
  return Math.max(0, Math.min(AD_MAX_PER_VISIT - input.shownThisVisit, AD_MAX_PER_DAY - input.shownToday));
}

// The pager's pages in order: cards, ad slots after their card, and the "all caught up" page after its card.
// `card` is the index into the loaded cards; for an ad or the finish page it is the card just before it.
export type FeedPage =
  | { kind: "card"; card: number; key: string }
  | { kind: "ad"; card: number; key: string; adId: string }
  | { kind: "finish"; card: number; key: string };

export function feedPages(cardIds: string[], finishAfter: number | null, slots: AdSlot[]): FeedPage[] {
  const byAfter = new Map(slots.map((slot) => [slot.after, slot]));
  const pages: FeedPage[] = [];
  cardIds.forEach((id, i) => {
    pages.push({ kind: "card", card: i, key: id });
    const after = i + 1;
    if (finishAfter === after) pages.push({ kind: "finish", card: i, key: "finish" });
    const slot = byAfter.get(after);
    if (slot && after < cardIds.length && after !== finishAfter) pages.push({ kind: "ad", card: i, key: `ad-${after}`, adId: slot.adId });
  });
  return pages;
}
