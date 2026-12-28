import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adminActions, appReleases, sql, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { appConfigSchema } from "@fr/shared";
import { buildServer } from "../src/server.js";

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
const auth = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
const host = "admin.test";

const form = (fields: Record<string, string> = {}) => ({
  platform: "android",
  version: "1.1.0",
  minVersion: "",
  url: "https://play.google.com/store/apps/details?id=in.firstreport.app",
  notes: "Hindi audio\nFix: Photos load faster",
  notesHi: "",
  active: "on",
  ...fields,
});

const post = (fields: Record<string, string>, origin = `https://${host}`) =>
  app.inject({
    method: "POST",
    url: "/admin/updates",
    headers: { authorization: auth, host, origin, "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(fields).toString(),
  });
const msg = (response: { headers: Record<string, unknown> }) => decodeURIComponent(String(response.headers.location).split("msg=")[1] ?? "");
const config = async () => appConfigSchema.parse((await app.inject("/v1/config")).json());

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue: { send: vi.fn(async () => null) }, admin: { user: "admin", password: "secret" } });
});
beforeEach(async () => {
  await db.execute(sql`truncate app_releases, admin_actions`);
});
afterAll(async () => {
  await app.close();
  await database.close();
});

describe("app updates", () => {
  it("sends nothing until a version is announced", async () => {
    expect((await app.inject("/v1/config")).json()).not.toHaveProperty("updates");
    await post(form({ active: "" }));
    expect((await config()).updates).toBeUndefined();
  });

  it("announces a version with its notes, and logs it", async () => {
    const saved = await post(form({ notesHi: "हिंदी ऑडियो\nफ़ोटो जल्दी खुलती हैं" }));
    expect(saved.statusCode).toBe(303);
    expect((await config()).updates).toEqual({
      android: {
        version: "1.1.0",
        url: "https://play.google.com/store/apps/details?id=in.firstreport.app",
        notes: [
          { kind: "new", text: "Hindi audio", hi: "हिंदी ऑडियो" },
          { kind: "fix", text: "Photos load faster", hi: "फ़ोटो जल्दी खुलती हैं" },
        ],
      },
    });
    expect(await db.select().from(adminActions)).toMatchObject([{ action: "release_update", note: "android 1.1.0" }]);
  });

  it("keeps one row per store, replaced by the next release", async () => {
    await post(form({ minVersion: "1.0.0" }));
    await post(form({ version: "1.2.0" }));
    await post(form({ platform: "ios", url: "https://apps.apple.com/app/id1" }));
    expect(await db.select().from(appReleases)).toHaveLength(2);
    const { updates } = await config();
    expect(updates?.android).toMatchObject({ version: "1.2.0" });
    expect(updates?.android).not.toHaveProperty("minVersion");
    expect(updates?.ios?.version).toBe("1.1.0");
  });

  it.each([
    ["a minimum above the version on offer", { minVersion: "1.10.0", version: "1.9.0" }, "cannot be newer"],
    ["a version that is not three numbers", { version: "1.1" }, "like 1.2.0"],
    ["a link that is not https", { url: "market://details?id=x" }, "Not saved"],
    ["no notes", { notes: "  \n" }, "what is new"],
    ["Hindi with a line missing", { notesHi: "हिंदी ऑडियो" }, "one line for each"],
    ["a note that is too long", { notes: "x".repeat(91) }, "characters"],
  ])("refuses %s", async (_name, fields, message) => {
    expect(msg(await post(form(fields)))).toContain(message);
    expect(await db.select().from(appReleases)).toHaveLength(0);
  });

  it("escapes notes on the admin page and refuses cross-site posts", async () => {
    await post(form({ notes: "</textarea><script>x</script>" }));
    const page = await app.inject({ url: "/admin/updates", headers: { authorization: auth } });
    expect(page.statusCode).toBe(200);
    expect(page.body).not.toContain("<script>x");
    expect((await post(form(), "https://evil.test")).statusCode).toBe(403);
    expect((await app.inject("/admin/updates")).statusCode).toBe(401);
  });
});
