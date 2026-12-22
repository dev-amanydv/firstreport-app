import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, events, eventTranslations, llmCalls, nameTranslations, sql, stories, storySummaries, storyTranslations, summaryTranslations, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { MODE_LIMITS, translateLanguages, TRANSLATION_DAILY_USD } from "@fr/shared";
import type { Gemini } from "../src/gemini/client.js";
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
const run = () => translateNews(db, gemini, ["hi"]);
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
  await db.execute(sql`truncate name_translations, story_summaries, events, stories, llm_calls cascade`);
  gemini.askJson.mockReset();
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

    expect(await run()).toEqual({ cards: 1, summaries: 0, failed: 0, stopped: null });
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
