import { describe, expect, it } from "vitest";
import { LISTEN_AHEAD, LISTEN_PARALLEL_DOWNLOADS, LISTEN_QUEUE_MAX, type CardPayload } from "@fr/shared";
import { headlineSize, listenQueue, parseListenMode, toAppend, toPrepare, type Clip, type Clips } from "./listen";

const NOW = Date.parse("2026-12-22T09:00:00Z");
const card = (id: string, hoursOld = 1) => ({ id, firstSeenAt: new Date(NOW - hoursOld * 3_600_000).toISOString() }) as CardPayload;
const ready = (uri: string): Clip => ({ state: "ready", uri });

describe("listenQueue", () => {
  it("keeps the feed's order, the past day only, and leaves out what was heard", () => {
    const items = [card("a"), card("b", 25), card("c", 23), card("d")];
    expect(listenQueue(items, NOW, "en", new Set(["d"])).map((c) => c.id)).toEqual(["a", "c"]);
  });

  it("reads one language only", () => {
    const hindi = { ...card("h"), lang: "hi" as const };
    const items = [card("a"), hindi, { ...card("e"), lang: "en" as const }];
    expect(listenQueue(items, NOW, "hi").map((c) => c.id)).toEqual(["h"]);
    expect(listenQueue(items, NOW, "en").map((c) => c.id)).toEqual(["a", "e"]);
  });

  it("is capped", () => {
    expect(listenQueue(Array.from({ length: 80 }, (_, i) => card(String(i))), NOW, "en")).toHaveLength(LISTEN_QUEUE_MAX);
  });
});

describe("toPrepare", () => {
  it("fetches the nearest stories first, a few at a time", () => {
    expect(toPrepare([], 50, 0, "headlines", NOW)).toEqual([0, 1]);
    expect(toPrepare([{ state: "loading" }], 50, 0, "headlines", NOW)).toEqual([1]);
    expect(toPrepare([{ state: "loading" }, { state: "loading" }], 50, 0, "headlines", NOW)).toEqual([]);
  });

  it("stops once enough are on the phone, and fewer whole cards are kept", () => {
    const clips: Clips = Array.from({ length: LISTEN_AHEAD.full + 1 }, (_, i) => ready(String(i)));
    expect(toPrepare(clips, 50, 0, "full", NOW)).toEqual([]);
    expect(toPrepare(clips, 50, 0, "headlines", NOW)).toHaveLength(LISTEN_PARALLEL_DOWNLOADS);
    expect(toPrepare(clips, 50, 1, "full", NOW)).toEqual([LISTEN_AHEAD.full + 1]);
  });

  it("retries a failed clip only when its time has come, and never a skipped one", () => {
    expect(toPrepare([{ state: "retry", at: NOW + 1 }], 1, 0, "headlines", NOW)).toEqual([]);
    expect(toPrepare([{ state: "retry", at: NOW }], 1, 0, "headlines", NOW)).toEqual([0]);
    expect(toPrepare([{ state: "skipped" }], 2, 0, "headlines", NOW)).toEqual([1]);
  });
});

describe("toAppend", () => {
  it("adds in order, over skipped stories, up to the first one still missing", () => {
    const clips: Clips = [ready("0"), { state: "skipped" }, ready("2"), { state: "loading" }, ready("4")];
    expect(toAppend(clips, 5, 0)).toEqual({ ready: [{ index: 0, uri: "0" }, { index: 2, uri: "2" }], next: 3 });
    expect(toAppend(clips, 5, 3)).toEqual({ ready: [], next: 3 });
  });

  it("reaches the end when the last stories were skipped", () => {
    expect(toAppend([ready("0"), { state: "skipped" }], 2, 1)).toEqual({ ready: [], next: 2 });
  });
});

it("remembers only a known mode, and sets long headlines smaller", () => {
  expect(parseListenMode("full")).toBe("full");
  expect(parseListenMode("x")).toBe("headlines");
  expect(headlineSize("Short", 844)).toBe(40);
  expect(headlineSize("x".repeat(90), 844)).toBe(32);
  expect(headlineSize("Short", 640)).toBe(32);
});
