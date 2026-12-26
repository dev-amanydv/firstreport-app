import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { and, createDb, databaseUrl, desc, eq, events, sql } from "@fr/db";
import { TTS_HINDI_GAIN_DB, TTS_HINDI_LANGUAGE, TTS_HINDI_SAMPLE_RATES, TTS_LANGUAGE, TTS_SAMPLE_RATES, TTS_SAMPLE_VOICES } from "@fr/shared";
import { googleSynthesize, parseServiceAccount } from "../tts/clients.js";
import { synthesizeLogged } from "../tts/generate.js";
import { withEndGap } from "../tts/gap.js";
import { markupFor } from "../tts/speech.js";

// Reads one card in several voices and speaking rates, to pick TTS_VOICE and TTS_SPEAKING_RATE by ear.
// Writes MP3s to a local folder (never R2). Each file is a real Chirp call, logged and counted toward the cap.
//   pnpm tts:sample [--event <id>] [--voices Aoede,Charon] [--rates 0.95,1] [--out tts-samples] [--headline]
//                   [--lang hi --text card.txt] [--gain 6]
// --headline reads driving mode's clip: the headline alone.
// --lang hi uses the hi-IN voices; --text reads a file instead of a card: headline on the first line, then the text.
// Without --event it takes the newest published card that has a number in it (rupees, per cent, counts).
const { values } = parseArgs({
  options: {
    event: { type: "string" },
    voices: { type: "string" },
    rates: { type: "string" },
    lang: { type: "string", default: "en" },
    text: { type: "string" },
    gain: { type: "string" },
    headline: { type: "boolean", default: false },
    out: { type: "string", default: "tts-samples" },
  },
});

const credentials = process.env.GOOGLE_TTS_CREDENTIALS;
if (!credentials || credentials === "REPLACE_ME") throw new Error("GOOGLE_TTS_CREDENTIALS is not set in .env");
const serviceAccount = parseServiceAccount(credentials);

const hindi = values.lang === "hi";
if (hindi && !values.text) throw new Error("--lang hi needs --text");
const sampleVoices = TTS_SAMPLE_VOICES.map((v) => (hindi ? v.replace(TTS_LANGUAGE, TTS_HINDI_LANGUAGE) : v));
const fullVoice = (v: string) => (v.includes("-Chirp3-HD-") ? v : sampleVoices[0]!.replace(/[^-]+$/, v));
const voices = values.voices ? values.voices.split(",").map((v) => fullVoice(v.trim())) : sampleVoices;
const rates = values.rates ? values.rates.split(",").map(Number) : hindi ? TTS_HINDI_SAMPLE_RATES : TTS_SAMPLE_RATES;
if (rates.some((r) => !(r >= 0.25 && r <= 4))) throw new Error("rates must be between 0.25 and 4");

async function cardFromFile(path: string) {
  const [headline, ...body] = (await readFile(path, "utf8")).trim().split("\n");
  return { id: null, headline: headline!, neutral: body.join(" ").trim() };
}

const volumeGainDb = values.gain ? Number(values.gain) : hindi ? TTS_HINDI_GAIN_DB : undefined;

const database = createDb(databaseUrl());
try {
  const db = database.db;
  const columns = { id: events.id, headline: events.headline, neutral: events.neutral };
  const [card] = values.text
    ? [await cardFromFile(values.text)]
    : values.event
    ? await db.select(columns).from(events).where(eq(events.id, values.event))
    : await db
        .select(columns)
        .from(events)
        .where(and(eq(events.status, "published"), sql`${events.neutral} ~ '[0-9]'`))
        .orderBy(desc(events.firstSeenAt))
        .limit(1);
  if (!card?.neutral) throw new Error("no card found");

  const part = values.headline ? "headline" : "card";
  const markup = markupFor(part, card);
  const outDir = resolve(process.cwd(), values.out!);
  await mkdir(outDir, { recursive: true });
  await writeFile(resolve(outDir, "card.txt"), `${card.headline}\n\n${card.neutral}\n\n--- spoken as ---\n\n${markup}\n`);
  console.log(`card ${card.id ?? values.text}\n${markup}\n`);

  const synthesize = googleSynthesize(serviceAccount);
  for (const name of voices) {
    for (const speakingRate of rates) {
      const mp3 = await synthesizeLogged(db, synthesize, { markup, voice: { name, speakingRate, volumeGainDb }, eventId: card.id, part });
      const file = resolve(outDir, `${name.replace(/^.*-Chirp3-HD-/, "")}-${speakingRate}.mp3`);
      await writeFile(file, withEndGap(mp3));
      console.log(file);
    }
  }
  console.log(`\nSet TTS_VOICE and TTS_SPEAKING_RATE in packages/shared/src/config.ts to the one you like.`);
} finally {
  await database.close();
}
