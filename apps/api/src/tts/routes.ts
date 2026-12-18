import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq, events, type Db } from "@fr/db";
import { PUBLIC_CACHE_SECONDS, ttsSwitchedOn } from "@fr/shared";
import type { TtsClients } from "./clients.js";
import { audioFor, TtsCapReached } from "./generate.js";
import { currentAudioHash } from "./speech.js";

const idParams = z.object({ id: z.uuid() });

// Read aloud: GET /v1/events/:id/audio → { url } of the card's MP3 in R2, voicing it first if no one has yet.
// Its own plugin, so a 503 can say no-store while a found URL caches like the other public answers.
export async function audioRoutes(app: FastifyInstance, { db, tts }: { db: Db; tts: TtsClients | null }) {
  app.get("/events/:id/audio", async (request, reply) => {
    const unavailable = (error: string) => reply.header("Cache-Control", "no-store").code(503).send({ error });
    if (!tts || !ttsSwitchedOn()) return unavailable("tts_off");

    const { id } = idParams.parse(request.params);
    const [row] = await db
      .select({
        id: events.id,
        status: events.status,
        mergedIntoId: events.mergedIntoId,
        headline: events.headline,
        neutral: events.neutral,
        audioUrl: events.audioUrl,
        audioTextHash: events.audioTextHash,
      })
      .from(events)
      .where(eq(events.id, id));
    if (row?.status === "merged" && row.mergedIntoId) {
      return reply.redirect(`/v1/events/${row.mergedIntoId}/audio`, 301);
    }
    if (!row || row.status !== "published" || !row.neutral) {
      return reply.header("Cache-Control", "no-store").code(404).send({ error: "not found" });
    }

    const cacheable = () => reply.header("Cache-Control", `public, s-maxage=${PUBLIC_CACHE_SECONDS}`);
    if (row.audioUrl && row.audioTextHash === currentAudioHash(row)) return cacheable().send({ url: row.audioUrl });

    try {
      return cacheable().send({ url: await audioFor(db, tts, row) });
    } catch (error) {
      if (error instanceof TtsCapReached) return unavailable("tts_cap");
      request.log.error({ err: error, id }, "text-to-speech failed");
      return unavailable("tts_failed");
    }
  });
}
