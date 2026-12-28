import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Db } from "@fr/db";
import {
  adsEnabled,
  CATEGORY_LABELS,
  categorySchema,
  FEED_PAGE_DEFAULT,
  FEED_PAGE_MAX,
  feedScopeSchema,
  langSchema,
  MIN_APP_VERSION,
  perspectivesEnabled,
  placeById,
  placeIdSchema,
  PUBLIC_CACHE_SECONDS,
  SEARCH_LIMIT_DEFAULT,
  SEARCH_LIMIT_MAX,
  SEARCH_QUERY_MAX,
  SEARCH_QUERY_MIN,
  SHOW_AI_LABEL,
  translateLanguages,
  ttsSwitchedOn,
} from "@fr/shared";
import { activeReleases } from "../updates/queries.js";
import { decodeCursor, eventCard, explore, feed, latestQuiz, search, summary, timeline, tour } from "./queries.js";

const langQuery = z.object({ lang: langSchema.optional() });
// translated=1 leaves out cards that would come in English (driving mode in Hindi).
// place moves that city's and state's cards up; scope=local keeps only the state's.
const feedQuery = langQuery.extend({
  translated: z.literal("1").optional(),
  place: placeIdSchema.optional(),
  scope: feedScopeSchema.optional(),
  category: categorySchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(FEED_PAGE_MAX).default(FEED_PAGE_DEFAULT),
});
const idParams = z.object({ id: z.uuid() });
const summaryQuery = langQuery.extend({ asOf: z.uuid() });
const searchQuery = langQuery.extend({
  q: z.string().trim().min(SEARCH_QUERY_MIN).max(SEARCH_QUERY_MAX),
  limit: z.coerce.number().int().min(1).max(SEARCH_LIMIT_MAX).default(SEARCH_LIMIT_DEFAULT),
});

// Read-only and cacheable, so Cloudflare can absorb traffic.
export async function publicRoutes(app: FastifyInstance, { db, ttsAvailable = false }: { db: Db; ttsAvailable?: boolean }) {
  app.addHook("onSend", async (_request, reply) => {
    reply.header("Cache-Control", `public, s-maxage=${PUBLIC_CACHE_SECONDS}`);
  });

  app.get("/feed", async (request, reply) => {
    const query = feedQuery.parse(request.query);
    const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    if (cursor === null) return reply.code(400).send({ error: "invalid cursor" });
    if (query.scope && !query.place) return reply.code(400).send({ error: "scope needs a place" });
    const place = placeById(query.place) ?? undefined;
    return feed(db, { category: query.category, cursor, limit: query.limit, lang: query.lang, place, localScope: query.scope === "local", translatedOnly: query.translated === "1" });
  });

  app.get("/events/:id", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { lang } = langQuery.parse(request.query);
    const result = await eventCard(db, id, lang);
    if (!result) return reply.code(404).send({ error: "not found" });
    if ("mergedIntoId" in result) return reply.redirect(`/v1/events/${result.mergedIntoId}${lang ? `?lang=${lang}` : ""}`, 301);
    return result.card;
  });

  app.get("/stories/:id/timeline", async (request) => {
    const { id } = idParams.parse(request.params);
    return { items: await timeline(db, id, langQuery.parse(request.query).lang) };
  });

  app.get("/stories/:id/summary", async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const { asOf, lang } = summaryQuery.parse(request.query);
    return (await summary(db, id, asOf, lang)) ?? reply.code(404).send({ error: "not found" });
  });

  app.get("/explore", async (request) => explore(db, langQuery.parse(request.query).lang));

  // The same tour for everyone, so it caches like the rest; 404 when no Story qualifies.
  app.get("/tour", async (request, reply) => (await tour(db, langQuery.parse(request.query).lang)) ?? reply.code(404).send({ error: "not found" }));

  // The same quiz for everyone, answers included (scores stay on the phone); 404 when none was written.
  app.get("/quiz/today", async (_request, reply) => (await latestQuiz(db)) ?? reply.code(404).send({ error: "not found" }));

  app.get("/search", async (request) => {
    const { q, limit, lang } = searchQuery.parse(request.query);
    return search(db, q, limit, lang);
  });

  app.get("/categories", async () => ({
    items: Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ id, label })),
  }));

  // Perspective keys are left out while perspectives are disabled, so the app shows nothing about them.
  // tts: whether the app shows the read-aloud speaker at all. ads: whether it fetches /v1/ads.
  // local: the feed takes a place, so the app offers local news (an older server would ignore it).
  // updates: the newest app version per store; left out until one is announced.
  app.get("/config", async () => {
    const tts = ttsAvailable && ttsSwitchedOn();
    const ads = adsEnabled();
    const translated = translateLanguages();
    const languages = translated.length ? { languages: ["en" as const, ...translated] } : {};
    const releases = await activeReleases(db);
    const updates = Object.keys(releases).length ? { updates: releases } : {};
    return perspectivesEnabled()
      ? { showAiLabel: SHOW_AI_LABEL, perspectives: true, minAppVersion: MIN_APP_VERSION, tts, ads, local: true, ...languages, ...updates }
      : { minAppVersion: MIN_APP_VERSION, tts, ads, local: true, ...languages, ...updates };
  });
}
