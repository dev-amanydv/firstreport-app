import { describe, expect, it } from "vitest";
import { AD_MAX_PER_DAY, AD_MAX_PER_VISIT, type AdPayload } from "@fr/shared";
import {
  adBudget,
  adsAllowedToday,
  feedPages,
  nextAdSlots,
  NO_AD_HISTORY,
  parseAdHistory,
  pickAd,
  recordAdShown,
  recordFirstAdDay,
  shownToday,
  type AdSlot,
} from "./ads";

const ad = (id: string, weight = 1): AdPayload => ({
  id,
  advertiser: "Taxila Business School",
  headline: "Admissions open",
  body: null,
  ctaLabel: "Apply now",
  ctaUrl: "https://www.taxila.in",
  phone: null,
  imageUrl: "https://cdn.test/a.jpg",
  imageWidth: 1080,
  imageHeight: 1080,
  altText: "poster",
  weight,
});
const A = ad("a");
const B = ad("b");

const slots = (input: Partial<Parameters<typeof nextAdSlots>[0]> = {}) =>
  nextAdSlots({ cardCount: 40, currentCard: 0, placed: [], finishAfter: null, budget: 3, ads: [A], recent: [], ...input });

describe("nextAdSlots", () => {
  it("places the first ad after card 6, then every 10, up to the budget", () => {
    expect(slots().map((s) => s.after)).toEqual([6, 16, 26]);
    expect(slots({ budget: 1 }).map((s) => s.after)).toEqual([6]);
    expect(slots({ budget: 0 })).toEqual([]);
  });

  it("needs a card after the slot and never sits next to the all-caught-up page", () => {
    expect(slots({ cardCount: 16 }).map((s) => s.after)).toEqual([6]);
    expect(slots({ finishAfter: 16, budget: 2 }).map((s) => s.after)).toEqual([6, 26]);
  });

  it("never places one at or before the pages already mounted", () => {
    expect(slots({ currentCard: 4 }).map((s) => s.after)).toEqual([16, 26, 36]);
    expect(slots({ currentCard: 3 }).map((s) => s.after)).toEqual([6, 16, 26]);
  });

  it("keeps placed slots and counts the ones not yet reached against the budget", () => {
    const placed: AdSlot[] = [{ after: 6, adId: "a" }];
    expect(slots({ placed, cardCount: 20 }).map((s) => s.after)).toEqual([16]);
    expect(slots({ placed, budget: 1 })).toEqual([]);
    // Once the reader is past slot 6 it no longer holds budget back.
    expect(slots({ placed, budget: 1, currentCard: 8 }).map((s) => s.after)).toEqual([16]);
  });

  it("rotates between ads", () => {
    expect(slots({ ads: [A, B] }).map((s) => s.adId)).toEqual(["a", "b", "a"]);
    expect(slots({ ads: [A, B], recent: ["a"] }).map((s) => s.adId)).toEqual(["b", "a", "b"]);
    expect(slots({ ads: [] })).toEqual([]);
  });
});

describe("pickAd", () => {
  it("shows a heavier ad more often", () => {
    const heavy = ad("h", 2);
    expect(pickAd([A, heavy], ["h"])?.id).toBe("a");
    expect(pickAd([A, heavy], ["h", "a"])?.id).toBe("h");
    expect(pickAd([], [])).toBeNull();
  });
});

describe("adBudget", () => {
  it("is the smaller of what the visit and the day allow", () => {
    expect(adBudget({ shownThisVisit: 0, shownToday: 0 })).toBe(AD_MAX_PER_VISIT);
    expect(adBudget({ shownThisVisit: AD_MAX_PER_VISIT, shownToday: 0 })).toBe(0);
    expect(adBudget({ shownThisVisit: 0, shownToday: AD_MAX_PER_DAY - 1 })).toBe(1);
    expect(adBudget({ shownThisVisit: 0, shownToday: AD_MAX_PER_DAY + 3 })).toBe(0);
  });
});

describe("ad history", () => {
  const day1 = new Date("2026-12-21T06:00:00Z");
  const day2 = new Date("2026-12-22T06:00:00Z");

  it("shows no ads on the first day", () => {
    const history = recordFirstAdDay(NO_AD_HISTORY, day1);
    expect(adsAllowedToday(NO_AD_HISTORY, day1)).toBe(false);
    expect(adsAllowedToday(history, day1)).toBe(false);
    expect(adsAllowedToday(history, day2)).toBe(true);
    expect(recordFirstAdDay(history, day2).firstDay).toBe(history.firstDay);
  });

  it("does not hold back a reader who used the app before the ads update", () => {
    const today = recordFirstAdDay(NO_AD_HISTORY, day2).firstDay;
    expect(adsAllowedToday(recordFirstAdDay(NO_AD_HISTORY, day2, { readBefore: true }), day2)).toBe(true);
    expect(recordFirstAdDay(NO_AD_HISTORY, day2, { day: "2026-12-01" }).firstDay).toBe("2026-12-01");
    // Written today by the first ads build, but the notify ask knew an earlier day.
    const stored = { ...NO_AD_HISTORY, firstDay: today };
    expect(recordFirstAdDay(stored, day2, { day: "2026-12-01" }).firstDay).toBe("2026-12-01");
    expect(recordFirstAdDay(stored, day2, { readBefore: true }).firstDay).toBe(today);
  });

  it("counts today's ads and starts again the next day", () => {
    let history = recordAdShown(NO_AD_HISTORY, "a", day1);
    history = recordAdShown(history, "b", day1);
    expect(shownToday(history, day1)).toBe(2);
    expect(shownToday(history, day2)).toBe(0);
    expect(recordAdShown(history, "a", day2).shownToday).toBe(1);
    expect(history.recent).toEqual(["a", "b"]);
  });

  it("survives junk in storage", () => {
    expect(parseAdHistory(null)).toEqual(NO_AD_HISTORY);
    expect(parseAdHistory("{not json")).toEqual(NO_AD_HISTORY);
    expect(parseAdHistory(JSON.stringify({ firstDay: "2026-12-01", shownToday: 2, day: "2026-12-21", recent: ["a", 3] }))).toEqual({
      firstDay: "2026-12-01",
      day: "2026-12-21",
      shownToday: 2,
      recent: ["a"],
    });
  });
});

describe("feedPages", () => {
  const ids = Array.from({ length: 20 }, (_, i) => `c${i}`);

  it("puts each ad after its card and the finish page after the day's last card", () => {
    const pages = feedPages(ids, 12, [{ after: 6, adId: "a" }, { after: 16, adId: "b" }]);
    expect(pages.map((p) => p.key).slice(5, 9)).toEqual(["c5", "ad-6", "c6", "c7"]);
    expect(pages.find((p) => p.kind === "finish")).toMatchObject({ card: 11 });
    expect(pages.find((p) => p.key === "ad-16")).toMatchObject({ kind: "ad", card: 15, adId: "b" });
    expect(pages).toHaveLength(23);
  });

  it("leaves out a slot with no card after it yet", () => {
    expect(feedPages(ids.slice(0, 6), null, [{ after: 6, adId: "a" }]).map((p) => p.kind)).not.toContain("ad");
  });
});
