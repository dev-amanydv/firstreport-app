import type { FastifyInstance } from "fastify";
import { PUSH_TEST_POLL_MS, PUSH_TEST_QUEUE, PUSH_TEST_WAIT_MS, pushTestSchema } from "@fr/shared";
import { waitForJob, type JobReader } from "../jobs.js";
import type { Queue } from "../server.js";
import { checkBasicAuth, type AdminCredentials } from "./auth.js";

// POST /admin/api/push-test: sends a test notification, for trying pushes from a terminal. Not linked from any
// page. Admin basic auth; JSON only, because a cross-site page cannot post JSON without a CORS preflight this API
// never grants (so the admin's Origin check is not needed here). The worker sends it (pushes only ever leave from
// the worker); this waits up to PUSH_TEST_WAIT_MS for its answer, then gives the job id.
export async function pushTestRoutes(app: FastifyInstance, { queue, credentials }: { queue: Queue & JobReader; credentials: AdminCredentials }) {
  app.addHook("onRequest", checkBasicAuth(credentials));
  app.addHook("onSend", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
  });

  app.post("/api/push-test", async (request, reply) => {
    if (!request.headers["content-type"]?.startsWith("application/json")) return reply.code(415).send({ error: "send JSON" });
    const parsed = pushTestSchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues.map((i) => i.message).join("; ") });

    const id = (await queue.send(PUSH_TEST_QUEUE, parsed.data)) as string | null;
    if (!id) return reply.code(503).send({ error: "could not queue the push" });
    if (!queue.getJobById) return reply.code(202).send({ queued: id });

    const job = await waitForJob(queue, PUSH_TEST_QUEUE, id, { waitMs: PUSH_TEST_WAIT_MS, pollMs: PUSH_TEST_POLL_MS });
    if (job?.ok) return reply.send(job.output);
    if (job) return reply.code(502).send({ error: "the worker failed to send it", detail: job.output });
    return reply.code(202).send({ queued: id, note: "the worker has not sent it yet: is it running?" });
  });
}
