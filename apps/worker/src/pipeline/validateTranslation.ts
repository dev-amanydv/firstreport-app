import { TRANSLATION_HEADLINE_MAX_WORDS, TRANSLATION_MIN_SCRIPT_SHARE, type TargetLang } from "@fr/shared";
import type { Translation, TranslationSource } from "../prompts/translate.js";
import { numbersIn, wordCount } from "./validateCard.js";

const SCRIPT: Record<TargetLang, { letters: RegExp; zero: number; units: Record<string, string> }> = {
  hi: {
    letters: /\p{Script=Devanagari}/gu,
    zero: 0x0966, // ०
    units: { crore: "करोड़", lakh: "लाख", million: "मिलियन", billion: "बिलियन", trillion: "ट्रिलियन" },
  },
};

// How outlets shorten the units: "Rs 4cr", "$2.5bn".
const SHORT: Record<string, string> = { crore: "crs?", lakh: "(?:lacs?|lk)", million: "mn", billion: "bn", trillion: "(?:trn|tn)" };

// "१,२०,०००" → "1,20,000"
export function asciiDigits(lang: TargetLang, text: string) {
  const { zero } = SCRIPT[lang];
  return text.replace(/\p{Nd}/gu, (digit) => {
    const value = digit.codePointAt(0)! - zero;
    return value >= 0 && value <= 9 ? String(value) : digit;
  });
}

export function scriptShare(lang: TargetLang, text: string) {
  const own = text.match(SCRIPT[lang].letters)?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  return own + latin ? own / (own + latin) : 0;
}

// Names take endings in Hindi (सेना → सेनाओं), so each word is looked for without its final vowel signs.
export function nameAppears(name: string, text: string) {
  const haystack = text.normalize("NFC");
  return name
    .normalize("NFC")
    .split(/\s+/)
    .map((word) => word.replace(/[\u0900-\u0903\u093e-\u094d]+$/u, ""))
    .filter(Boolean)
    .every((stem) => haystack.includes(stem));
}

export function validateTranslation(lang: TargetLang, source: TranslationSource, translation: Translation) {
  const errors: string[] = [];
  const english = `${source.headline ?? ""}\n${source.text}`;
  const text = asciiDigits(lang, translation.text);
  const all = `${asciiDigits(lang, translation.headline ?? "")}\n${text}`;

  const words = wordCount(translation.text);
  if (words > source.maxWords) errors.push(`"text" has ${words} words; the limit is ${source.maxWords}`);
  const headlineWords = wordCount(translation.headline ?? "");
  if (headlineWords > TRANSLATION_HEADLINE_MAX_WORDS) {
    errors.push(`"headline" has ${headlineWords} words; the limit is ${TRANSLATION_HEADLINE_MAX_WORDS}`);
  }

  for (const [field, value] of [["headline", translation.headline], ["text", translation.text]] as const) {
    if (value !== null && scriptShare(lang, value) < TRANSLATION_MIN_SCRIPT_SHARE) errors.push(`"${field}" is not written in the right script`);
  }

  const known = new Set(numbersIn(english));
  const used = new Set(numbersIn(text));
  const missing = [...new Set(numbersIn(source.text))].filter((number) => !used.has(number));
  const added = [...new Set(numbersIn(all))].filter((number) => !known.has(number));
  if (missing.length) errors.push(`"text" leaves out these numbers: ${missing.join(", ")}`);
  if (added.length) errors.push(`these numbers are not in the English: ${added.join(", ")}`);

  for (const [unit, translated] of Object.entries(SCRIPT[lang].units)) {
    // "Rs 6,000-crore" and "Rs 4cr" too.
    const inEnglish = new RegExp(`\\d[\\s-]*(?:${unit}|${SHORT[unit]}\\b)`, "i").test(english);
    const inTranslation = new RegExp(`\\d\\s*${translated.normalize("NFC")}`).test(all.normalize("NFC"));
    if (inEnglish !== inTranslation) errors.push(inEnglish ? `"${unit}" must be written as ${translated}` : `${translated} is not a unit in the English`);
  }

  for (const name of source.names) {
    const form = source.knownNames[name] ?? translation.newNames[name];
    if (!form) errors.push(`"names" has no entry for ${name}`);
    else if (!nameAppears(form, all)) errors.push(`${name} must appear in the text as ${form}`);
  }

  return errors;
}
