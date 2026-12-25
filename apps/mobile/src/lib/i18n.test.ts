import { afterEach, describe, expect, it } from "vitest";
import { COPY } from "../auth/copy";
import { hi } from "./hi";
import { hindiLineHeight, isDevanagari, languageAsk, languageOrder, parseLang, setCurrentLang, t } from "./i18n";
import { kicker } from "./kicker";
import { prefsSummary, DEFAULT_PREFS } from "./notifications";
import { relativeTime, storyDate, timelineStamp } from "./time";

afterEach(() => setCurrentLang("en"));

const holes = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((match) => match[0]).sort();

describe("Hindi words", () => {
  it("keep every value the English has, and are in Hindi", () => {
    for (const [english, hindi] of Object.entries(hi)) {
      expect(holes(hindi), english).toEqual(holes(english));
      if (english !== "+{n} more") expect(isDevanagari(hindi), english).toBe(true);
    }
  });

  it("fills values in and follows the language", () => {
    expect(t("{n} updates", { n: 4 })).toBe("4 updates");
    setCurrentLang("hi");
    expect(t("{n} updates", { n: 4 })).toBe("4 अपडेट");
    expect(COPY.notNow).toBe("अभी नहीं");
    expect(COPY.headline(3)).toContain("3");
    expect(COPY.savedOn("आज")).toBe("सेव: आज");
    expect(prefsSummary(DEFAULT_PREFS, "blocked")).toBe("बंद है");
  });

  it("covers dates and the line above the headline", () => {
    setCurrentLang("hi");
    const now = Date.parse("2026-10-29T12:00:00Z");
    expect(relativeTime("2026-10-29T11:18:00Z", now)).toBe("42 मिनट पहले");
    expect(relativeTime("2026-10-12T08:00:00Z", now)).toBe("12 अक्टूबर");
    expect(storyDate("2026-10-29T11:00:00Z", now)).toBe("29 अक्टूबर, 4:30 pm");
    expect(timelineStamp("2026-10-28T08:00:00Z", now).day).toBe("कल");
    expect(kicker({ category: "sports", firstSeenAt: "2026-10-29T11:00:00Z", story: { id: "s", eventCount: 3, label: "" } }, now)).toEqual({ live: true, text: "खेल" });
  });
});

describe("who is asked for a language", () => {
  const offered = ["en", "hi"] as const;
  const fresh = { chosen: null, hasReadBefore: false, offered, asked: false };
  it("asks a new reader on the screen, and an existing one with the sheet", () => {
    expect(languageAsk(fresh)).toBe("screen");
    expect(languageAsk({ ...fresh, hasReadBefore: true })).toBe("sheet");
  });
  it("asks nobody who answered, or while Hindi is off or the config is missing", () => {
    expect(languageAsk({ ...fresh, chosen: "en" })).toBeNull();
    expect(languageAsk({ ...fresh, asked: true })).toBeNull();
    expect(languageAsk({ ...fresh, offered: ["en"] })).toBeNull();
    expect(languageAsk({ ...fresh, offered: undefined })).toBeNull();
  });
  it("puts the phone's language first, and ignores unknown stored values", () => {
    expect(languageOrder("hi-IN")).toEqual(["hi", "en"]);
    expect(languageOrder("en-IN")).toEqual(["en", "hi"]);
    expect(parseLang("hi")).toBe("hi");
    expect(parseLang("fr")).toBeNull();
  });
});

describe("hindiLineHeight", () => {
  it("gives Devanagari taller lines, never shorter than the style asked for", () => {
    expect(hindiLineHeight(15, 22)).toBe(22);
    expect(hindiLineHeight(25, 29)).toBe(37);
    expect(hindiLineHeight(16)).toBe(24);
  });
});
