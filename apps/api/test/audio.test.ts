import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cardTextHash, eq, events, eventTranslations, sql, ttsCalls, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { appConfigSchema, cardPayloadSchema, feedSchema, MODE_LIMITS, TTS_FREE_MONTHLY_CHARS, TTS_HINDI_GAIN_DB, TTS_HINDI_SPEAKING_RATE, TTS_HINDI_VOICE, TTS_HEADLINE_RESERVE_SHARE } from "@fr/shared";
import { buildServer } from "../src/server.js";
import { TtsNotBilled, type TtsClients } from "../src/tts/clients.js";
import { addEvent } from "./seed.js";

const CAP = MODE_LIMITS.production.ttsChars;

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
let offApp: ReturnType<typeof buildServer>;

const synthesize = vi.fn<TtsClients["synthesize"]>();
const upload = vi.fn<TtsClients["upload"]>();

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue: { send: async () => null }, admin: null, tts: { synthesize, upload } });
  offApp = buildServer({ db, queue: { send: async () => null }, admin: null, tts: null });
});

beforeEach(async () => {
  vi.stubEnv("APP_MODE", "production");
  await db.execute(sql`truncate tts_calls, story_summaries, articles, events, stories, sources cascade`);
  synthesize.mockReset().mockResolvedValue(Buffer.from("mp3"));
  upload.mockReset().mockImplementation(async (key) => `https://audio.test/${key}`);
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  await app.close();
  await offApp.close();
  await database.close();
});

const headlineAudio = (id: string) => app.inject({ method: "GET", url: `/v1/events/${id}/audio?part=headline` });
const audio = (id: string, server = app) => server.inject({ method: "GET", url: `/v1/events/${id}/audio` });

describe("GET /v1/events/:id/audio", () => {
  it("voices a card once, stores it in R2, and serves the stored file after", async () => {
    const event = await addEvent(db, { headline: "Bridge falls", neutral: "A ₹50 crore bridge fell." });

    const first = await audio(event.id);
    expect(first.statusCode).toBe(200);
    const { url } = first.json() as { url: string };
    expect(url).toMatch(new RegExp(`^https://audio\\.test/audio/${event.id}/[0-9a-f]{16}\\.mp3$`));
    expect(first.headers["cache-control"]).toMatch(/public, s-maxage=/);
    expect(synthesize).toHaveBeenCalledOnce();
    expect(synthesize.mock.calls[0]![0]).toContain("50 crore rupees");

    const second = await audio(event.id);
    expect(second.json()).toEqual({ url });
    expect(synthesize).toHaveBeenCalledOnce();

    const calls = await db.select().from(ttsCalls);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ eventId: event.id, ok: true });
    expect(calls[0]!.chars).toBeGreaterThan(0);
  });

  it("makes one synthesis when two readers tap at once", async () => {
    const event = await addEvent(db);
    const [a, b] = await Promise.all([audio(event.id), audio(event.id)]);
    expect(a.json()).toEqual(b.json());
    expect(synthesize).toHaveBeenCalledOnce();
  });

  it("voices a rewritten card again under a new file name, and the card payload drops the old URL", async () => {
    const event = await addEvent(db, { neutral: "First text." });
    const { url: before } = (await audio(event.id)).json() as { url: string };
    expect(cardPayloadSchema.parse((await app.inject(`/v1/events/${event.id}`)).json()).audioUrl).toBe(before);

    await db.update(events).set({ neutral: "Rewritten text." }).where(eq(events.id, event.id));
    expect(cardPayloadSchema.parse((await app.inject(`/v1/events/${event.id}`)).json()).audioUrl).toBeNull();

    const { url: after } = (await audio(event.id)).json() as { url: string };
    expect(after).not.toBe(before);
    expect(synthesize).toHaveBeenCalledTimes(2);
  });

  it("answers 503, uncached, once the month's characters are used up", async () => {
    await db.insert(ttsCalls).values({ provider: "x", voice: "x", chars: CAP, latencyMs: 1, ok: true });
    const event = await addEvent(db);
    const response = await audio(event.id);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "tts_cap" });
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(synthesize).not.toHaveBeenCalled();
  });

  it("keeps the server and a developer's machine together inside the free characters", () => {
    expect(MODE_LIMITS.production.ttsChars + MODE_LIMITS.testing.ttsChars).toBeLessThan(TTS_FREE_MONTHLY_CHARS);
  });

  it("never lets a rush of readers past the cap", async () => {
    const cards = [];
    for (let i = 0; i < 8; i++) cards.push(await addEvent(db, { headline: "Bridge falls" }));
    // Room for exactly three "Bridge falls."
    await db.insert(ttsCalls).values({ provider: "x", voice: "x", chars: CAP - 3 * "Bridge falls.".length, latencyMs: 1, ok: true });
    const answers = await Promise.all(cards.map((card) => headlineAudio(card.id)));
    expect(answers.filter((answer) => answer.statusCode === 200)).toHaveLength(3);
    expect(synthesize).toHaveBeenCalledTimes(3);
  });

  it("counts a call that may have been billed, but not one Google refused", async () => {
    const event = await addEvent(db, { headline: "Bridge falls" });
    synthesize.mockRejectedValueOnce(new Error("timed out"));
    await headlineAudio(event.id);
    synthesize.mockRejectedValueOnce(new TtsNotBilled("google tts 403"));
    await headlineAudio(event.id);
    const calls = await db.select().from(ttsCalls);
    expect(calls.map((call) => [call.error, call.chars]).sort()).toEqual([["google tts 403", 0], ["timed out", 13]]);
  });

  it("answers 503 and logs the failure when Google or R2 fails", async () => {
    synthesize.mockRejectedValue(new Error("google tts 500"));
    const event = await addEvent(db);
    const response = await audio(event.id);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "tts_failed" });
    const [call] = await db.select().from(ttsCalls);
    expect(call).toMatchObject({ ok: false, error: "google tts 500" });
    expect((await db.select().from(events).where(eq(events.id, event.id)))[0]!.audioUrl).toBeNull();
  });

  it("is off without keys or with TTS_ENABLED=false, and says so in /v1/config", async () => {
    const event = await addEvent(db);
    expect((await audio(event.id, offApp)).statusCode).toBe(503);
    expect(appConfigSchema.parse((await offApp.inject("/v1/config")).json()).tts).toBe(false);
    expect(appConfigSchema.parse((await app.inject("/v1/config")).json()).tts).toBe(true);

    vi.stubEnv("TTS_ENABLED", "false");
    expect((await audio(event.id)).json()).toEqual({ error: "tts_off" });
    expect(appConfigSchema.parse((await app.inject("/v1/config")).json()).tts).toBe(false);
    expect(synthesize).not.toHaveBeenCalled();
  });

  it("serves only published cards, and sends a merged one to its survivor", async () => {
    const hidden = await addEvent(db, { status: "hidden" });
    expect((await audio(hidden.id)).statusCode).toBe(404);

    const survivor = await addEvent(db);
    const loser = await addEvent(db, { status: "merged", mergedIntoId: survivor.id });
    const response = await audio(loser.id);
    expect(response.statusCode).toBe(301);
    expect(response.headers.location).toBe(`/v1/events/${survivor.id}/audio`);
  });
});

describe("GET /v1/events/:id/audio?part=headline", () => {
  const card = async (id: string) => cardPayloadSchema.parse((await app.inject(`/v1/events/${id}`)).json());

  it("voices the headline alone, once, beside the card's own audio", async () => {
    const event = await addEvent(db, { headline: "Bridge falls", neutral: "A bridge fell." });
    const { url } = (await headlineAudio(event.id)).json() as { url: string };
    expect(url).toMatch(/\/headline-[0-9a-f]{16}\.mp3$/);
    expect(synthesize.mock.calls[0]![0]).toBe("Bridge falls.");
    expect((await headlineAudio(event.id)).json()).toEqual({ url });
    expect(synthesize).toHaveBeenCalledOnce();
    expect(await card(event.id)).toMatchObject({ headlineAudioUrl: url, audioUrl: null });

    const { url: whole } = (await audio(event.id)).json() as { url: string };
    expect(await card(event.id)).toMatchObject({ headlineAudioUrl: url, audioUrl: whole });
  });

  it("is voiced again only when the headline changes", async () => {
    const event = await addEvent(db, { headline: "First headline", neutral: "Text." });
    const { url } = (await headlineAudio(event.id)).json() as { url: string };
    await db.update(events).set({ neutral: "New text." }).where(eq(events.id, event.id));
    expect((await card(event.id)).headlineAudioUrl).toBe(url);
    await db.update(events).set({ headline: "Second headline" }).where(eq(events.id, event.id));
    expect((await card(event.id)).headlineAudioUrl).toBeNull();
    expect(((await headlineAudio(event.id)).json() as { url: string }).url).not.toBe(url);
  });

  it("still answers from the reserve after whole cards have stopped, up to the cap", async () => {
    const reserve = CAP * TTS_HEADLINE_RESERVE_SHARE;
    const used = CAP - reserve;
    await db.insert(ttsCalls).values({ provider: "x", voice: "x", chars: used, latencyMs: 1, ok: true });
    const event = await addEvent(db);
    expect((await audio(event.id)).json()).toEqual({ error: "tts_cap" });
    expect((await headlineAudio(event.id)).statusCode).toBe(200);

    await db.insert(ttsCalls).values({ provider: "x", voice: "x", chars: reserve, latencyMs: 1, ok: true });
    const other = await addEvent(db);
    expect((await headlineAudio(other.id)).json()).toEqual({ error: "tts_cap" });
  });

  it("follows a merge with the part kept, and refuses an unknown part", async () => {
    const survivor = await addEvent(db);
    const loser = await addEvent(db, { status: "merged", mergedIntoId: survivor.id });
    expect((await headlineAudio(loser.id)).headers.location).toBe(`/v1/events/${survivor.id}/audio?part=headline`);
    expect((await app.inject(`/v1/events/${survivor.id}/audio?part=left`)).statusCode).toBe(400);
  });
});

describe("Hindi audio", () => {
  const hindi = (id: string, part = "headline") => app.inject({ method: "GET", url: `/v1/events/${id}/audio?part=${part}&lang=hi` });
  async function addHindi() {
    const event = await addEvent(db, { headline: "Quake in Kangra", neutral: "A quake hit Kangra at 9:50." });
    const [row] = await db.select({ hash: cardTextHash }).from(events).where(eq(events.id, event.id));
    await db
      .insert(eventTranslations)
      .values({ eventId: event.id, lang: "hi", status: "ok", headline: "कांगड़ा में भूकंप", neutral: "रात 9:50 बजे भूकंप आया।", sourceHash: row!.hash, promptVersion: 1 });
    return event;
  }
  const feed = async (query: string) => feedSchema.parse((await app.inject(`/v1/feed?${query}`)).json()).items;

  it("speaks the translation in the Hindi voice, once, and keeps it apart from the English clip", async () => {
    const event = await addHindi();
    const english = (await headlineAudio(event.id)).json() as { url: string };
    const { url } = (await hindi(event.id)).json() as { url: string };
    expect(url).toMatch(new RegExp(`/audio/${event.id}/hi-headline-[0-9a-f]{16}\\.mp3$`));
    expect(synthesize).toHaveBeenLastCalledWith("कांगड़ा में भूकंप।".normalize("NFC"), { name: TTS_HINDI_VOICE, speakingRate: TTS_HINDI_SPEAKING_RATE, volumeGainDb: TTS_HINDI_GAIN_DB });
    expect((await hindi(event.id)).json()).toEqual({ url });
    expect(synthesize).toHaveBeenCalledTimes(2);

    const { url: whole } = (await hindi(event.id, "card")).json() as { url: string };
    expect(synthesize.mock.lastCall![0]).toContain("नौ पचास बजे");
    expect((await feed("lang=hi"))[0]).toMatchObject({ lang: "hi", headlineAudioUrl: url, audioUrl: whole });
    expect((await feed("lang=en"))[0]).toMatchObject({ lang: "en", headlineAudioUrl: english.url, audioUrl: null });
  });

  it("answers 404 for a card with no Hindi, and once the English was rewritten", async () => {
    const plain = await addEvent(db);
    expect((await hindi(plain.id)).statusCode).toBe(404);
    const event = await addHindi();
    await db.update(events).set({ neutral: "Rewritten." }).where(eq(events.id, event.id));
    expect((await hindi(event.id)).statusCode).toBe(404);
    expect(synthesize).not.toHaveBeenCalled();
  });

  it("counts toward the same cap as English", async () => {
    await db.insert(ttsCalls).values({ provider: "x", voice: "x", chars: CAP, latencyMs: 1, ok: true });
    expect((await hindi((await addHindi()).id)).json()).toEqual({ error: "tts_cap" });
  });

  it("lists only translated cards with translated=1", async () => {
    await addEvent(db);
    const event = await addHindi();
    expect(await feed("lang=hi")).toHaveLength(2);
    expect((await feed("lang=hi&translated=1")).map((card) => card.id)).toEqual([event.id]);
  });
});
