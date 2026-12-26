import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, events, eventTranslations, nameTranslations, sql, stories, storySummaries, storyTranslations, summaryTranslations, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { AGENT_BATCH, AGENT_WINDOW_HOURS, type AgentBatch, type AgentResult } from "@fr/shared";
import { runAgentJob } from "../src/agentTranslate.js";
import { TRANSLATE_PROMPT_VERSION } from "../src/prompts/translate.js";
import { normalize } from "../src/vector.js";

const centroid = normalize(Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)));
const NAMES = [{ english: "Pune", translated: "पुणे" }];
const HINDI = { headline: "पुणे में पुल गिरा", text: "पुणे में पुल गिरने से 4 लोगों की मौत।", names: NAMES };

let database: Database;
let db: Database["db"];

async function addCard(values: Partial<typeof events.$inferInsert> = {}) {
  const at = values.firstSeenAt ?? new Date(Date.now() - 3600_000);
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

const next = async (skip: string[] = []) => (await runAgentJob(db, { action: "next", skip }, ["hi"])) as AgentBatch;
const submit = async (...items: object[]) => ((await runAgentJob(db, { action: "submit", items }, ["hi"])) as { results: AgentResult[] }).results;
const rows = () => db.select().from(eventTranslations);

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
});
beforeEach(async () => {
  await db.execute(sql`truncate name_translations, story_summaries, events, stories cascade`);
});
afterAll(async () => {
  await database.close();
});

describe("the hourly translation task", () => {
  it("hands out the day's untranslated cards, national first, in batches", async () => {
    const local = await addCard({ localOnly: true });
    const old = await addCard({ firstSeenAt: new Date(Date.now() - (AGENT_WINDOW_HOURS - 1) * 3600_000) });
    await addCard({ firstSeenAt: new Date(Date.now() - (AGENT_WINDOW_HOURS + 1) * 3600_000) });
    await addCard({ status: "hidden" });
    const batch = await next();
    expect(batch.stories.map((story) => story.id)).toEqual([old, local]);
    expect(batch.remaining).toBe(2);
    expect(batch.stories[0]!.instructions).toContain("A bridge collapse in Pune kills 4 people.");
    expect((await next([old])).stories.map((story) => story.id)).toEqual([local]);

    for (let i = 0; i < AGENT_BATCH; i++) await addCard();
    expect(await next()).toMatchObject({ remaining: AGENT_BATCH + 2 });
    expect((await next()).stories).toHaveLength(AGENT_BATCH);
  });

  it("offers nothing while Hindi is off", async () => {
    await addCard();
    expect(await runAgentJob(db, { action: "next" }, [])).toEqual({ stories: [], remaining: 0, maxPerRun: 0 });
  });

  it("saves a good answer with its names, once", async () => {
    await addCard();
    const { id, hash } = (await next()).stories[0]!;
    expect(await submit({ id, hash, ...HINDI })).toEqual([{ id, status: "saved", problems: [] }]);
    expect(await rows()).toMatchObject([{ eventId: id, status: "ok", headline: HINDI.headline, neutral: HINDI.text, sourceHash: hash }]);
    expect(await db.select().from(nameTranslations)).toMatchObject([{ nameKey: "pune", name: "पुणे" }]);
    expect((await next()).stories).toEqual([]);
    expect(await submit({ id, hash, ...HINDI, headline: "पुणे" })).toEqual([{ id, status: "outdated", problems: [] }]);
    expect((await rows())[0]!.headline).toBe(HINDI.headline);
  });

  it("rejects a wrong number or English text, storing nothing", async () => {
    await addCard();
    const { id, hash } = (await next()).stories[0]!;
    const [wrong] = await submit({ id, hash, ...HINDI, text: "पुणे में पुल गिरने से 5 लोगों की मौत।" });
    expect(wrong!.status).toBe("rejected");
    expect(wrong!.problems.join()).toContain("5");
    expect((await submit({ id, hash, ...HINDI, text: "A bridge in Pune kills 4." }))[0]!.status).toBe("rejected");
    expect(await rows()).toEqual([]);
    expect((await next()).stories).toHaveLength(1);
  });

  it("refuses an answer to a card rewritten since", async () => {
    const id = await addCard();
    const { hash } = (await next()).stories[0]!;
    await db.update(events).set({ neutral: "A bridge collapse in Pune kills 6 people." }).where(eq(events.id, id));
    expect(await submit({ id, hash, ...HINDI })).toEqual([{ id, status: "outdated", problems: [] }]);
    expect(await rows()).toEqual([]);
  });

  it("takes on a card whose Gemini translation failed", async () => {
    const id = await addCard();
    const { hash } = (await next()).stories[0]!;
    await db.insert(eventTranslations).values({ eventId: id, lang: "hi", status: "failed", sourceHash: hash, errors: ["x"], promptVersion: TRANSLATE_PROMPT_VERSION });
    expect((await next()).stories.map((story) => story.id)).toEqual([id]);
    await submit({ id, hash, ...HINDI });
    expect(await rows()).toMatchObject([{ status: "ok", errors: [] }]);
  });

  it("saves the Story's name and story so far with the card, or none of them", async () => {
    const now = new Date();
    const [story] = await db.insert(stories).values({ label: "PuneBridge", eventCount: 2, firstEventAt: now, lastEventAt: now }).returning();
    const id = await addCard({ storyId: story!.id });
    await db.insert(storySummaries).values({ storyId: story!.id, asOfEventId: id, summary: "A bridge in Pune falls. 4 people die." });
    // Another Story's names are not asked for, even when this summary happens to hold the word.
    const [other] = await db.insert(stories).values({ label: "Other", eventCount: 2, firstEventAt: now, lastEventAt: now }).returning();
    await addCard({ storyId: other!.id, entities: ["bridge"], firstSeenAt: new Date(Date.now() - 48 * 3600_000) });
    const { hash, summary } = (await next()).stories[0]!;
    expect(summary!.instructions).toContain("A bridge in Pune falls.");
    expect(summary!.instructions).toContain("\n- Pune");
    expect(summary!.instructions).not.toContain("\n- bridge");

    const item = { id, hash, ...HINDI, story_label: "पुणे पुल हादसा" };
    const [bad] = await submit({ ...item, summary: { text: "पुणे में पुल गिरा। 9 लोगों की मौत।", names: NAMES } });
    expect(bad!.status).toBe("rejected");
    expect(bad!.problems.every((problem) => problem.startsWith("summary: "))).toBe(true);
    expect(await rows()).toEqual([]);

    expect((await submit({ ...item, summary: { text: "पुणे में पुल गिरा। 4 लोगों की मौत।", names: NAMES } }))[0]!.status).toBe("saved");
    expect(await db.select().from(summaryTranslations)).toMatchObject([{ status: "ok" }]);
    expect(await db.select().from(storyTranslations)).toMatchObject([{ label: "पुणे पुल हादसा" }]);
  });
});
