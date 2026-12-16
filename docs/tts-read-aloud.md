# FirstReport: Indian voice for news cards

Dec 8, 2026 · @Aman Yadav

Use Google Cloud TTS **Chirp 3 HD** with an `en-IN` voice, generated on the backend the first time anyone taps a card's speaker, stored as an MP3 in Cloudflare R2 and served to everyone after that. At an assumed \~75 played cards a day that is about 1M characters a month, which Google's free tier covers, so the expected cost is about $0 to $2 a month. Sarvam Bulbul is the Indian-native alternative worth an ear test, at about $22 a month for the same volume.

## Options compared

All five have real Indian-accented neural voices; device TTS (Web Speech / expo-speech) is ruled out. Prices are list prices checked on the dates in Sources.

| Service | Indian voices | Hindi | Price | Free allowance | Fit for FirstReport |
| --- | --- | --- | --- | --- | --- |
| [Google Chirp 3 HD](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd) (recommended) | `en-IN-Chirp3-HD-*`, \~30 voices, very natural | Yes, `hi-IN` | $30 per 1M chars | 1M chars every month | Best quality per rupee; free tier covers on-demand volume |
| [Sarvam Bulbul v4 Flash / v3](https://docs.sarvam.ai/api-reference-docs/getting-started/models/bulbul.md) | Indian company, 200+ personas (v4), 37 speakers (v3), `en-IN` + 10 Indic | Yes, strongest for Hindi/Hinglish | ₹20 (v4 Flash) / ₹30 (v3) per 10K chars | ₹100 once | Most "Indian" sound; \~10x Google's cost at this volume. No SSML |
| [Gemini TTS](https://cloud.google.com/text-to-speech/pricing) (3.8 Flash-Lite preview) | Prompt-steerable ("read like an Indian news anchor"), Indian accent by prompt | Yes | $6 per 1M audio tokens to 31 Dec 2026, $12 from 1 Jan 2027 (25 tokens per second) | None | Good style control, but preview, no free tier, and it competes with the Gemini budget |
| Azure Neural `en-IN` (Neerja, Prabhat, Aarav, others) | Mature Indian voices | Yes | Pricing page showed no figures when checked | 0.5M chars a month | Solid but older-sounding; no reason to add a third cloud |
| [ElevenLabs](https://elevenlabs.io/pricing/api) Flash v2.5 | Indian voices from the voice library | Yes | $0.04 per 1K chars ($40 per 1M) | 20K chars | Very natural, but most expensive |

Google WaveNet `en-IN` ($4 per 1M, 4M free) is the cheap backstop if Chirp ever gets expensive; it sounds clearly more synthetic. Before committing, play the same card through Google's console demo and Sarvam's playground and pick by ear.

## Cost at FirstReport's volume

Generating audio only when a card is first played keeps Chirp 3 HD inside its free tier; voicing every card does not, and would cost about $100 a month with any of the good voices.

Assumptions: \~250 cards a day (CLAUDE.md); the spoken text is headline plus the 60-word card, about 450 characters and 25 seconds of audio. "On first tap" assumes 75 distinct cards a day get played (30%), so 2,250 renders and \~1.0M characters a month. "Every card" adds \~30% for card rewrites: \~9,750 renders and \~4.4M characters a month. Rupees at about ₹88 to the dollar.

| Service | On first tap ($/month) | Every card ($/month) |
| --- | --- | --- |
| Google Chirp 3 HD | \~0 (within 1M free) | \~102 |
| Google WaveNet en-IN (backstop) | 0 | \~2 |
| Gemini 3.8 Flash-Lite TTS | \~8 now, \~17 from Jan 2027 | \~37 now, \~73 from Jan 2027 |
| Sarvam Bulbul v4 Flash | \~23 | \~100 |
| Sarvam Bulbul v3 | \~34 | \~150 |
| ElevenLabs Flash v2.5 | \~40 | \~176 |

Storage is negligible: a 25-second MP3 is about 100 KB, so \~225 MB a month in R2, whose free tier (approximate, from memory: 10 GB storage, free egress) covers years of it. A monthly character cap (below) guarantees the Chirp bill stays at $0 even if usage jumps.

## How it works

Every reader hears the same file for a card, so the API voices each card once and the app only ever streams an MP3.

1. The feed and `/v1/events/:id` include `audioUrl` (null until someone has played the card).
2. The reader taps the speaker. If `audioUrl` is set, the app plays it straight from R2.
3. If it is null, the app calls `GET /v1/events/:id/audio`.
4. The API builds the spoken text (headline + card text), hashes it, and checks `events.audio_text_hash`. A match returns the stored URL.
5. Otherwise it checks this month's characters in `tts_calls` against `TTS_MONTHLY_CHAR_CAP`. Over the cap it answers 503 and the app hides the icon for that card.
6. Under the cap it calls Chirp 3 HD (MP3), uploads to R2 at `audio/<eventId>/<hash>.mp3` with an immutable cache header, saves the URL and hash on the event, logs a `tts_calls` row, and returns `{ url }`. First play takes about 1 to 2 seconds; every later play is instant.
7. When a card is rewritten (material change), its text hash changes, so the next tap voices the new text under a new file name. Nothing has to purge Cloudflare's cache.

Two readers tapping the same new card at once share one synthesis call (an in-process map of pending promises, since the API is one process).

## Schema change

Three nullable columns on `events` and a new `tts_calls` table in `packages/db/schema.ts`. TTS gets its own log rather than an `llm_purpose` value because the budget brake sums `llm_calls.cost_usd` at paid prices: \~$1 a day of nominal Chirp cost would trip the $1.50 soft brake even while the free tier makes it $0.

```ts
// in events columns
audioUrl: text("audio_url"),
audioTextHash: text("audio_text_hash"),
audioGeneratedAt: tz("audio_generated_at"),

// new table
export const ttsCalls = pgTable(
  "tts_calls",
  {
    id: id(),
    eventId: uuid("event_id").references(() => events.id),
    provider: text("provider").notNull(), // "google-chirp3-hd"
    voice: text("voice").notNull(),
    chars: integer("chars").notNull(),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6, mode: "number" }).notNull().default(0),
    latencyMs: integer("latency_ms").notNull(),
    ok: boolean("ok").notNull(),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("tts_calls_created_idx").on(t.createdAt)],
);
```

The feed and `/v1/events/:id` serializers add `audioUrl: e.audioUrl ?? null`. The admin cost page can show a monthly `sum(chars)` line from `tts_calls` next to the Gemini totals.

## Backend code

One module in `apps/api` does the synthesis, upload and cap; one Fastify route exposes it. It uses Google's REST endpoint with an API key (no service-account file on the VPS) and the AWS S3 client for R2. Import paths for `db` and the schema are guesses; match them to the repo.

New environment variables: `GOOGLE_TTS_API_KEY` (restricted to the Cloud Text-to-Speech API), `TTS_ENABLED` (on unless `"false"`), `TTS_VOICE` (default `en-IN-Chirp3-HD-Aoede`), `TTS_MONTHLY_CHAR_CAP` (default `950000`, just under the free 1M), `R2_PUBLIC_BASE_URL` (a custom domain on the bucket, such as `https://audio.<your-domain>`; the `r2.dev` URL is rate-limited and not meant for production). The existing `R2_*` keys are reused.

```ts
// apps/api/src/tts/tts.ts
import { createHash } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { and, eq, gte, sql } from "drizzle-orm";
import { db, events, ttsCalls } from "@fr/db";

const VOICE = process.env.TTS_VOICE ?? "en-IN-Chirp3-HD-Aoede";
const LANG = VOICE.slice(0, 5); // "en-IN" or "hi-IN"
const CAP = Number(process.env.TTS_MONTHLY_CHAR_CAP ?? 950_000);
const USD_PER_CHAR = 30 / 1_000_000; // Chirp 3 HD list price, for the log only

export class TtsCapReached extends Error {}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

export function spokenText(e: { headline: string | null; neutral: string | null }): string {
  const head = (e.headline ?? "").trim().replace(/[.!?]*$/, ".");
  return `${head} ${(e.neutral ?? "").trim()}`.trim();
}

// The voice is part of the hash, so changing TTS_VOICE re-voices cards on their next play.
export function textHash(text: string): string {
  return createHash("sha256").update(`${VOICE}\n${text}`).digest("hex").slice(0, 16);
}

async function googleTts(text: string): Promise<Buffer> {
  const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_TTS_API_KEY!,
    },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: LANG, name: VOICE },
      audioConfig: { audioEncoding: "MP3", speakingRate: 1.0 },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`google tts ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const { audioContent } = (await res.json()) as { audioContent: string };
  return Buffer.from(audioContent, "base64");
}

async function charsUsedThisMonth(): Promise<number> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${ttsCalls.chars}), 0)::int` })
    .from(ttsCalls)
    .where(and(eq(ttsCalls.ok, true), gte(ttsCalls.createdAt, sql`date_trunc('month', now())`)));
  return row?.used ?? 0;
}

export async function generateAudio(eventId: string, text: string, hash: string): Promise<string> {
  if ((await charsUsedThisMonth()) + text.length > CAP) throw new TtsCapReached();
  const t0 = Date.now();
  const log = { eventId, provider: "google-chirp3-hd", voice: VOICE, chars: text.length };
  try {
    const mp3 = await googleTts(text);
    const key = `audio/${eventId}/${hash}.mp3`;
    await r2.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET!,
        Key: key,
        Body: mp3,
        ContentType: "audio/mpeg",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    const url = `${process.env.R2_PUBLIC_BASE_URL}/${key}`;
    await db
      .update(events)
      .set({ audioUrl: url, audioTextHash: hash, audioGeneratedAt: new Date() })
      .where(eq(events.id, eventId));
    await db.insert(ttsCalls).values({
      ...log, costUsd: text.length * USD_PER_CHAR, latencyMs: Date.now() - t0, ok: true,
    });
    return url;
  } catch (err) {
    await db.insert(ttsCalls).values({
      ...log, latencyMs: Date.now() - t0, ok: false, error: String(err).slice(0, 500),
    });
    throw err;
  }
}
```

```ts
// apps/api/src/routes/audio.ts  (register beside /v1/events/:id)
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, events } from "@fr/db";
import { generateAudio, spokenText, textHash, TtsCapReached } from "../tts/tts";

const inflight = new Map<string, Promise<string>>(); // one synthesis per card+text

export async function audioRoutes(app: FastifyInstance) {
  app.get("/v1/events/:id/audio", async (req, reply) => {
    const noStore = () => reply.header("Cache-Control", "no-store");
    if (process.env.TTS_ENABLED === "false") return noStore().code(503).send({ error: "tts_off" });

    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const [e] = await db
      .select({
        headline: events.headline,
        neutral: events.neutral,
        audioUrl: events.audioUrl,
        audioTextHash: events.audioTextHash,
      })
      .from(events)
      .where(and(eq(events.id, id), eq(events.status, "published")));
    if (!e?.neutral) return noStore().code(404).send({ error: "not_found" });

    const text = spokenText(e);
    const hash = textHash(text);
    if (e.audioUrl && e.audioTextHash === hash) return { url: e.audioUrl };

    const key = `${id}:${hash}`;
    let job = inflight.get(key);
    if (!job) {
      job = generateAudio(id, text, hash).finally(() => inflight.delete(key));
      inflight.set(key, job);
    }
    try {
      return { url: await job };
    } catch (err) {
      if (!(err instanceof TtsCapReached)) req.log.error({ err, id }, "tts failed");
      return noStore().code(503).send({ error: err instanceof TtsCapReached ? "tts_cap" : "tts_failed" });
    }
  });
}
```

Also add `tts: process.env.TTS_ENABLED !== "false"` to `/v1/config` so the app can hide every speaker icon from one switch, and a Cloudflare rate-limit rule on `/v1/events/*/audio` so a scraper cannot use up the month's free characters.

## Expo code

One `expo-audio` player for the whole app, held in a context, so only one card ever speaks and swiping to the next card stops it. Install with `npx expo install expo-audio`; it is a native module, so the dev client needs a rebuild. `API_BASE`, `useConfig` and the icon set are stand-ins for what the app already has.

```tsx
// apps/mobile/src/audio/CardAudio.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { API_BASE } from "../config";

type Card = { id: string; audioUrl?: string | null };
type Ctx = {
  activeId: string | null;
  loading: boolean;
  playing: boolean;
  unavailable: (id: string) => boolean;
  toggle: (card: Card) => void;
  stop: () => void;
};

const CardAudioContext = createContext<Ctx | null>(null);
export const useCardAudio = () => useContext(CardAudioContext)!;

async function fetchAudioUrl(id: string): Promise<string> {
  const res = await fetch(`${API_BASE}/v1/events/${id}/audio`);
  if (!res.ok) throw new Error(`audio ${res.status}`);
  return ((await res.json()) as { url: string }).url;
}

export function CardAudioProvider({ children }: { children: ReactNode }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const urls = useRef(new Map<string, string>());
  const req = useRef(0); // drops a slow response once the reader has moved on

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" });
  }, []);

  useEffect(() => {
    if (status.didJustFinish) setActiveId(null);
  }, [status.didJustFinish]);

  const stop = useCallback(() => {
    req.current++;
    player.pause();
    setActiveId(null);
    setLoading(false);
  }, [player]);

  const toggle = useCallback(
    async (card: Card) => {
      if (activeId === card.id && !loading) {
        player.playing ? player.pause() : player.play();
        return;
      }
      const mine = ++req.current;
      player.pause();
      setActiveId(card.id);
      setLoading(true);
      try {
        const url = card.audioUrl ?? urls.current.get(card.id) ?? (await fetchAudioUrl(card.id));
        if (mine !== req.current) return;
        urls.current.set(card.id, url);
        player.replace({ uri: url });
        player.play();
      } catch {
        if (mine !== req.current) return;
        setFailed((s) => new Set(s).add(card.id)); // hide the icon on this card
        setActiveId(null);
      } finally {
        if (mine === req.current) setLoading(false);
      }
    },
    [activeId, loading, player],
  );

  const value: Ctx = {
    activeId,
    loading,
    playing: status.playing,
    unavailable: (id) => failed.has(id),
    toggle,
    stop,
  };
  return <CardAudioContext.Provider value={value}>{children}</CardAudioContext.Provider>;
}
```

```tsx
// apps/mobile/src/components/SpeakerButton.tsx  (in the card's byline, beside the bookmark)
import { ActivityIndicator, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useCardAudio } from "../audio/CardAudio";
import { useConfig } from "../api/config";

export function SpeakerButton({ card }: { card: { id: string; audioUrl?: string | null } }) {
  const audio = useCardAudio();
  const config = useConfig();
  if (!config?.tts || audio.unavailable(card.id)) return null;

  const active = audio.activeId === card.id;
  const speaking = active && audio.playing;
  return (
    <Pressable
      onPress={() => audio.toggle(card)}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={speaking ? "Pause reading" : "Read this card aloud"}
    >
      {active && audio.loading ? (
        <ActivityIndicator size="small" />
      ) : (
        <Ionicons name={speaking ? "pause-circle" : "volume-high-outline"} size={22} />
      )}
    </Pressable>
  );
}
```

Wrap the app in `<CardAudioProvider>` in the root layout, and call `audio.stop()` in the feed pager's `onPageSelected` and when a sheet or the Event modal closes. Audio pauses when the app goes to the background, because `shouldPlayInBackground` defaults to false; lock-screen controls can come later with `player.setActiveForLockScreen`.

## Fallback, limits and Hindi

There is no device-voice fallback, by design: when good audio is not available the speaker icon simply does not show.

- **Switched off** (`TTS_ENABLED=false`): `/v1/config.tts` is false and no card shows the icon.
- **Monthly cap reached**: cards already voiced keep playing from R2; new cards answer 503 and their icon disappears after the tap. The cap resets on the 1st.
- **Google or R2 error**: logged in `tts_calls` with `ok=false` and the error; the app hides the icon for that card for the session.
- **Pronunciation**: An Indian-English voice is built for Indian names, "crore" and "lakh" in `en-IN`, but test 10 real cards with numbers, rupee amounts and acronyms first. Chirp accepts SSML (`<sub>`, `<say-as>`) if a pattern needs fixing; Sarvam accepts none.
- **Speed**: `speakingRate` 1.0 sounds natural; 1.1 suits a news brief if the first listen feels slow.
- **Hindi cards later**: set the voice to a `hi-IN-Chirp3-HD-*` voice per language, and include the language in the hash and the R2 key. If Hindi or Hinglish quality matters most, Sarvam Bulbul is the stronger choice for those cards and drops into `googleTts`'s place with the same shape (POST `https://api.sarvam.ai/text-to-speech`, `api-subscription-key` header, `model: "bulbul:v4-flash"`, `language_code: "hi-IN"`, `output_audio_codec: "mp3"`, base64 in `audios[0]`, 2,500 characters max).

## Setup steps

- [ ] Listen to one real card in Google's Chirp 3 HD demo and in Sarvam's playground; pick the provider and a voice
- [ ] Enable Cloud Text-to-Speech in a Google Cloud project with billing, and create an API key restricted to that API
- [ ] Create the R2 bucket (or reuse the M7 backup account), attach a custom domain, and set `R2_PUBLIC_BASE_URL`
- [ ] Add the schema change and migration, the `tts.ts` module and the audio route, and `audioUrl` in the card payloads
- [ ] Add a Google Cloud budget alert at $5 as a second guard behind the character cap
- [ ] Add `expo-audio`, the provider and the speaker button; rebuild the dev client

## Sources

Checked 7 to 8 December 2026 unless noted.

- [Google Cloud Text-to-Speech pricing](https://cloud.google.com/text-to-speech/pricing) (page copy dated 27 October 2026)
- [Chirp 3 HD voices: languages, SSML, speaking rate](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd)
- [Sarvam API pricing](https://docs.sarvam.ai/api/getting-started/pricing) and [Sarvam text-to-speech](https://www.sarvam.ai/text-to-speech)
- [Sarvam Bulbul models](https://docs.sarvam.ai/api-reference-docs/getting-started/models/bulbul.md) and [Sarvam text-to-speech API](https://docs.sarvam.ai/api-reference-docs/text-to-speech/convert.md)
- [ElevenLabs API pricing](https://elevenlabs.io/pricing/api)
- [Azure Speech pricing](https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-api/) (showed the 0.5M free tier but no prices)
- [expo-audio reference](https://docs.expo.dev/versions/latest/sdk/audio/)
- Card volume (\~250 a day) from the project's CLAUDE.md
