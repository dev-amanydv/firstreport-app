import formbody from "@fastify/formbody";
import Fastify from "fastify";
import { ZodError } from "zod";
import type { Db } from "@fr/db";
import { pushTestRoutes } from "./admin/pushTest.js";
import { adminRoutes, type AdminCredentials } from "./admin/routes.js";
import { adRoutes } from "./ads/routes.js";
import { agentRoutes } from "./agent/routes.js";
import type { GoogleVerifier } from "./auth/google.js";
import { authRoutes, avatarRoutes } from "./auth/routes.js";
import type { JobReader } from "./jobs.js";
import { legalRoutes } from "./legal/routes.js";
import { publicRoutes } from "./public/routes.js";
import { pushRoutes } from "./push/routes.js";
import type { R2Put, TtsClients } from "./tts/clients.js";
import { audioRoutes } from "./tts/routes.js";

// The pg-boss subset the admin uses, so tests can pass a fake.
export type Queue = { send(name: string, data: object): Promise<unknown> } & JobReader;

// verifyGoogle is null while GOOGLE_WEB_CLIENT_ID is unset: sign-in then answers 503.
// tts is null while GOOGLE_TTS_CREDENTIALS or an R2_* setting is unset: read aloud is then off.
type ServerOptions = {
  db: Db;
  queue: Queue;
  admin: AdminCredentials | null;
  verifyGoogle?: GoogleVerifier | null;
  tts?: TtsClients | null;
  // The R2 bucket for ad images; null while an R2_* setting is unset (the admin then refuses uploads).
  storage?: R2Put | null;
  // TRANSLATE_AGENT_KEY: opens /agent/* to the hourly translation task; null = those routes do not exist.
  agentKey?: string | null;
  logger?: boolean;
};

export function buildServer({ db, queue, admin, verifyGoogle = null, tts = null, storage = null, agentKey = null, logger = false }: ServerOptions) {
  const app = Fastify({ logger });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) return reply.code(400).send({ error: "invalid request", issues: error.issues });
    app.log.error(error);
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({ error: status < 500 ? (error as Error).message : "internal error" });
  });

  app.register(publicRoutes, { prefix: "/v1", db, ttsAvailable: tts !== null });
  // Read aloud: its own plugin, so its errors are never cached.
  app.register(audioRoutes, { prefix: "/v1", db, tts });
  // House ads: the list caches like the feed; the counts are never cached.
  app.register(adRoutes, { prefix: "/v1", db });
  app.register(legalRoutes);
  // A separate plugin, so the public routes' cache header never reaches per-user answers.
  app.register(authRoutes, { prefix: "/v1", db, verifyGoogle });
  // Push notification devices: per-device, never cached, and open to signed-out readers.
  app.register(pushRoutes, { prefix: "/v1", db });
  // Uploaded profile photos: public, with their own long cache header.
  app.register(avatarRoutes, { prefix: "/v1", db });
  if (agentKey) app.register(agentRoutes, { prefix: "/agent", db, queue, tts, key: agentKey });
  if (admin) {
    app.register(formbody);
    app.register(adminRoutes, { prefix: "/admin", db, queue, credentials: admin, storage });
    // Hidden JSON endpoint for test pushes; its own plugin, outside the admin pages' form Origin check.
    app.register(pushTestRoutes, { prefix: "/admin", queue, credentials: admin });
  } else {
    app.log.warn("ADMIN_USER / ADMIN_PASSWORD not set: admin pages disabled");
  }
  return app;
}
