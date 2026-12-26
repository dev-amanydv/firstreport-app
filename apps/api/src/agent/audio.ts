import { and, articles, eq, events, eventTranslations, gte, sql, type Db } from "@fr/db";
import { AGENT_AUDIO_PER_CALL, AGENT_WINDOW_HOURS, translateLanguages, ttsSwitchedOn, type Lang } from "@fr/shared";
import { translationJoin } from "../public/queries.js";
import type { TtsClients } from "../tts/clients.js";
import { audioFor, TtsCapReached } from "../tts/generate.js";
import { currentHeadlineAudioHash } from "../tts/speech.js";

type Made = { made: number; stopped: "off" | "cap" | "error" | null };

// Voices the headlines of the most-covered national stories before anyone plays them, Hindi then English for each, at
// most AGENT_AUDIO_PER_CALL clips a call. stopped null and made 0 means every one of them has its clips.
export async function premakeHeadlines(db: Db, tts: TtsClients | null): Promise<Made> {
  const [lang] = translateLanguages();
  if (!tts || !ttsSwitchedOn() || !lang) return { made: 0, stopped: "off" };

  const outlets = sql`(select count(distinct ${articles.sourceId}) from ${articles} where ${articles.eventId} = ${events.id})`;
  const rows = await db
    .select({
      id: events.id,
      headline: events.headline,
      neutral: events.neutral,
      hash: events.headlineAudioHash,
      translated: eventTranslations,
    })
    .from(events)
    .innerJoin(eventTranslations, translationJoin(lang))
    .where(
      and(
        eq(events.status, "published"),
        eq(events.localOnly, false),
        gte(events.firstSeenAt, sql`now() - ${AGENT_WINDOW_HOURS}::int * interval '1 hour'`),
      ),
    )
    .orderBy(sql`${outlets} desc`, sql`${events.firstSeenAt} desc`, events.id);

  let made = 0;
  for (const row of rows) {
    const { headline, neutral, headlineAudioHash } = row.translated;
    const versions: { lang: Lang; headline: string | null; neutral: string | null; hash: string | null }[] = [
      { lang, headline, neutral, hash: headlineAudioHash },
      { lang: "en", headline: row.headline, neutral: row.neutral, hash: row.hash },
    ];
    for (const card of versions) {
      if (!card.headline || card.hash === currentHeadlineAudioHash(card, card.lang)) continue;
      if (made >= AGENT_AUDIO_PER_CALL) return { made, stopped: null };
      try {
        await audioFor(db, tts, { id: row.id, headline: card.headline, neutral: card.neutral }, "headline", card.lang, true);
        made++;
      } catch (error) {
        if (error instanceof TtsCapReached) return { made, stopped: "cap" };
        console.warn(`headline clip for ${row.id} failed:`, error instanceof Error ? error.message.slice(0, 200) : error);
        return { made, stopped: "error" };
      }
    }
  }
  return { made, stopped: null };
}
