import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, events, eventTranslations, googleTranslateCalls, llmCalls, nameTranslations, sql, stories, storySummaries, storyTranslations, summaryTranslations, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import {
  dayFraction,
  GOOGLE_TRANSLATE_DAILY_CHARS,
  GOOGLE_TRANSLATE_FREE_MONTHLY_CHARS,
  MODE_LIMITS,
  translateLanguages,
  TRANSLATION_CHECK_RESERVE_USD,
  TRANSLATION_DAILY_USD,
} from "@fr/shared";
import type { Gemini } from "../src/gemini/client.js";
import { googleTranslate } from "../src/googleTranslate.js";
import { translateNews } from "../src/pipeline/translate.js";
import { normalize } from "../src/vector.js";

const centroid = normalize(Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)));
const gemini = { embed: vi.fn(), askJson: vi.fn() } satisfies Gemini;

const HINDI = { headline: "पुणे में पुल गिरा", text: "पुणे में पुल गिरने से 4 लोगों की मौत।", names: [{ english: "Pune", translated: "पुणे" }] };
const FINE = { problems: [] };

let database: Database;
let db: Database["db"];

async function addCard(values: Partial<typeof events.$inferInsert> = {}) {
  const at = new Date(Date.now() - 3600_000);
  const [row] = await db
    .insert(events)
    .values({
      centroid,
      status: "published",
      headline: "Bridge collapses in Pune",
      neutral: "A bridge collapse in Pune kills 4 people.",
      entities: ["Pune"],
      firstSeenAt: at,
      lastArticleAt: at,
      ...values,
    })
    .returning({ id: events.id });
  return row!.id;
}

const rows = () => db.select().from(eventTranslations);
// The end of the India day, when all of the day's money has been let out.
const LATE = new Date("2026-12-25T18:29:59Z");
const NOON = new Date("2026-12-25T06:30:00Z");
const run = (now = LATE) => translateNews(db, gemini, ["hi"], null, now);
const google = vi.fn(async (_lang: string, _texts: string[]) => [HINDI.headline, HINDI.text]);
const runWithGoogle = (now = LATE) => translateNews(db, gemini, ["hi"], google, now);
const spend = (costUsd: number) => db.insert(llmCalls).values({ purpose: "translate", model: "m", costUsd, latencyMs: 1, ok: true });
// Answers by purpose, so a test need not spell out the order of calls.
function answer(translate: unknown, check: unknown = FINE) {
  gemini.askJson.mockImplementation(async (purpose: string) => (purpose === "translate" ? translate : check));
}

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
});

beforeEach(async () => {
  vi.stubEnv("APP_MODE", "production");
  await db.execute(sql`truncate name_translations, story_summaries, events, stories, llm_calls, google_translate_calls cascade`);
  gemini.askJson.mockReset();
  google.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await database.close();
});

describe("translateNews", () => {
  it("is off unless a language is switched on", async () => {
    vi.stubEnv("TRANSLATE_LANGUAGES", "");
    expect(translateLanguages()).toEqual([]);
    vi.stubEnv("TRANSLATE_LANGUAGES", "hi, xx, en");
    expect(translateLanguages()).toEqual(["hi"]);
  });

  it("stores a checked translation once and remembers its names", async () => {
    await addCard();
    answer(HINDI);

    expect(await run()).toEqual({ cards: 1, google: 0, summaries: 0, failed: 0, stopped: null });
    expect(await rows()).toMatchObject([{ lang: "hi", status: "ok", headline: HINDI.headline, neutral: HINDI.text }]);
    expect(await db.select().from(nameTranslations)).toMatchObject([{ nameKey: "pune", name: "पुणे", edited: false }]);

    expect(await run()).toMatchObject({ cards: 0 });
    expect(gemini.askJson).toHaveBeenCalledTimes(2);
  });

  it("gives the next card the listed spelling", async () => {
    await db.insert(nameTranslations).values({ lang: "hi", nameKey: "pune", name: "पुणे" });
    await addCard();
    answer(HINDI);
    await run();
    expect(gemini.askJson.mock.calls[0]![1]).toContain("- Pune = पुणे");
    expect(gemini.askJson.mock.calls[0]![2]).not.toHaveProperty("properties.names");
  });

  it("retries once with the meaning problems Gemini found", async () => {
    await addCard();
    gemini.askJson
      .mockResolvedValueOnce(HINDI)
      .mockResolvedValueOnce({ problems: ["Says injured, should say killed."] })
      .mockResolvedValueOnce(HINDI)
      .mockResolvedValueOnce(FINE);

    expect(await run()).toMatchObject({ cards: 1, failed: 0 });
    expect(gemini.askJson.mock.calls[2]![1]).toContain("Says injured, should say killed.");
  });

  it("stores a failure without its names and leaves it alone until the English changes", async () => {
    const id = await addCard();
    answer({ ...HINDI, text: HINDI.text.replace("4", "5") });

    expect(await run()).toMatchObject({ cards: 0, failed: 1 });
    expect(await rows()).toMatchObject([{ status: "failed", errors: [expect.stringContaining("4"), expect.stringContaining("5")] }]);
    expect(await db.select().from(nameTranslations)).toEqual([]);
    // The code checks failed both times, so the paid meaning check never ran.
    expect(gemini.askJson).toHaveBeenCalledTimes(2);

    await run();
    expect(gemini.askJson).toHaveBeenCalledTimes(2);

    await db.update(events).set({ neutral: "A bridge collapse in Pune kills 5 people." }).where(eq(events.id, id));
    expect(await run()).toMatchObject({ cards: 1 });
    expect(await rows()).toMatchObject([{ status: "ok", errors: [] }]);
  });

  it("stores nothing on a Gemini error and tries again next tick", async () => {
    await addCard();
    gemini.askJson.mockRejectedValueOnce(new Error("quota used up"));
    expect(await run()).toMatchObject({ cards: 0, failed: 0, stopped: "error" });
    expect(await rows()).toEqual([]);
    answer(HINDI);
    expect(await run()).toMatchObject({ cards: 1 });
  });

  it("stops at the daily spend and at testing mode's daily count", async () => {
    await addCard();
    await db.insert(llmCalls).values({ purpose: "translate", model: "m", costUsd: TRANSLATION_DAILY_USD, latencyMs: 1, ok: true });
    expect(await run()).toMatchObject({ cards: 0, stopped: "spend" });
    expect(gemini.askJson).not.toHaveBeenCalled();

    await db.execute(sql`truncate llm_calls`);
    vi.stubEnv("APP_MODE", "testing");
    const cap = MODE_LIMITS.testing.translationsPerDay!;
    for (let i = 0; i < cap; i++) await addCard();
    answer(HINDI);
    expect(await run()).toMatchObject({ cards: cap });
    expect(await run()).toMatchObject({ cards: 0, stopped: null });
  });

  it("takes news for everyone before one state's local news", async () => {
    const national = await addCard({ firstSeenAt: new Date(Date.now() - 2 * 3600_000) });
    const local = await addCard({ localOnly: true });
    // Money for one card: the first one's check uses up the day.
    gemini.askJson.mockImplementation(async (purpose: string) => {
      if (purpose === "translate") return HINDI;
      await spend(TRANSLATION_DAILY_USD);
      return FINE;
    });
    expect(await run()).toMatchObject({ cards: 1, stopped: "spend" });
    expect((await rows()).map((row) => row.eventId)).toEqual([national]);
    // The next day's money reaches the local one.
    await db.delete(llmCalls);
    await run();
    expect((await rows()).map((row) => row.eventId).sort()).toEqual([national, local].sort());
  });

  it("skips old and unpublished cards", async () => {
    await addCard({ firstSeenAt: new Date(Date.now() - 48 * 3600_000) });
    await addCard({ status: "hidden" });
    expect(await run()).toMatchObject({ cards: 0 });
  });

  it("translates the Story's name and its story so far, after the card", async () => {
    const now = new Date();
    const [story] = await db.insert(stories).values({ label: "PuneBridgeCollapse", eventCount: 2, firstEventAt: now, lastEventAt: now }).returning();
    const id = await addCard({ storyId: story!.id });
    await db.insert(storySummaries).values({ storyId: story!.id, asOfEventId: id, summary: "A bridge in Pune collapses, killing 4 people." });
    answer({ ...HINDI, story_label: "पुणे पुल हादसा" });

    expect(await run()).toMatchObject({ cards: 1, summaries: 1 });
    expect(await db.select().from(storyTranslations)).toMatchObject([{ sourceLabel: "PuneBridgeCollapse", label: "पुणे पुल हादसा" }]);
    expect(await db.select().from(summaryTranslations)).toMatchObject([{ status: "ok", summary: HINDI.text }]);
  });
});

describe("the day's money", () => {
  it("is let out evenly over the India day", async () => {
    expect(dayFraction(new Date("2026-12-24T18:30:00Z"))).toBe(0);
    expect(dayFraction(NOON)).toBe(0.5);
    await addCard();
    answer(HINDI);
    await spend(TRANSLATION_DAILY_USD * 0.5);
    expect(await run(NOON)).toMatchObject({ cards: 0, stopped: "spend" });
    expect(await run(LATE)).toMatchObject({ cards: 1 });
  });
});

describe("Google Translate", () => {
  const geminiShare = TRANSLATION_DAILY_USD - TRANSLATION_CHECK_RESERVE_USD;
  const CHARS = "Bridge collapses in Pune".length + "A bridge collapse in Pune kills 4 people.".length;
  const calls = () => db.select().from(googleTranslateCalls);

  it("can never reach the paid characters in any month", () => {
    expect(GOOGLE_TRANSLATE_DAILY_CHARS * 32).toBeLessThan(GOOGLE_TRANSLATE_FREE_MONTHLY_CHARS);
  });

  it("is off without a key", () => {
    expect(googleTranslate("")).toBeNull();
    expect(googleTranslate("REPLACE_ME")).toBeNull();
  });

  it("is not used while Gemini has money left", async () => {
    await addCard();
    answer(HINDI);
    expect(await runWithGoogle()).toMatchObject({ cards: 1, google: 0 });
    expect(google).not.toHaveBeenCalled();
  });

  it("takes over when Gemini's share is used, with Gemini checking the meaning", async () => {
    await addCard();
    await spend(geminiShare);
    answer(null);
    expect(await runWithGoogle()).toMatchObject({ cards: 0, google: 1, failed: 0 });
    expect(gemini.askJson.mock.calls.map(([purpose]) => purpose)).toEqual(["translate_check"]);
    expect(await rows()).toMatchObject([{ status: "ok", headline: HINDI.headline }]);
    expect(await calls()).toMatchObject([{ chars: CHARS, ok: true }]);
  });

  it("does not serve a translation that fails a check", async () => {
    await addCard();
    await spend(geminiShare);
    google.mockResolvedValueOnce([HINDI.headline, HINDI.text.replace("4", "5")]);
    expect(await runWithGoogle()).toMatchObject({ google: 0, failed: 1 });
    expect(await rows()).toMatchObject([{ status: "failed" }]);
  });

  it("stops for good at the day's characters", async () => {
    await addCard();
    await spend(geminiShare);
    await db.insert(googleTranslateCalls).values({ chars: GOOGLE_TRANSLATE_DAILY_CHARS - CHARS + 1, ok: false });
    expect(await runWithGoogle()).toMatchObject({ google: 0, stopped: "spend" });
    expect(google).not.toHaveBeenCalled();
    expect(await rows()).toEqual([]);
  });

  it("counts characters even when Google fails, and leaves the card for later", async () => {
    await addCard();
    await spend(geminiShare);
    google.mockRejectedValueOnce(new Error("Google Translate answered 500"));
    expect(await runWithGoogle()).toMatchObject({ google: 0, stopped: "error" });
    expect(await calls()).toMatchObject([{ chars: CHARS, ok: false, error: "Google Translate answered 500" }]);
    expect(await rows()).toEqual([]);
  });

  it("stops with the whole translation budget, since its check costs money", async () => {
    await addCard();
    await spend(TRANSLATION_DAILY_USD);
    expect(await runWithGoogle()).toMatchObject({ google: 0, stopped: "spend" });
    expect(google).not.toHaveBeenCalled();
  });
});
