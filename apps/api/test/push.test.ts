import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { pushDevices, sql, users, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import type { GoogleVerifier } from "../src/auth/google.js";
import { buildServer } from "../src/server.js";

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
const queue = { send: vi.fn(async () => null) };
const verifyGoogle: GoogleVerifier = async (idToken) => ({ sub: idToken, email: `${idToken}@example.com`, name: idToken, pictureUrl: null });

const TOKEN = "ExponentPushToken[abcDEF123456789xyz]";
const device = (fields: Record<string, unknown> = {}) => ({ token: TOKEN, platform: "android", appVersion: "1.0.0", breaking: true, quiz: true, ...fields });
const put = (payload: object, headers: Record<string, string> = {}) =>
  app.inject({ method: "PUT", url: "/v1/push/device", payload, headers });

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue, admin: null, verifyGoogle });
});

beforeEach(async () => {
  await db.execute(sql`truncate push_tickets, push_devices, sessions, users cascade`);
});

afterAll(async () => {
  await app.close();
  await database.close();
});

async function signIn(name: string) {
  return (await app.inject({ method: "POST", url: "/v1/auth/google", payload: { idToken: name } })).json() as { token: string; user: { id: string } };
}

describe("PUT /v1/push/device", () => {
  it("registers a signed-out phone and is never cached", async () => {
    const response = await put(device());
    expect(response.statusCode).toBe(204);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const [row] = await db.select().from(pushDevices);
    expect(row).toMatchObject({ token: TOKEN, platform: "android", userId: null, breaking: true, quiz: true, appVersion: "1.0.0" });
  });

  it("updates the same token in place when the choices change", async () => {
    await put(device());
    await put(device({ breaking: false }));
    const rows = await db.select().from(pushDevices);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ breaking: false, quiz: true });
  });

  it("links the device to the signed-in reader, and unlinks it after sign-out", async () => {
    const { token, user } = await signIn("reader");
    await put(device(), { authorization: `Bearer ${token}` });
    expect((await db.select().from(pushDevices))[0]!.userId).toBe(user.id);

    await put(device());
    expect((await db.select().from(pushDevices))[0]!.userId).toBeNull();
  });

  it("keeps the device but links no one when the session token is unknown", async () => {
    const response = await put(device(), { authorization: "Bearer nope" });
    expect(response.statusCode).toBe(204);
    expect((await db.select().from(pushDevices))[0]!.userId).toBeNull();
  });

  it("rejects a token that is not an Expo push token", async () => {
    expect((await put(device({ token: "fcm-raw-token" }))).statusCode).toBe(400);
    expect((await put(device({ platform: "web" }))).statusCode).toBe(400);
    expect(await db.select().from(pushDevices)).toHaveLength(0);
  });

  it("keeps the device when its account is deleted, unlinked", async () => {
    const { token } = await signIn("leaving");
    await put(device(), { authorization: `Bearer ${token}` });
    await app.inject({ method: "DELETE", url: "/v1/account", headers: { authorization: `Bearer ${token}` } });
    expect(await db.select().from(users)).toHaveLength(0);
    expect((await db.select().from(pushDevices))[0]!.userId).toBeNull();
  });
});

describe("DELETE /v1/push/device", () => {
  it("forgets the token", async () => {
    await put(device());
    const response = await app.inject({ method: "DELETE", url: "/v1/push/device", payload: { token: TOKEN } });
    expect(response.statusCode).toBe(204);
    expect(await db.select().from(pushDevices)).toHaveLength(0);
  });
});
