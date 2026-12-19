import type { FastifyInstance, FastifyRequest } from "fastify";
import { eq, pushDevices, sessions, sql, type Db } from "@fr/db";
import { pushDeviceDeleteSchema, pushDeviceSchema } from "@fr/shared";
import { bearer, hashToken } from "../auth/routes.js";

// Push notifications: the phone registers its Expo push token and choices here. Readers need no account, so
// these routes work signed out; a valid session only links the device to its user. Per-device answers, never cached.
export async function pushRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.addHook("onSend", async (_request, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });

  // A missing, unknown or signed-out token means "no user": the device keeps getting pushes either way.
  async function userIdOf(request: FastifyRequest) {
    const token = bearer(request);
    if (!token) return null;
    const [row] = await db.select({ userId: sessions.userId }).from(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    return row?.userId ?? null;
  }

  // Sent at every launch and on every change of choices or session, so user_id follows sign-in and sign-out.
  app.put("/push/device", async (request, reply) => {
    const device = pushDeviceSchema.parse(request.body);
    const userId = await userIdOf(request);
    const fields = {
      platform: device.platform,
      userId,
      breaking: device.breaking,
      quiz: device.quiz,
      appVersion: device.appVersion ?? null,
      lastSeenAt: sql`now()`,
    };
    await db
      .insert(pushDevices)
      .values({ token: device.token, ...fields })
      .onConflictDoUpdate({ target: pushDevices.token, set: fields });
    return reply.code(204).send();
  });

  // Turning notifications off forgets the token entirely.
  app.delete("/push/device", async (request, reply) => {
    const { token } = pushDeviceDeleteSchema.parse(request.body);
    await db.delete(pushDevices).where(eq(pushDevices.token, token));
    return reply.code(204).send();
  });
}
