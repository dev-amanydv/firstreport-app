import { eq, googleTranslateCalls, gte, sql, startOfToday, type Db } from "@fr/db";
import { dayFraction, GOOGLE_TRANSLATE_DAILY_CHARS, type TargetLang } from "@fr/shared";

const URL = "https://translation.googleapis.com/language/translate/v2";
const TIMEOUT_MS = 10_000;

export type SendToGoogle = (lang: TargetLang, texts: string[]) => Promise<string[]>;

// Cloud Translation (Basic). null while there is no key, which leaves everything to Gemini.
export function googleTranslate(key = process.env.GOOGLE_TRANSLATE_API_KEY): SendToGoogle | null {
  if (!key || key === "REPLACE_ME") return null;
  return async (lang, texts) => {
    const response = await fetch(URL, {
      method: "POST",
      // In a header, not the address, so the key never lands in an error message or a log.
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ q: texts, source: "en", target: lang, format: "text" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Google Translate answered ${response.status}`);
    const body = (await response.json()) as { data?: { translations?: { translatedText?: string }[] } };
    const translated = body.data?.translations?.map((item) => item.translatedText?.trim() ?? "") ?? [];
    if (translated.length !== texts.length || translated.some((text) => !text)) throw new Error("Google Translate left a text out");
    return translated;
  };
}

// Google bills every character sent, as code points, answered or not.
export const billedChars = (texts: string[]) => texts.reduce((sum, text) => sum + [...text].length, 0);

export async function googleCharsToday(db: Db) {
  const [row] = await db
    .select({ chars: sql<number>`coalesce(sum(${googleTranslateCalls.chars}), 0)::int` })
    .from(googleTranslateCalls)
    .where(gte(googleTranslateCalls.createdAt, startOfToday()));
  return row?.chars ?? 0;
}

// The only way to Google Translate. The characters are written down before they are sent and never taken back, so a
// crash, a timeout or an error can only make us stop early, never go past the free allowance. null = no room now.
export async function translateWithinCap(db: Db, send: SendToGoogle, lang: TargetLang, eventId: string, texts: string[], now: Date) {
  const chars = billedChars(texts);
  if ((await googleCharsToday(db)) + chars > GOOGLE_TRANSLATE_DAILY_CHARS * dayFraction(now)) return null;
  const [call] = await db.insert(googleTranslateCalls).values({ eventId, chars, ok: false }).returning({ id: googleTranslateCalls.id });
  const finish = (values: { ok: boolean; error?: string }) => db.update(googleTranslateCalls).set(values).where(eq(googleTranslateCalls.id, call!.id));
  try {
    const translated = await send(lang, texts);
    await finish({ ok: true });
    return translated;
  } catch (error) {
    await finish({ ok: false, error: (error instanceof Error ? error.message : String(error)).slice(0, 500) });
    throw error;
  }
}
