import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sessions, sql, userAvatars, users, type Database } from "@fr/db";
import { AVATAR_MAX_BYTES, PROFILE_NAME_MAX } from "@fr/shared";
import { openTestDb } from "@fr/db/testing";
import { configuredClientId, type GoogleVerifier } from "../src/auth/google.js";
import { buildServer } from "../src/server.js";

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
const queue = { send: vi.fn(async () => null) };

// The fake Google accepts "good-<sub>" tokens. Only "p" has a Google photo.
const GOOGLE_PHOTO = "https://lh3.example.com/p.jpg";
const verifyGoogle: GoogleVerifier = async (idToken) => {
  const sub = /^good-(.+)$/.exec(idToken)?.[1];
  return sub ? { sub, email: `${sub}@example.com`, name: `Reader ${sub}`, pictureUrl: sub === "p" ? GOOGLE_PHOTO : null } : null;
};

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue, admin: null, verifyGoogle });
});

beforeEach(async () => {
  await db.execute(sql`truncate sessions, users cascade`);
});

afterAll(async () => {
  await app.close();
  await database.close();
});

function signIn(idToken: string) {
  return app.inject({ method: "POST", url: "/v1/auth/google", payload: { idToken } });
}

const withToken = (token: string) => ({ authorization: `Bearer ${token}` });

describe("POST /v1/auth/google", () => {
  it("creates the user and a session, and never stores the raw token", async () => {
    const response = await signIn("good-a");
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const body = response.json();
    expect(body.user).toMatchObject({ email: "a@example.com", name: "Reader a", pictureUrl: null });
    expect(body.token).toEqual(expect.any(String));

    const [session] = await db.select().from(sessions);
    expect(session!.tokenHash).not.toBe(body.token);
  });

  it("signs the same Google account into the same user", async () => {
    const first = (await signIn("good-a")).json();
    const second = (await signIn("good-a")).json();
    expect(second.user.id).toBe(first.user.id);
    expect(await db.select().from(users)).toHaveLength(1);
    expect(await db.select().from(sessions)).toHaveLength(2);
  });

  it("rejects a token Google does not accept", async () => {
    expect((await signIn("forged")).statusCode).toBe(401);
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("rejects a malformed body", async () => {
    const response = await app.inject({ method: "POST", url: "/v1/auth/google", payload: {} });
    expect(response.statusCode).toBe(400);
  });

  it("answers 503 while sign-in is not configured", async () => {
    const unconfigured = buildServer({ db, queue, admin: null });
    expect((await unconfigured.inject({ method: "POST", url: "/v1/auth/google", payload: { idToken: "good-a" } })).statusCode).toBe(503);
    await unconfigured.close();
  });
});

describe("GET /v1/me", () => {
  it("returns the signed-in user", async () => {
    const { token, user } = (await signIn("good-a")).json();
    const response = await app.inject({ method: "GET", url: "/v1/me", headers: withToken(token) });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(user);
  });

  it("answers 401 without a valid token", async () => {
    expect((await app.inject({ method: "GET", url: "/v1/me" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/v1/me", headers: withToken("nope") })).statusCode).toBe(401);
  });
});

describe("sign out and delete", () => {
  it("sign out ends only that session", async () => {
    const one = (await signIn("good-a")).json();
    const two = (await signIn("good-a")).json();
    expect((await app.inject({ method: "POST", url: "/v1/auth/signout", headers: withToken(one.token) })).statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/v1/me", headers: withToken(one.token) })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/v1/me", headers: withToken(two.token) })).statusCode).toBe(200);
  });

  it("deleting the account removes the user and every session", async () => {
    const one = (await signIn("good-a")).json();
    await signIn("good-a");
    await signIn("good-b");
    const response = await app.inject({ method: "DELETE", url: "/v1/account", headers: withToken(one.token) });
    expect(response.statusCode).toBe(204);
    const left = await db.select({ email: users.email }).from(users);
    expect(left).toEqual([{ email: "b@example.com" }]);
    expect(await db.select().from(sessions)).toHaveLength(1);
  });

  it("delete needs a session", async () => {
    expect((await app.inject({ method: "DELETE", url: "/v1/account" })).statusCode).toBe(401);
  });
});

describe("edit profile", () => {
  const patch = (token: string, payload: object) => app.inject({ method: "PATCH", url: "/v1/me", headers: withToken(token), payload });
  // The smallest thing that starts like a JPEG; the server checks no more than that and the size.
  const jpeg = (bytes = 64) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes)]);
  const upload = (token: string, image: Buffer) =>
    app.inject({ method: "PUT", url: "/v1/me/avatar", headers: withToken(token), payload: { jpegBase64: image.toString("base64") } });

  it("renames the account, and a later sign-in keeps the new name", async () => {
    const { token } = (await signIn("good-a")).json();
    const response = await patch(token, { name: "  Asha \n  Rao " });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.json()).toMatchObject({ name: "Asha Rao", googleName: "Reader a" });
    expect((await signIn("good-a")).json().user.name).toBe("Asha Rao");
  });

  it("goes back to the Google name with null", async () => {
    const { token } = (await signIn("good-a")).json();
    await patch(token, { name: "Asha" });
    expect((await patch(token, { name: null })).json().name).toBe("Reader a");
  });

  it("rejects an empty, too long or unknown change", async () => {
    const { token } = (await signIn("good-a")).json();
    expect((await patch(token, { name: "   " })).statusCode).toBe(400);
    expect((await patch(token, { name: "x".repeat(PROFILE_NAME_MAX + 1) })).statusCode).toBe(400);
    expect((await patch(token, { email: "new@example.com" })).statusCode).toBe(400);
    expect((await app.inject({ method: "PATCH", url: "/v1/me", payload: { name: "Asha" } })).statusCode).toBe(401);
  });

  it("uploads a photo, serves it with a long cache, and keeps it across sign-ins", async () => {
    const { token } = (await signIn("good-p")).json();
    const image = jpeg();
    const response = await upload(token, image);
    expect(response.statusCode).toBe(200);
    const user = response.json();
    expect(user.pictureSource).toBe("custom");
    expect(user.pictureUrl).toMatch(/^\/v1\/avatars\/[0-9a-f-]+\/\d+\.jpg$/);
    expect(user.googlePictureUrl).toBe(GOOGLE_PHOTO);

    const served = await app.inject({ method: "GET", url: user.pictureUrl });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/jpeg");
    expect(served.headers["x-content-type-options"]).toBe("nosniff");
    expect(served.headers["cache-control"]).toMatch(/^public, max-age=\d+, immutable$/);
    expect(served.rawPayload.equals(image)).toBe(true);

    expect((await signIn("good-p")).json().user.pictureUrl).toBe(user.pictureUrl);
  });

  it("refuses a file that is not a JPEG or is too large", async () => {
    const { token } = (await signIn("good-a")).json();
    expect((await upload(token, Buffer.from("<svg onload=alert(1)>"))).statusCode).toBe(400);
    expect((await upload(token, jpeg(AVATAR_MAX_BYTES))).statusCode).toBe(413);
    expect(await db.select().from(userAvatars)).toHaveLength(0);
  });

  it("switching to the Google photo or none drops the upload and its address", async () => {
    const { token } = (await signIn("good-p")).json();
    const uploaded = (await upload(token, jpeg())).json();
    const google = (await patch(token, { picture: "google" })).json();
    expect(google).toMatchObject({ pictureSource: "google", pictureUrl: GOOGLE_PHOTO });
    expect((await app.inject({ method: "GET", url: uploaded.pictureUrl })).statusCode).toBe(404);
    expect(await db.select().from(userAvatars)).toHaveLength(0);
    expect((await patch(token, { picture: "none" })).json()).toMatchObject({ pictureSource: "none", pictureUrl: null });
  });

  it("an old photo address stops working after a new upload", async () => {
    const { token } = (await signIn("good-a")).json();
    const first = (await upload(token, jpeg(10))).json();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = (await upload(token, jpeg(20))).json();
    expect(second.pictureUrl).not.toBe(first.pictureUrl);
    expect((await app.inject({ method: "GET", url: first.pictureUrl })).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: second.pictureUrl })).statusCode).toBe(200);
  });

  it("deleting the account deletes the photo", async () => {
    const { token } = (await signIn("good-a")).json();
    await upload(token, jpeg());
    await app.inject({ method: "DELETE", url: "/v1/account", headers: withToken(token) });
    expect(await db.select().from(userAvatars)).toHaveLength(0);
  });
});

describe("caching", () => {
  it("leaves the public feed cacheable", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/feed" });
    expect(response.headers["cache-control"]).toBe("public, s-maxage=60");
  });
});

describe("configuredClientId", () => {
  it("treats an unset or placeholder ID as not configured", () => {
    expect(configuredClientId(undefined)).toBeNull();
    expect(configuredClientId("")).toBeNull();
    expect(configuredClientId("REPLACE_ME")).toBeNull();
    expect(configuredClientId("123.apps.googleusercontent.com")).toBe("123.apps.googleusercontent.com");
  });
});
