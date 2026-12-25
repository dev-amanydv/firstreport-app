import { describe, expect, it } from "vitest";
import { COPY } from "../auth/copy";
import { dark, light } from "../theme/tokens";
import { parseAppearance } from "./appearance";
import { NO_CARDS_SEEN, parseSeen, recordSeen, shouldPrompt } from "./authPrompt";
import { contrast } from "./contrast";
import { addRecent, parseRecent, RECENT_SEARCHES_MAX, storyTitle } from "./explore";
import { DEVELOPING_HOURS, kicker } from "./kicker";
import { finishPosition, fitCard, IMAGE_FLOOR, IMAGE_MAX, IMAGE_MIN, imageHeight, isRendered, withLead } from "./layout";
import { shareText } from "./share";
import { initials, logoStack, logoStackLabel, logoUrl } from "./sources";
import { relativeTime, storyDate, timelineStamp } from "./time";

const now = Date.parse("2026-10-29T10:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("relativeTime", () => {
  it("reads like the artboard", () => {
    expect(relativeTime(ago(20_000), now)).toBe("just now");
    expect(relativeTime(ago(42 * 60_000), now)).toBe("42 min ago");
    expect(relativeTime(ago(3 * 3_600_000 + 5), now)).toBe("3 h ago");
    expect(relativeTime(ago(30 * 3_600_000), now)).toBe("yesterday");
    expect(relativeTime("2026-10-12T08:00:00Z", now)).toBe("12 Oct");
  });

  it("never goes negative for a clock that runs ahead", () => {
    expect(relativeTime(ago(-60_000), now)).toBe("just now");
  });
});

describe("storyDate", () => {
  it("is the IST date and time, with the year only for other years", () => {
    expect(storyDate("2026-10-29T11:00:00Z", now)).toBe("29 Oct, 4:30 pm");
    expect(storyDate("2026-10-28T18:45:00Z", now)).toBe("29 Oct, 12:15 am");
    expect(storyDate("2025-12-31T06:30:00Z", now)).toBe("31 Dec 2025, 12:00 pm");
  });
});

describe("imageHeight", () => {
  it("is the artboard's 236 on the artboard's 708 card", () => {
    expect(imageHeight(708)).toBe(IMAGE_MAX);
    expect(imageHeight(900)).toBe(IMAGE_MAX);
  });

  it("shrinks the photo on short screens, down to a floor", () => {
    expect(imageHeight(660)).toBe(208);
    expect(imageHeight(500)).toBe(IMAGE_MIN);
  });
});

describe("fitCard", () => {
  const base = { bodyLineHeight: 25, readMoreHeight: 24 };

  it("leaves a card with room alone", () => {
    expect(fitCard({ ...base, cardHeight: 708, fixedHeight: 259, bodyHeight: 200, step: 0 })).toEqual({ step: 0, photo: IMAGE_MAX, bodyLines: null });
  });

  it("takes from the photo first", () => {
    expect(fitCard({ ...base, cardHeight: 620, fixedHeight: 259, bodyHeight: 250, step: 0 })).toEqual({ step: 0, photo: 111, bodyLines: null });
  });

  it("then asks for smaller type: the reported card, 11 lines on a 620 card", () => {
    expect(fitCard({ ...base, cardHeight: 620, fixedHeight: 259, bodyHeight: 275, step: 0 })).toBeNull();
    const fit = fitCard({ ...base, cardHeight: 620, fixedHeight: 253, bodyHeight: 235, step: 1 });
    expect(fit).toEqual({ step: 1, photo: 132, bodyLines: null });
    expect(fit!.photo).toBeGreaterThanOrEqual(IMAGE_FLOOR);
  });

  it("keeps a thin photo at the smallest type rather than leave a gap", () => {
    expect(fitCard({ ...base, cardHeight: 510, fixedHeight: 247, bodyHeight: 198, step: 2, bodyLineHeight: 22 })).toEqual({ step: 2, photo: 65, bodyLines: null });
  });

  it("then drops the photo, and only then cuts the text", () => {
    expect(fitCard({ ...base, cardHeight: 460, fixedHeight: 247, bodyHeight: 198, step: 2, bodyLineHeight: 22 })).toEqual({ step: 2, photo: 0, bodyLines: null });
    expect(fitCard({ ...base, cardHeight: 460, fixedHeight: 247, bodyHeight: 242, step: 2, bodyLineHeight: 22 })).toEqual({ step: 2, photo: 0, bodyLines: 8 });
  });

  it("always shows at least one line", () => {
    expect(fitCard({ ...base, cardHeight: 300, fixedHeight: 320, bodyHeight: 600, step: 2, bodyLineHeight: 44 })?.bodyLines).toBe(1);
  });
});

describe("isRendered", () => {
  it("mounts two cards behind and two ahead", () => {
    const mounted = Array.from({ length: 10 }, (_, page) => page).filter((page) => isRendered(page, 4));
    expect(mounted).toEqual([2, 3, 4, 5, 6]);
    expect([0, 1, 2, 3].filter((page) => isRendered(page, 0))).toEqual([0, 1, 2]);
  });
});

describe("shareText", () => {
  it("includes headline, the pane text and the app link", () => {
    expect(shareText("H", "Body")).toBe("H\n\nBody\n\nRead on FirstReport: https://firstreport.in");
  });
});

describe("accent", () => {
  it("is readable as small text on cards and the page, and under text drawn on it, in both themes", () => {
    for (const palette of [light, dark]) {
      expect(contrast(palette.accent, palette.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.accent, palette.canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("perspective colours", () => {
  it("reach 3:1 against the card in both themes", () => {
    for (const palette of [light, dark]) {
      for (const colour of [palette.neutral, palette.left, palette.right]) {
        expect(contrast(colour, palette.card)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keep sign-in text readable: the error line and marks on the green fill", () => {
    for (const palette of [light, dark]) {
      expect(contrast(palette.left, palette.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.onNeutral, palette.neutral)).toBeGreaterThanOrEqual(4.5);
      // The filled Sign up button: card-coloured text on ink.
      expect(contrast(palette.card, palette.ink)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("source logos", () => {
  const src = (name: string) => ({ name, url: `https://www.${name.replace(/\s/g, "").toLowerCase()}.com/a/1` });

  it("builds monograms from outlet names", () => {
    expect(initials("Indian Express")).toBe("IE");
    expect(initials("The Hindu")).toBe("H");
    expect(initials("NDTV")).toBe("N");
    expect(initials("Hindustan Times Live Desk")).toBe("HT");
  });

  it("asks for the favicon by bare host, and gives up on a bad URL", () => {
    expect(logoUrl("https://www.thehindu.com/news/x")).toBe("https://www.google.com/s2/favicons?domain=thehindu.com&sz=64");
    expect(logoUrl("https://m.ndtv.com/x")).toContain("domain=ndtv.com");
    expect(logoUrl("not a url")).toBeNull();
  });

  it("shows three logos and folds the rest into +N", () => {
    const five = ["A", "B", "C", "D", "E"].map(src);
    expect(logoStack(five)).toEqual({ shown: five.slice(0, 3), extra: 2 });
    expect(logoStackLabel(five)).toBe("Reported by A, B, C and 2 more");
    expect(logoStack(five.slice(0, 3)).extra).toBe(0);
    expect(logoStackLabel([src("The Hindu")])).toBe("Reported by The Hindu");
    expect(logoStackLabel([src("A"), src("B")])).toBe("Reported by A and B");
  });
});

describe("shouldPrompt", () => {
  it("shows at 3, 5 and 7 cards, then every 7th", () => {
    const shown = Array.from({ length: 36 }, (_, i) => i).filter(shouldPrompt);
    expect(shown).toEqual([3, 5, 7, 14, 21, 28, 35]);
  });
});

describe("recordSeen", () => {
  it("counts each card once", () => {
    let seen = recordSeen(NO_CARDS_SEEN, "a")!;
    seen = recordSeen(seen, "b")!;
    expect(seen.count).toBe(2);
    expect(recordSeen(seen, "a")).toBeNull();
  });

  it("remembers only the most recent cards", () => {
    let seen = NO_CARDS_SEEN;
    for (let i = 0; i < 60; i++) seen = recordSeen(seen, `c${i}`)!;
    expect(seen.count).toBe(60);
    expect(seen.recent).toHaveLength(50);
    expect(seen.recent[0]).toBe("c10");
  });
});

describe("parseSeen", () => {
  it("reads stored state and resets anything malformed", () => {
    expect(parseSeen(JSON.stringify({ count: 4, recent: ["a", 3, "b"] }))).toEqual({ count: 4, recent: ["a", "b"] });
    expect(parseSeen(null)).toEqual(NO_CARDS_SEEN);
    expect(parseSeen("{oops")).toEqual(NO_CARDS_SEEN);
    expect(parseSeen(JSON.stringify({ count: -1, recent: [] }))).toEqual(NO_CARDS_SEEN);
  });
});

describe("parseAppearance", () => {
  it("keeps a valid choice and falls back to system", () => {
    expect(parseAppearance("dark")).toBe("dark");
    expect(parseAppearance("light")).toBe("light");
    expect(parseAppearance("system")).toBe("system");
    expect(parseAppearance(null)).toBe("system");
    expect(parseAppearance("purple")).toBe("system");
  });
});

describe("storyTitle", () => {
  it("spaces a PascalCase story label", () => {
    expect(storyTitle("KesarganjBridgeCollapse")).toBe("Kesarganj Bridge Collapse");
    expect(storyTitle("ISROChandrayaan3Launch")).toBe("ISRO Chandrayaan 3 Launch");
    expect(storyTitle("#IPL2026Final")).toBe("IPL2026 Final");
    expect(storyTitle("Budget")).toBe("Budget");
  });
});

describe("timelineStamp", () => {
  it("gives the IST time and a short day", () => {
    // now is 29 Oct, 3:30 pm IST.
    expect(timelineStamp(ago(2 * 3_600_000), now)).toEqual({ time: "1:30 pm", day: "Today" });
    expect(timelineStamp(ago(20 * 3_600_000), now)).toEqual({ time: "7:30 pm", day: "Yesterday" });
    expect(timelineStamp("2026-10-20T04:00:00Z", now)).toEqual({ time: "9:30 am", day: "20 Oct" });
    expect(timelineStamp("2025-12-31T18:00:00Z", now)).toEqual({ time: "11:30 pm", day: "31 Dec 2025" });
  });
});

describe("kicker", () => {
  const story = (eventCount: number, label?: string) => ({ id: "00000000-0000-4000-8000-000000000000", eventCount, label });
  it("marks a recent multi-Event Story as developing, named by its label", () => {
    expect(kicker({ category: "national", firstSeenAt: ago(3_600_000), story: story(3, "ConstitutionDay") }, now)).toEqual({ live: true, text: "Constitution Day" });
  });
  it("drops Developing once the card is old, and falls back to the category without a label", () => {
    const old = ago((DEVELOPING_HOURS + 1) * 3_600_000);
    expect(kicker({ category: "world", firstSeenAt: old, story: story(2) }, now)).toEqual({ live: false, text: "World" });
  });
  it("shows the category for a one-off story, and nothing for 'other'", () => {
    expect(kicker({ category: "sports", firstSeenAt: ago(0), story: story(1, "Final") }, now)).toEqual({ live: false, text: "Sports" });
    expect(kicker({ category: "other", firstSeenAt: ago(0), story: null }, now)).toBeNull();
  });
});

describe("recent searches", () => {
  it("puts the newest first, without repeats, up to the cap", () => {
    expect(addRecent(["Modi", "bridge"], " Bridge ")).toEqual(["Bridge", "Modi"]);
    expect(addRecent(["a"], "  ")).toEqual(["a"]);
    const many = Array.from({ length: 10 }, (_, i) => `q${i}`).reduce(addRecent, [] as string[]);
    expect(many).toHaveLength(RECENT_SEARCHES_MAX);
    expect(many[0]).toBe("q9");
  });

  it("reads only a stored list of strings", () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent("not json")).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent('["a", 2, "b"]')).toEqual(["a", "b"]);
  });
});

describe("withLead", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const story = (id: string, firstSeenAt = "2026-12-23T08:00:00Z") => ({ id, firstSeenAt });
  const ids = (result: { items: { id: string }[] }) => result.items.map((item) => item.id);

  it("leaves the feed alone without a story to lead with", () => {
    const items = [story("a"), story("b")];
    expect(withLead(items, 2, null, now)).toEqual({ items, windowTotal: 2 });
  });
  it("puts the story first and shows it once", () => {
    const result = withLead([story("a"), story("b"), story("c")], 3, story("c"), now);
    expect(ids(result)).toEqual(["c", "a", "b"]);
    expect(result.windowTotal).toBe(3);
  });
  it("does not move loaded cards when a later page brings the story", () => {
    const first = [story("a"), story("b")];
    expect(ids(withLead(first, 4, story("x"), now))).toEqual(["x", "a", "b"]);
    expect(ids(withLead([...first, story("x"), story("c")], 4, story("x"), now))).toEqual(["x", "a", "b", "c"]);
  });
  it("counts a story older than the past day, unless the past day is empty", () => {
    const old = story("old", "2026-12-21T08:00:00Z");
    expect(withLead([story("a")], 1, old, now).windowTotal).toBe(2);
    expect(withLead([story("a", "2026-12-21T09:00:00Z")], 0, old, now).windowTotal).toBe(0);
  });
  it("shows the story alone while the feed loads", () => {
    expect(ids(withLead([], 0, story("a"), now))).toEqual(["a"]);
  });
});

describe("finishPosition", () => {
  it("goes after the past day's last card once it has loaded", () => {
    expect(finishPosition(20, 12, true)).toBe(12);
    expect(finishPosition(20, 30, true)).toBeNull();
    expect(finishPosition(40, 30, true)).toBe(30);
    expect(finishPosition(8, 30, false)).toBe(8);
    expect(finishPosition(20, 0, true)).toBeNull();
    expect(finishPosition(0, 5, false)).toBeNull();
  });
});

describe("sign-in copy", () => {
  it("counts the reader's saved stories", () => {
    expect(COPY.headline(0)).toBe("Take your stories with you");
    expect(COPY.headline(1)).toBe("Keep your saved story");
    expect(COPY.headline(5)).toBe("Keep your 5 saved stories");
    expect(COPY.lead(1)).toContain("keep it safe and open it");
    expect(COPY.lead(2)).toContain("keep them safe and open them");
    expect(COPY.welcomeBody(1)).toBe("Your saved story is now on your account.");
    expect(COPY.welcomeBody(3)).toBe("Your 3 saved stories are now on your account.");
  });

  it("says when a story was saved", () => {
    expect(COPY.savedOn("Today")).toBe("Saved today");
    expect(COPY.savedOn("Yesterday")).toBe("Saved yesterday");
    expect(COPY.savedOn("20 Oct")).toBe("Saved 20 Oct");
  });
});
