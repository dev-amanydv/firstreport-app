import type { FastifyInstance } from "fastify";
import type { Db } from "@fr/db";
import { adsEnabled, adStatsRequestSchema, PUBLIC_CACHE_SECONDS } from "@fr/shared";
import { activeAds, recordAdStats } from "./queries.js";

// House ads: the list is the same for everyone and cacheable; the counts the phone sends are plain totals.
export async function adRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get("/ads", async (_request, reply) => {
    reply.header("Cache-Control", `public, s-maxage=${PUBLIC_CACHE_SECONDS}`);
    return { ads: adsEnabled() ? await activeAds(db) : [] };
  });

  app.post("/ads/stats", async (request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const body = adStatsRequestSchema.parse(request.body);
    if (adsEnabled()) await recordAdStats(db, body);
    return reply.code(204).send();
  });
}
