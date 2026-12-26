import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "@fr/db";
import { AGENT_POLL_MS, AGENT_QUEUE, AGENT_WAIT_MS, agentNextSchema, agentSubmitSchema } from "@fr/shared";
import { same } from "../admin/auth.js";
import { waitForJob } from "../jobs.js";
import type { Queue } from "../server.js";
import type { TtsClients } from "../tts/clients.js";
import { premakeHeadlines } from "./audio.js";

// For the hourly Claude scheduled task that writes Hindi translations. Its own key (TRANSLATE_AGENT_KEY) opens these
// three calls and nothing else; without the key set on the server they do not exist. The worker picks the stories and
// checks the answers (apps/worker/src/agentTranslate.ts).
export async function agentRoutes(app: FastifyInstance, { db, queue, tts, key }: { db: Db; queue: Queue; tts: TtsClients | null; key: string }) {
  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!same(request.headers.authorization ?? "", `Bearer ${key}`)) return reply.code(401).send({ error: "wrong key" });
  });

  async function ask(reply: FastifyReply, data: object) {
    const id = (await queue.send(AGENT_QUEUE, data)) as string | null;
    const job = id && (await waitForJob(queue, AGENT_QUEUE, id, { waitMs: AGENT_WAIT_MS, pollMs: AGENT_POLL_MS }));
    if (!job) return reply.code(503).send({ error: "the worker did not answer" });
    if (!job.ok) {
      app.log.error({ output: job.output }, "agent job failed");
      return reply.code(502).send({ error: "the worker failed" });
    }
    return reply.send(job.output);
  }

  app.post("/translations/next", (request, reply) => ask(reply, { action: "next", ...agentNextSchema.parse(request.body ?? {}) }));
  app.post("/translations", (request, reply) => ask(reply, { action: "submit", ...agentSubmitSchema.parse(request.body) }));

  // One at a time: a second call would pick the same headlines.
  let making: ReturnType<typeof premakeHeadlines> | null = null;
  app.post("/audio", async () => {
    making ??= premakeHeadlines(db, tts).finally(() => {
      making = null;
    });
    return making;
  });
}
