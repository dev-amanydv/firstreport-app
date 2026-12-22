import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { eq, sessions, sql, userAvatars, users, type Db } from "@fr/db";
import {
  AVATAR_CACHE_SECONDS,
  AVATAR_MAX_BYTES,
  avatarUploadSchema,
  googleSignInRequestSchema,
  langSchema,
  saveRequestSchema,
  SESSION_TOKEN_BYTES,
  updateProfileSchema,
  type User,
} from "@fr/shared";
import { z } from "zod";
import type { GoogleVerifier } from "./google.js";
import { addSaved, removeSaved, savedList } from "./saved.js";

const savedQuery = z.object({ lang: langSchema.optional() });

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function bearer(request: FastifyRequest) {
  const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? "");
  return match?.[1] ?? null;
}

type UserRow = typeof users.$inferSelect;

// An uploaded photo's address, versioned by its upload time so a new one is never hidden by a cache.
export const avatarPath = (userId: string, updatedAt: Date) => `/v1/avatars/${userId}/${updatedAt.getTime()}.jpg`;

// The reader's own name and photo choice win over Google's.
function publicUser(row: UserRow): User {
  const pictureUrl =
    row.pictureChoice === "custom" && row.avatarUpdatedAt
      ? avatarPath(row.id, row.avatarUpdatedAt)
      : row.pictureChoice === "none"
        ? null
        : row.pictureUrl;
  return {
    id: row.id,
    email: row.email,
    name: row.displayName ?? row.name,
    pictureUrl,
    pictureSource: row.pictureChoice,
    googleName: row.name,
    googlePictureUrl: row.pictureUrl,
  };
}

// JPEG files start with FF D8 FF.
const isJpeg = (bytes: Buffer) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

// Optional sign-in. Per-user answers, so nothing here may ever be cached by Cloudflare.
export async function authRoutes(app: FastifyInstance, { db, verifyGoogle }: { db: Db; verifyGoogle: GoogleVerifier | null }) {
  app.addHook("onSend", async (_request, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });

  async function sessionUser(request: FastifyRequest) {
    const token = bearer(request);
    if (!token) return null;
    const [row] = await db
      .update(sessions)
      .set({ lastUsedAt: sql`now()` })
      .where(eq(sessions.tokenHash, hashToken(token)))
      .returning({ id: sessions.id, userId: sessions.userId });
    if (!row) return null;
    const [user] = await db.select().from(users).where(eq(users.id, row.userId));
    return user ? { sessionId: row.id, user } : null;
  }

  app.post("/auth/google", async (request, reply) => {
    if (!verifyGoogle) return reply.code(503).send({ error: "sign-in not configured" });
    const { idToken } = googleSignInRequestSchema.parse(request.body);
    const profile = await verifyGoogle(idToken);
    if (!profile) return reply.code(401).send({ error: "invalid token" });

    const [user] = await db
      .insert(users)
      .values({ googleSub: profile.sub, email: profile.email, name: profile.name, pictureUrl: profile.pictureUrl })
      .onConflictDoUpdate({
        target: users.googleSub,
        set: { email: profile.email, name: profile.name, pictureUrl: profile.pictureUrl, lastLoginAt: sql`now()` },
      })
      .returning();
    const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
    await db.insert(sessions).values({ userId: user!.id, tokenHash: hashToken(token) });
    return { token, user: publicUser(user!) };
  });

  app.get("/me", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    return publicUser(session.user);
  });

  // Edit profile: the display name (null goes back to Google's) and Google's photo or none.
  app.patch("/me", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    const patch = updateProfileSchema.parse(request.body ?? {});
    const set: Partial<typeof users.$inferInsert> = {};
    if (patch.name !== undefined) set.displayName = patch.name;
    if (patch.picture) set.pictureChoice = patch.picture;
    if (!Object.keys(set).length) return publicUser(session.user);
    const [user] = await db.update(users).set(set).where(eq(users.id, session.user.id)).returning();
    // An uploaded photo is not kept once the reader moves away from it.
    if (patch.picture) await db.delete(userAvatars).where(eq(userAvatars.userId, session.user.id));
    return publicUser(user!);
  });

  // An uploaded photo, already cropped square and resized by the phone. The server only checks it is a
  // small JPEG; it is served back only as image/jpeg, with nosniff.
  app.put("/me/avatar", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    const { jpegBase64 } = avatarUploadSchema.parse(request.body);
    const image = Buffer.from(jpegBase64, "base64");
    if (!isJpeg(image)) return reply.code(400).send({ error: "not a JPEG" });
    if (image.length > AVATAR_MAX_BYTES) return reply.code(413).send({ error: "photo too large" });
    const user = await db.transaction(async (tx) => {
      await tx
        .insert(userAvatars)
        .values({ userId: session.user.id, image })
        .onConflictDoUpdate({ target: userAvatars.userId, set: { image } });
      const [row] = await tx
        .update(users)
        .set({ pictureChoice: "custom", avatarUpdatedAt: sql`now()` })
        .where(eq(users.id, session.user.id))
        .returning();
      return row!;
    });
    return publicUser(user);
  });

  app.post("/auth/signout", async (request, reply) => {
    const token = bearer(request);
    if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    return reply.code(204).send();
  });

  // Store policy: an account can be deleted from inside the app. Sessions go with it (cascade).
  app.delete("/account", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    await db.delete(users).where(eq(users.id, session.user.id));
    return reply.code(204).send();
  });

  // Saved stories. The phone keeps its own copy and calls these once signed in (see apps/mobile/src/saved.ts).
  app.get("/saved", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    return savedList(db, session.user.id, savedQuery.parse(request.query).lang);
  });

  app.post("/saved", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    const { items } = saveRequestSchema.parse(request.body);
    await addSaved(db, session.user.id, items);
    return savedList(db, session.user.id, savedQuery.parse(request.query).lang);
  });

  app.delete("/saved/:eventId", async (request, reply) => {
    const session = await sessionUser(request);
    if (!session) return reply.code(401).send({ error: "not signed in" });
    const { eventId } = z.object({ eventId: z.uuid() }).parse(request.params);
    await removeSaved(db, session.user.id, eventId);
    return reply.code(204).send();
  });
}

// Uploaded profile photos. Public and cached for a long time: the address carries the upload time, so a new
// photo gets a new address, and the user's random id keeps it as private as Google's own photo links.
export async function avatarRoutes(app: FastifyInstance, { db }: { db: Db }) {
  app.get("/avatars/:userId/:version", async (request, reply) => {
    const params = z.object({ userId: z.uuid(), version: z.string().regex(/^\d+\.jpg$/) }).safeParse(request.params);
    if (!params.success) return reply.code(404).header("Cache-Control", "no-store").send({ error: "not found" });
    const [row] = await db
      .select({ image: userAvatars.image, choice: users.pictureChoice, updatedAt: users.avatarUpdatedAt })
      .from(userAvatars)
      .innerJoin(users, eq(users.id, userAvatars.userId))
      .where(eq(userAvatars.userId, params.data.userId));
    const current = row?.choice === "custom" && row.updatedAt && `${row.updatedAt.getTime()}.jpg` === params.data.version;
    if (!current) return reply.code(404).header("Cache-Control", "no-store").send({ error: "not found" });
    return reply
      .type("image/jpeg")
      .header("X-Content-Type-Options", "nosniff")
      .header("Cache-Control", `public, max-age=${AVATAR_CACHE_SECONDS}, immutable`)
      .send(row.image);
  });
}
