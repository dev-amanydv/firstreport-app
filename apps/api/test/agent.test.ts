import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cardTextHash, eq, events, eventTranslations, sql, ttsCalls, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { AGENT_AUDIO_DAILY_CHARS, AGENT_AUDIO_PER_CALL, AGENT_QUEUE, MODE_LIMITS } from "@fr/shared";
import { buildServer } from "../src/server.js";
import type { TtsClients } from "../src/tts/clients.js";
import { addEvent, addSource } from "./seed.js";

// The whole of the day's characters let out, whatever the time the tests run.
vi.mock("@fr/shared", async (original) => ({ ...(await original<typeof import("@fr/shared")>()), dayFraction: () => 1 }));

const KEY = "k".repeat(40);
let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
let offApp: ReturnType<typeof buildServer>;
const queue = {
  send: vi.fn(async (): Promise<string | null> => "job-1"),
  getJobById: vi.fn(async (): Promise<{ state: string; output?: unknown } | null> => ({ state: "completed", output: { stories: [] } })),
};
const synthesize = vi.fn<TtsClients["synthesize"]>();
const upload = vi.fn<TtsClients["upload"]>();

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue, admin: null, tts: { synthesize, upload }, agentKey: KEY });
  offApp = buildServer({ db, queue, admin: null });
});
beforeEach(async () => {
  vi.stubEnv("APP_MODE", "production");
  vi.stubEnv("TRANSLATE_LANGUAGES", "hi");
  await db.execute(sql`truncate tts_calls, story_summaries, articles, events, stories, sources cascade`);
  queue.send.mockClear();
  synthesize.mockReset().mockResolvedValue(Buffer.from("mp3"));
  upload.mockReset().mockImplementation(async (key) => `https://audio.test/${key}`);
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await app.close();
  await offApp.close();
  await database.close();
});

const post = (path: string, body: unknown = {}, key: string | null = KEY, server = app) =>
  server.inject({
    method: "POST",
    url: `/agent/${path}`,
    headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
    payload: JSON.stringify(body),
  });

const id = "11111111-1111-4111-8111-111111111111";
const item = { id, hash: "abc", headline: "शीर्षक", text: "खबर" };

describe("/agent/translations", () => {
  it("does not exist without a key on the server, and refuses a wrong one", async () => {
    for (const path of ["translations/next", "translations", "audio"]) {
      expect((await post(path, {}, KEY, offApp)).statusCode).toBe(404);
      expect((await post(path, {}, null)).statusCode).toBe(401);
      expect((await post(path, {}, "wrong")).statusCode).toBe(401);
    }
    expect(queue.send).not.toHaveBeenCalled();
  });

  it("passes requests to the worker and answers with its result, uncached", async () => {
    const response = await post("translations/next", { skip: [id] });
    expect(response.json()).toEqual({ stories: [] });
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(queue.send).toHaveBeenLastCalledWith(AGENT_QUEUE, { action: "next", skip: [id] });
    await post("translations", { items: [item] });
    expect(queue.send).toHaveBeenLastCalledWith(AGENT_QUEUE, { action: "submit", items: [{ ...item, names: [] }] });
  });

  it("refuses malformed answers and reports a failed job without its details", async () => {
    expect((await post("translations", { items: [] })).statusCode).toBe(400);
    expect((await post("translations", { items: [{ ...item, id: "x" }] })).statusCode).toBe(400);
    expect((await post("translations", { items: [{ ...item, text: "a".repeat(5000) }] })).statusCode).toBe(400);
    queue.getJobById.mockResolvedValueOnce({ state: "failed", output: { message: "secret detail" } });
    const failed = await post("translations/next");
    expect(failed.statusCode).toBe(502);
    expect(failed.body).not.toContain("secret");
  });
});

describe("POST /agent/audio", () => {
  async function translated(fields: Parameters<typeof addEvent>[1] = {}, sourceIds: string[] = []) {
    const event = await addEvent(db, fields, sourceIds);
    const [row] = await db.select({ hash: sql<string>`${cardTextHash}` }).from(events).where(eq(events.id, event.id));
    await db.insert(eventTranslations).values({ eventId: event.id, lang: "hi", status: "ok", headline: "पुल गिरा", neutral: "पुल गिरा।", sourceHash: row!.hash, promptVersion: 1 });
    return event;
  }

  it("voices the most-covered national headlines in Hindi and English, once", async () => {
    const [a, b] = [await addSource(db), await addSource(db)];
    const small = await translated({}, [a.id]);
    const big = await translated({}, [a.id, b.id]);
    await translated({ localOnly: true });
    await addEvent(db);
    expect((await post("audio")).json()).toEqual({ made: 4, stopped: null });
    const calls = await db.select().from(ttsCalls).orderBy(ttsCalls.createdAt);
    expect(calls.map((call) => call.eventId)).toEqual([big.id, big.id, small.id, small.id]);
    expect(calls.map((call) => call.voice.slice(0, 5))).toEqual(["hi-IN", "en-IN", "hi-IN", "en-IN"]);
    expect(calls.every((call) => call.premade)).toBe(true);
    expect((await post("audio")).json()).toEqual({ made: 0, stopped: null });
  });

  it("makes a few per call", async () => {
    for (let i = 0; i < AGENT_AUDIO_PER_CALL; i++) await translated();
    expect((await post("audio")).json()).toEqual({ made: AGENT_AUDIO_PER_CALL, stopped: null });
    expect((await post("audio")).json()).toEqual({ made: AGENT_AUDIO_PER_CALL, stopped: null });
    expect((await post("audio")).json()).toEqual({ made: 0, stopped: null });
  });

  const used = (chars: number, premade: boolean) => db.insert(ttsCalls).values({ provider: "x", voice: "x", chars, latencyMs: 1, ok: true, premade });

  it("stops at its own daily characters, which readers' taps do not use", async () => {
    const event = await translated();
    await used(AGENT_AUDIO_DAILY_CHARS, true);
    expect((await post("audio")).json()).toEqual({ made: 0, stopped: "cap" });
    expect((await app.inject(`/v1/events/${event.id}/audio?part=headline`)).statusCode).toBe(200);
    await db.delete(ttsCalls);
    await used(AGENT_AUDIO_DAILY_CHARS, false);
    expect((await post("audio")).json()).toMatchObject({ stopped: null });
  });

  it("stops at the month's hard limit too", async () => {
    await translated();
    await used(MODE_LIMITS.production.ttsChars, false);
    expect((await post("audio")).json()).toEqual({ made: 0, stopped: "cap" });
    expect(synthesize).not.toHaveBeenCalled();
  });
});
