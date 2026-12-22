import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cardTextHash, eq, events, eventTranslations, nameTranslations, sql, storySummaries, storyTranslations, summaryTranslations, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { appConfigSchema, exploreSchema, feedSchema } from "@fr/shared";
import { buildServer } from "../src/server.js";
import { addEvent, addSource, addStory } from "./seed.js";

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
const admin = { user: "a", password: "b" };
const authorization = `Basic ${Buffer.from("a:b").toString("base64")}`;

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue: { send: async () => null } as never, admin });
});
beforeEach(async () => {
  vi.stubEnv("TRANSLATE_LANGUAGES", "hi");
  await db.execute(sql`truncate name_translations, story_summaries, articles, events, stories, sources, admin_actions cascade`);
});
afterEach(() => {
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await app.close();
  await database.close();
});

const get = async (url: string) => (await app.inject({ method: "GET", url })).json();

async function translate(eventId: string, status: "ok" | "failed" = "ok") {
  const [row] = await db.select({ hash: cardTextHash }).from(events).where(eq(events.id, eventId));
  await db.insert(eventTranslations).values({ eventId, lang: "hi", status, headline: "हिंदी शीर्षक", neutral: "हिंदी खबर।", sourceHash: row!.hash, promptVersion: 1 });
}

describe("?lang=hi", () => {
  it("serves the translation, and exactly the old answer without lang", async () => {
    const event = await addEvent(db, { headline: "English" });
    const before = await get("/v1/feed");
    await translate(event.id);

    const hindi = feedSchema.parse(await get("/v1/feed?lang=hi")).items[0]!;
    expect(hindi).toMatchObject({ lang: "hi", headline: "हिंदी शीर्षक", neutral: "हिंदी खबर।" });
    expect(await get("/v1/feed")).toEqual(before);
    expect(before.items[0]).not.toHaveProperty("lang");
    expect(await get("/v1/feed?lang=en")).toMatchObject({ items: [{ lang: "en", headline: "English" }] });
    expect((await app.inject({ method: "GET", url: "/v1/feed?lang=xx" })).statusCode).toBe(400);
  });

  it("answers in English when the translation is missing, failed or out of date", async () => {
    const missing = await addEvent(db, { headline: "Missing" });
    const failed = await addEvent(db, { headline: "Failed" });
    const stale = await addEvent(db, { headline: "Stale" });
    await translate(failed.id, "failed");
    await translate(stale.id);
    await db.update(events).set({ neutral: "Rewritten." }).where(eq(events.id, stale.id));
    for (const { id } of [missing, failed, stale]) {
      expect(await get(`/v1/events/${id}?lang=hi`)).toMatchObject({ lang: "en", headline: expect.stringMatching(/^[A-Z]/) });
    }
  });

  it("keeps lang through a merged Event's redirect", async () => {
    const survivor = await addEvent(db);
    const merged = await addEvent(db, { status: "merged", mergedIntoId: survivor.id });
    const response = await app.inject({ method: "GET", url: `/v1/events/${merged.id}?lang=hi` });
    expect(response.headers.location).toBe(`/v1/events/${survivor.id}?lang=hi`);
  });

  it("covers timeline, story so far, story name, Explore and search", async () => {
    const story = await addStory(db, "PuneBridge");
    const sources = [await addSource(db), await addSource(db)].map((s) => s.id);
    const event = await addEvent(db, { headline: "Bridge falls", storyId: story.id, entities: ["Pune"] }, sources);
    const plain = await addEvent(db, { headline: "Untranslated", entities: ["pune"] });
    await translate(event.id);
    await db.execute(sql`update stories set event_count = 3`);
    await db.insert(storyTranslations).values({ storyId: story.id, lang: "hi", sourceLabel: "PuneBridge", label: "पुणे पुल" });
    await db.insert(nameTranslations).values({ lang: "hi", nameKey: "pune", name: "पुणे" });
    const [summary] = await db.insert(storySummaries).values({ storyId: story.id, asOfEventId: event.id, summary: "So far." }).returning();
    await db.insert(summaryTranslations).values({ summaryId: summary!.id, lang: "hi", status: "ok", summary: "अब तक।", promptVersion: 1 });

    expect(await get(`/v1/events/${event.id}?lang=hi`)).toMatchObject({ story: { label: "पुणे पुल" } });
    expect(await get(`/v1/stories/${story.id}/timeline?lang=hi`)).toMatchObject({ items: [{ headline: "हिंदी शीर्षक" }] });
    expect(await get(`/v1/stories/${story.id}/summary?asOf=${event.id}&lang=hi`)).toMatchObject({ summary: "अब तक।", lang: "hi" });
    const explore = exploreSchema.parse(await get("/v1/explore?lang=hi"));
    expect(explore.developing[0]).toMatchObject({ label: "पुणे पुल", latestEvent: { headline: "हिंदी शीर्षक" } });
    expect(explore.mostCovered[0]).toMatchObject({ headline: "हिंदी शीर्षक", sourceCount: 2 });
    expect(explore.topics[0]).toMatchObject({ name: expect.stringMatching(/pune/i), label: "पुणे", count: 2 });
    expect((await get("/v1/explore")).topics[0]).not.toHaveProperty("label");
    expect(await get("/v1/search?q=bridge&lang=hi")).toMatchObject({ items: [{ headline: "हिंदी शीर्षक" }] });
    expect(await get(`/v1/events/${plain.id}?lang=hi`)).toMatchObject({ lang: "en" });
  });

  it("lists the languages only while one is switched on", async () => {
    expect(appConfigSchema.parse(await get("/v1/config")).languages).toEqual(["en", "hi"]);
    vi.stubEnv("TRANSLATE_LANGUAGES", "");
    expect(await get("/v1/config")).not.toHaveProperty("languages");
  });
});

describe("admin", () => {
  it("corrects a name and drops the recent translations that use it", async () => {
    const event = await addEvent(db, { entities: ["Piyush Zaware"] });
    const other = await addEvent(db, { entities: ["Pune"] });
    await translate(event.id);
    await translate(other.id);
    const page = await app.inject({ method: "GET", url: `/admin/events/${event.id}`, headers: { authorization } });
    expect(page.body).toContain("हिंदी शीर्षक");

    const response = await app.inject({
      method: "POST",
      url: "/admin/names",
      headers: { authorization, "content-type": "application/x-www-form-urlencoded", host: "localhost", origin: "http://localhost" },
      payload: new URLSearchParams({ lang: "hi", english: "Piyush Zaware", name: "पीयूष झावरे" }).toString(),
    });
    expect(response.statusCode).toBe(303);
    expect((await db.select().from(eventTranslations)).map((row) => row.eventId)).toEqual([other.id]);
    const names = await app.inject({ method: "GET", url: "/admin/names", headers: { authorization } });
    expect(names.body).toContain("पीयूष झावरे");
  });
});
