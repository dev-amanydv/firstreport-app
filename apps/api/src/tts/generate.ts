import { and, eq, events, gte, sql, ttsCalls, type Db } from "@fr/db";
import { TTS_MONTHLY_CHAR_CAP, TTS_PROVIDER, TTS_USD_PER_MILLION_CHARS } from "@fr/shared";
import type { Synthesize, TtsClients } from "./clients.js";
import { audioHash, DEFAULT_VOICE, spokenMarkup, type Voice } from "./speech.js";

export class TtsCapReached extends Error {
  constructor() {
    super(`monthly text-to-speech cap of ${TTS_MONTHLY_CHAR_CAP} characters reached`);
  }
}

export async function ttsCharsThisMonth(db: Db): Promise<number> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${ttsCalls.chars}), 0)::int` })
    .from(ttsCalls)
    .where(and(eq(ttsCalls.ok, true), gte(ttsCalls.createdAt, sql`date_trunc('month', now())`)));
  return row?.used ?? 0;
}

// One Chirp call, checked against the monthly cap and logged in tts_calls either way.
export async function synthesizeLogged(
  db: Db,
  synthesize: Synthesize,
  { markup, voice = DEFAULT_VOICE, eventId = null }: { markup: string; voice?: Voice; eventId?: string | null },
): Promise<Buffer> {
  if ((await ttsCharsThisMonth(db)) + markup.length > TTS_MONTHLY_CHAR_CAP) throw new TtsCapReached();
  const startedAt = Date.now();
  const log = { eventId, provider: TTS_PROVIDER, voice: `${voice.name}@${voice.speakingRate}`, chars: markup.length };
  try {
    const mp3 = await synthesize(markup, voice);
    await db.insert(ttsCalls).values({
      ...log,
      costUsd: (markup.length * TTS_USD_PER_MILLION_CHARS) / 1_000_000,
      latencyMs: Date.now() - startedAt,
      ok: true,
    });
    return mp3;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.insert(ttsCalls).values({ ...log, latencyMs: Date.now() - startedAt, ok: false, error: message.slice(0, 1000) });
    throw error;
  }
}

type Card = { id: string; headline: string | null; neutral: string | null };

// Voices a card, stores the MP3 in R2 and remembers it on the event. Answers with the MP3's URL.
async function voiceCard(db: Db, clients: TtsClients, card: Card, markup: string, hash: string): Promise<string> {
  const mp3 = await synthesizeLogged(db, clients.synthesize, { markup, eventId: card.id });
  const url = await clients.upload(`audio/${card.id}/${hash}.mp3`, mp3);
  await db
    .update(events)
    .set({ audioUrl: url, audioTextHash: hash, audioGeneratedAt: new Date() })
    .where(eq(events.id, card.id));
  return url;
}

// Two readers tapping the same new card at once share one synthesis (the API is one process).
const inflight = new Map<string, Promise<string>>();

export function audioFor(db: Db, clients: TtsClients, card: Card): Promise<string> {
  const markup = spokenMarkup(card);
  const hash = audioHash(markup);
  const key = `${card.id}:${hash}`;
  let job = inflight.get(key);
  if (!job) {
    job = voiceCard(db, clients, card, markup, hash).finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  return job;
}
