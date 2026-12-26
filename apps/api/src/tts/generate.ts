import { and, eq, events, eventTranslations, gte, sql, startOfToday, ttsCalls, type Db } from "@fr/db";
import { AGENT_AUDIO_DAILY_CHARS, dayFraction, modeLimits, TTS_CAP_WINDOW_DAYS, TTS_HEADLINE_RESERVE_SHARE, TTS_PROVIDER, TTS_USD_PER_MILLION_CHARS, type Lang } from "@fr/shared";
import { TtsNotBilled, type Synthesize, type TtsClients } from "./clients.js";
import { withEndGap } from "./gap.js";
import { audioHash, DEFAULT_VOICE, markupFor, VOICES, type AudioPart, type Voice } from "./speech.js";

export class TtsCapReached extends Error {
  constructor(cap: number) {
    super(`text-to-speech cap of ${cap} characters reached`);
  }
}

// Characters Google may have billed in the last TTS_CAP_WINDOW_DAYS, calls still under way included.
export async function ttsCharsUsed(db: Pick<Db, "select">): Promise<number> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${ttsCalls.chars}), 0)::int` })
    .from(ttsCalls)
    .where(gte(ttsCalls.createdAt, sql`now() - ${TTS_CAP_WINDOW_DAYS}::int * interval '1 day'`));
  return row?.used ?? 0;
}

// Characters used today (IST) for clips made ahead by the hourly task.
export async function premadeCharsToday(db: Pick<Db, "select">): Promise<number> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${ttsCalls.chars}), 0)::int` })
    .from(ttsCalls)
    .where(and(eq(ttsCalls.premade, true), gte(ttsCalls.createdAt, startOfToday())));
  return row?.used ?? 0;
}

// Any number that nothing else locks on; it lets one request at a time check the cap and take its characters.
const CAP_LOCK_ID = 7_420_031;

// Writes the characters down before they are sent, so a crash, a timeout or a rush of readers can only make us stop
// early. Throws at the cap; a clip made ahead is also held to its own share of the day. Everything but a headline clip stops TTS_HEADLINE_RESERVE_SHARE earlier.
async function takeChars(db: Db, part: AudioPart, log: { eventId: string | null; provider: string; voice: string; chars: number; premade: boolean }) {
  const limit = modeLimits().ttsChars;
  const cap = part === "headline" ? limit : limit * (1 - TTS_HEADLINE_RESERVE_SHARE);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${CAP_LOCK_ID})`);
    if ((await ttsCharsUsed(tx)) + log.chars > cap) throw new TtsCapReached(cap);
    const premadeCap = Math.floor(AGENT_AUDIO_DAILY_CHARS * dayFraction(new Date()));
    if (log.premade && (await premadeCharsToday(tx)) + log.chars > premadeCap) throw new TtsCapReached(premadeCap);
    const [call] = await tx.insert(ttsCalls).values({ ...log, latencyMs: 0, ok: false }).returning({ id: ttsCalls.id });
    return call!.id;
  });
}

// One Chirp call, held to the cap and logged in tts_calls either way.
export async function synthesizeLogged(
  db: Db,
  synthesize: Synthesize,
  {
    markup,
    voice = DEFAULT_VOICE,
    eventId = null,
    part = "card",
    premade = false,
  }: { markup: string; voice?: Voice; eventId?: string | null; part?: AudioPart; premade?: boolean },
): Promise<Buffer> {
  const id = await takeChars(db, part, { eventId, provider: TTS_PROVIDER, voice: `${voice.name}@${voice.speakingRate}`, chars: markup.length, premade });
  const startedAt = Date.now();
  const finish = (values: Partial<typeof ttsCalls.$inferInsert>) =>
    db.update(ttsCalls).set({ latencyMs: Date.now() - startedAt, ...values }).where(eq(ttsCalls.id, id));
  try {
    const mp3 = await synthesize(markup, voice);
    await finish({ ok: true, costUsd: (markup.length * TTS_USD_PER_MILLION_CHARS) / 1_000_000 });
    return mp3;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Only a call that Google plainly refused gives its characters back; a timeout may still be billed.
    await finish({ error: message.slice(0, 1000), ...(error instanceof TtsNotBilled ? { chars: 0 } : {}) });
    throw error;
  }
}

type Card = { id: string; headline: string | null; neutral: string | null };

// Voices a card (or its headline), stores the MP3 in R2 and remembers it on the event, or on its translation.
// Answers with the MP3's URL.
async function voiceCard(db: Db, clients: TtsClients, card: Card, part: AudioPart, lang: Lang, markup: string, hash: string, premade: boolean): Promise<string> {
  const mp3 = await synthesizeLogged(db, clients.synthesize, { markup, voice: VOICES[lang], eventId: card.id, part, premade });
  const file = [lang === "en" ? null : lang, part === "headline" ? part : null, hash].filter(Boolean).join("-");
  const url = await clients.upload(`audio/${card.id}/${file}.mp3`, withEndGap(mp3));
  if (lang === "en") {
    await db
      .update(events)
      .set(part === "headline" ? { headlineAudioUrl: url, headlineAudioHash: hash } : { audioUrl: url, audioTextHash: hash, audioGeneratedAt: new Date() })
      .where(eq(events.id, card.id));
  } else {
    await db
      .update(eventTranslations)
      .set(part === "headline" ? { headlineAudioUrl: url, headlineAudioHash: hash } : { audioUrl: url, audioHash: hash })
      .where(and(eq(eventTranslations.eventId, card.id), eq(eventTranslations.lang, lang)));
  }
  return url;
}

// Two readers tapping the same new card at once share one synthesis (the API is one process).
const inflight = new Map<string, Promise<string>>();

export function audioFor(db: Db, clients: TtsClients, card: Card, part: AudioPart = "card", lang: Lang = "en", premade = false): Promise<string> {
  const markup = markupFor(part, card);
  const hash = audioHash(markup, VOICES[lang]);
  const key = `${card.id}:${lang}:${part}:${hash}`;
  let job = inflight.get(key);
  if (!job) {
    job = voiceCard(db, clients, card, part, lang, markup, hash, premade).finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  return job;
}
