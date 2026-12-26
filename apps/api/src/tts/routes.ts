import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq, events, eventTranslations, type Db } from "@fr/db";
import { langSchema, PUBLIC_CACHE_SECONDS, ttsSwitchedOn } from "@fr/shared";
import { translationJoin } from "../public/queries.js";
import type { TtsClients } from "./clients.js";
import { audioFor, TtsCapReached } from "./generate.js";
import { currentAudioHash, currentHeadlineAudioHash } from "./speech.js";

const idParams = z.object({ id: z.uuid() });
const audioQuery = z.object({ part: z.enum(["card", "headline"]).default("card"), lang: langSchema.default("en") });

// Read aloud: GET /v1/events/:id/audio → { url } of the card's MP3 in R2, voicing it first if no one has yet.
// ?part=headline is driving mode's clip: the headline alone.
// ?lang=hi speaks the Hindi translation; 404 while the card has none.
// Its own plugin, so a 503 can say no-store while a found URL caches like the other public answers.
export async function audioRoutes(app: FastifyInstance, { db, tts }: { db: Db; tts: TtsClients | null }) {
  app.get("/events/:id/audio", async (request, reply) => {
    const unavailable = (error: string) => reply.header("Cache-Control", "no-store").code(503).send({ error });
    if (!tts || !ttsSwitchedOn()) return unavailable("tts_off");

    const { id } = idParams.parse(request.params);
    const { part, lang } = audioQuery.parse(request.query);
    const [row] = await db
      .select({
        id: events.id,
        status: events.status,
        mergedIntoId: events.mergedIntoId,
        headline: events.headline,
        neutral: events.neutral,
        audioUrl: events.audioUrl,
        audioTextHash: events.audioTextHash,
        headlineAudioUrl: events.headlineAudioUrl,
        headlineAudioHash: events.headlineAudioHash,
        translated: eventTranslations,
      })
      .from(events)
      .leftJoin(eventTranslations, translationJoin(lang))
      .where(eq(events.id, id));
    if (row?.status === "merged" && row.mergedIntoId) {
      const query = new URLSearchParams({ ...(part === "headline" ? { part } : {}), ...(lang === "en" ? {} : { lang }) }).toString();
      return reply.redirect(`/v1/events/${row.mergedIntoId}/audio${query ? `?${query}` : ""}`, 301);
    }
    const said =
      lang === "en" ? row && { ...row, audioHash: row.audioTextHash } : row?.translated && { ...row.translated, id: row.id };
    if (!said || row?.status !== "published" || !said.neutral || (part === "headline" && !said.headline)) {
      return reply.header("Cache-Control", "no-store").code(404).send({ error: "not found" });
    }

    const cacheable = () => reply.header("Cache-Control", `public, s-maxage=${PUBLIC_CACHE_SECONDS}`);
    const stored =
      part === "headline"
        ? said.headlineAudioHash === currentHeadlineAudioHash(said, lang) && said.headlineAudioUrl
        : said.audioHash === currentAudioHash(said, lang) && said.audioUrl;
    if (stored) return cacheable().send({ url: stored });

    try {
      return cacheable().send({ url: await audioFor(db, tts, said, part, lang) });
    } catch (error) {
      if (error instanceof TtsCapReached) return unavailable("tts_cap");
      request.log.error({ err: error, id }, "text-to-speech failed");
      return unavailable("tts_failed");
    }
  });
}
