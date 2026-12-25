import { LANGUAGES, type Lang } from "@fr/shared";
import { hi } from "./hi";

// The app's language and its words. No React Native here, so the logic in src/lib stays testable in Node;
// storage and hooks are in src/language.ts.
export type { Lang };
export type Words = keyof typeof hi;

let lang: Lang = "en";
export const getLang = () => lang;
export const setCurrentLang = (next: Lang) => {
  lang = next;
};

// Call it while rendering, never in a module-level constant: those are read once and would keep the old language.
export function t(words: Words, values: Record<string, string | number> = {}) {
  const text: string = lang === "hi" ? hi[words] : words;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
}

export const parseLang = (raw: string | null): Lang | null => LANGUAGES.find((known) => known === raw) ?? null;

// Whether a text needs Devanagari type; an English card among Hindi ones keeps its own.
export const isDevanagari = (text: string) => /[\u0900-\u097F]/.test(text);

// Devanagari needs room for the marks above and below each line.
const HINDI_LINE_HEIGHT = 1.45;
export const hindiLineHeight = (fontSize: number, lineHeight = 0) => Math.max(lineHeight, Math.ceil(fontSize * HINDI_LINE_HEIGHT));

type AskInput = { chosen: Lang | null; hasReadBefore: boolean; offered: readonly Lang[] | undefined; asked: boolean };

// Who is asked, once: a new reader on the first-launch screen, one who already uses the app with a small sheet.
// Nobody while the server offers only English or has not answered yet.
export function languageAsk({ chosen, hasReadBefore, offered, asked }: AskInput): "screen" | "sheet" | null {
  if (chosen || asked || !offered?.includes("hi")) return null;
  return hasReadBefore ? "sheet" : "screen";
}

// The phone's language decides only which option comes first.
export const languageOrder = (locale: string): Lang[] => (/^hi\b/i.test(locale) ? ["hi", "en"] : ["en", "hi"]);
