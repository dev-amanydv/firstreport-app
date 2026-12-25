import { createHash } from "node:crypto";
import {
  TTS_HEADLINE_PAUSE,
  TTS_PRONUNCIATIONS,
  TTS_SPEAKING_RATE,
  TTS_SPELLED_ACRONYMS,
  TTS_VOICE,
} from "@fr/shared";

// What a card says when read aloud, as Chirp markup: the headline, a pause, then the card text, with news
// shorthand written out the way an Indian newsreader says it ("₹500 crore" → "500 crore rupees", "per cent").

const UNITS: Record<string, string> = {
  "lakh crore": "lakh crore",
  crore: "crore",
  cr: "crore",
  lakh: "lakh",
  lakhs: "lakh",
  thousand: "thousand",
  million: "million",
  mn: "million",
  billion: "billion",
  bn: "billion",
  trillion: "trillion",
};

const MONTHS: Record<string, string> = {
  jan: "January",
  feb: "February",
  mar: "March",
  apr: "April",
  jun: "June",
  jul: "July",
  aug: "August",
  sep: "September",
  sept: "September",
  oct: "October",
  nov: "November",
  dec: "December",
};

const RUPEES = /(?:₹|\bRs\.?|\bINR)\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(lakh crore|crore|cr|lakhs?|thousand|million|mn|billion|bn|trillion)\b)?/gi;
const MONTH_DAY = /\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s+(\d{1,2})\b/g;
const acronymPattern = (list: readonly string[]) => new RegExp(`\\b(${list.join("|")})(s)?\\b`, "g");
const SPELLED = acronymPattern(TTS_SPELLED_ACRONYMS);

// Letters said one by one: "CBI" → "C B I", "MLAs" → "M L As".
function spell(acronym: string, plural: string | undefined) {
  return acronym.toUpperCase().split("").join(" ") + (plural ? "s" : "");
}

// Hindi cards: the same idea in Hindi words ("₹500 करोड़" → "500 करोड़ रुपये"). Acronyms are left to the hi-IN voice.
const DEVANAGARI = /[\u0900-\u097F]/;
const HINDI_RUPEES = /(?:₹|रु\.)\s?(\d[\d,]*(?:\.\d+)?)((?:\s(?:लाख करोड़|करोड़|लाख|हज़ार|हजार|अरब|मिलियन|बिलियन)(?![\u0900-\u097F]))?)(?:\s(?:रुपये|रुपए))?/g;

function speakableHindi(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(HINDI_RUPEES, "$1$2 रुपये")
    .replace(/(\d)\s?%/g, "$1 प्रतिशत")
    .replace(/(\d)\s?(?:किमी|कि\.मी\.)(?![\u0900-\u097F])/g, "$1 किलोमीटर")
    .replace(/\s*[—–]\s*|\s+-\s+/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speakable(text: string): string {
  if (DEVANAGARI.test(text)) return speakableHindi(text);
  return (
    text
      // Square brackets are Chirp's markup tags; card text must never open one.
      .replace(/\[/g, "(")
      .replace(/\]/g, ")")
      .replace(RUPEES, (_m, amount: string, unit?: string) => {
        const said = unit ? ` ${UNITS[unit.toLowerCase()] ?? unit}` : "";
        return `${amount}${said} rupees`;
      })
      .replace(/(\d)\s?%/g, "$1 per cent")
      .replace(/(\d)\s?(?:kmph|km\/h|km\/hr)\b/gi, "$1 kilometres per hour")
      .replace(/(\d)\s?km\b/gi, "$1 kilometres")
      .replace(/\bvs\.?(?=\s)/gi, "versus")
      .replace(MONTH_DAY, (_m, month: string, day: string) => `${MONTHS[month.toLowerCase()]} ${day}`)
      .replace(SPELLED, (_m, acronym: string, plural?: string) => spell(acronym, plural))
      // A dash between clauses is a breath, not a word.
      .replace(/\s*[—–]\s*|\s+-\s+/g, ", ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

const fullStop = (text: string) => (DEVANAGARI.test(text) ? "।" : ".");

export function spokenMarkup(card: { headline: string | null; neutral: string | null }): string {
  const headline = speakable(card.headline ?? "").replace(/[.!?:;,।]*$/, "");
  const body = speakable(card.neutral ?? "");
  return headline ? `${headline}${fullStop(headline)} ${TTS_HEADLINE_PAUSE} ${body}`.trim() : body;
}

// Driving mode's clip: the headline alone.
export function headlineMarkup(card: { headline: string | null }): string {
  const headline = speakable(card.headline ?? "").replace(/[.!:;,।]*$/, "");
  if (!headline) return "";
  return headline.endsWith("?") ? headline : `${headline}${fullStop(headline)}`;
}

// What a clip says: the whole card, or its headline alone.
export type AudioPart = "card" | "headline";
export const markupFor = (part: AudioPart, card: { headline: string | null; neutral: string | null }) =>
  part === "headline" ? headlineMarkup(card) : spokenMarkup(card);

export type Voice = { name: string; speakingRate: number };
export const DEFAULT_VOICE: Voice = { name: TTS_VOICE, speakingRate: TTS_SPEAKING_RATE };

// Everything that changes the sound is in the hash, so a new voice, rate or pronunciation re-voices a card on
// its next tap under a new file name (no cache purge needed).
export function audioHash(markup: string, voice: Voice = DEFAULT_VOICE): string {
  return createHash("sha256")
    .update(JSON.stringify([voice.name, voice.speakingRate, TTS_PRONUNCIATIONS, markup]))
    .digest("hex")
    .slice(0, 16);
}

// The hash of what the card says now, or null for a card with no text.
export function currentAudioHash(card: { headline: string | null; neutral: string | null }): string | null {
  return card.neutral ? audioHash(spokenMarkup(card)) : null;
}

export function currentHeadlineAudioHash(card: { headline: string | null }): string | null {
  return card.headline ? audioHash(headlineMarkup(card)) : null;
}
