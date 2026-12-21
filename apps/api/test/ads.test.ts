import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adminActions, adStats, ads, eq, sql, todayDate, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { imageInfo } from "../src/ads/image.js";
import { buildServer } from "../src/server.js";
import type { R2Put } from "../src/tts/clients.js";

let database: Database;
let db: Database["db"];
let app: ReturnType<typeof buildServer>;
const queue = { send: vi.fn(async () => null) };
const storage = vi.fn<R2Put>(async (key) => `https://cdn.test/${key}`);

const auth = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
const host = "admin.test";

// The smallest headers imageInfo reads.
function jpeg(width: number, height: number) {
  const app0 = [0xff, 0xe0, 0x00, 0x10, ...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const sof = [0xff, 0xc0, 0x00, 0x11, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return Buffer.from([0xff, 0xd8, ...app0, ...sof, 0xff, 0xd9]);
}
function png(width: number, height: number) {
  const buffer = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write("IHDR", 12, "ascii");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

const form = (fields: Record<string, string> = {}) => ({
  advertiser: "Taxila Business School",
  headline: "PGDM+ Business Analytics, admissions open",
  body: "Highest placement Rs. 38 LPA.",
  ctaLabel: "Apply now",
  ctaUrl: "https://www.taxila.in",
  phone: "84040 40404",
  altText: "Taxila PGDM+ poster",
  startsAt: "",
  endsAt: "",
  weight: "1",
  active: "on",
  imageBase64: jpeg(1081, 1081).toString("base64"),
  ...fields,
});

function adminPost(url: string, fields: Record<string, string>, origin = `https://${host}`) {
  return app.inject({
    method: "POST",
    url,
    headers: { authorization: auth, host, origin, "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(fields).toString(),
  });
}

const msg = (response: { headers: Record<string, unknown> }) => decodeURIComponent(String(response.headers.location).split("msg=")[1] ?? "");

async function addAd(fields: Partial<typeof ads.$inferInsert> = {}) {
  const [row] = await db
    .insert(ads)
    .values({
      advertiser: "Taxila Business School",
      headline: "Admissions open",
      ctaLabel: "Apply now",
      ctaUrl: "https://www.taxila.in",
      imageUrl: "https://cdn.test/a.jpg",
      imageWidth: 1080,
      imageHeight: 1080,
      altText: "poster",
      active: true,
      ...fields,
    })
    .returning();
  return row!;
}

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
  app = buildServer({ db, queue, admin: { user: "admin", password: "secret" }, storage });
});

beforeEach(async () => {
  await db.execute(sql`truncate ad_stats, ads, admin_actions cascade`);
  storage.mockClear();
  vi.stubEnv("ADS_ENABLED", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await app.close();
  await database.close();
});

describe("imageInfo", () => {
  it("reads JPEG and PNG sizes and refuses anything else", () => {
    expect(imageInfo(jpeg(1081, 1350))).toMatchObject({ type: "jpeg", width: 1081, height: 1350 });
    expect(imageInfo(png(1080, 1080))).toMatchObject({ type: "png", contentType: "image/png", width: 1080, height: 1080 });
    expect(imageInfo(Buffer.from("<svg></svg>"))).toBeNull();
    expect(imageInfo(Buffer.from([0xff, 0xd8, 0xff]))).toBeNull();
  });
});

describe("GET /v1/ads", () => {
  it("serves active ads inside their window, cacheable", async () => {
    const live = await addAd();
    await addAd({ active: false });
    await addAd({ endsAt: new Date(Date.now() - 60_000) });
    await addAd({ startsAt: new Date(Date.now() + 3_600_000) });
    await addAd({ imageUrl: null });
    const response = await app.inject({ method: "GET", url: "/v1/ads" });
    expect(response.headers["cache-control"]).toMatch(/^public, s-maxage=/);
    const body = response.json() as { ads: { id: string; imageWidth: number }[] };
    expect(body.ads.map((ad) => ad.id)).toEqual([live.id]);
    expect(body.ads[0]).toMatchObject({ imageWidth: 1080, imageHeight: 1080, phone: null, body: null, weight: 1 });
  });

  it("serves nothing while ADS_ENABLED is off, and config says so", async () => {
    await addAd();
    vi.stubEnv("ADS_ENABLED", "");
    expect((await app.inject({ method: "GET", url: "/v1/ads" })).json()).toEqual({ ads: [] });
    expect((await app.inject({ method: "GET", url: "/v1/config" })).json()).toMatchObject({ ads: false });
    vi.stubEnv("ADS_ENABLED", "true");
    expect((await app.inject({ method: "GET", url: "/v1/config" })).json()).toMatchObject({ ads: true });
  });
});

describe("POST /v1/ads/stats", () => {
  const post = (payload: object) => app.inject({ method: "POST", url: "/v1/ads/stats", payload });

  it("adds the counts to today's totals and is never cached", async () => {
    const ad = await addAd();
    const first = await post({ items: [{ adId: ad.id, views: 2, taps: 1 }] });
    expect(first.statusCode).toBe(204);
    expect(first.headers["cache-control"]).toBe("private, no-store");
    await post({ items: [{ adId: ad.id, views: 3, taps: 0 }, { adId: crypto.randomUUID(), views: 5, taps: 5 }] });
    const rows = await db.select().from(adStats);
    expect(rows).toEqual([{ adId: ad.id, day: todayDate(), views: 5, taps: 1 }]);
  });

  it("refuses counts over the caps", async () => {
    const ad = await addAd();
    expect((await post({ items: [{ adId: ad.id, views: 10_000, taps: 0 }] })).statusCode).toBe(400);
    expect((await post({ items: [] })).statusCode).toBe(400);
  });
});

describe("admin ads", () => {
  it("creates an ad, stores the image in R2 and logs the action", async () => {
    const response = await adminPost("/admin/ads", form());
    expect(response.statusCode).toBe(303);
    const [row] = await db.select().from(ads);
    expect(row).toMatchObject({ headline: "PGDM+ Business Analytics, admissions open", imageWidth: 1081, imageHeight: 1081, active: true, phone: "84040 40404" });
    expect(row!.imageUrl).toMatch(new RegExp(`^https://cdn\\.test/ads/${row!.id}/[0-9a-f]{16}\\.jpg$`));
    expect(storage.mock.calls[0]![2]).toBe("image/jpeg");
    expect(await db.select({ action: adminActions.action }).from(adminActions)).toEqual([{ action: "ad_create" }]);
  });

  it("refuses a long headline, a non-https link, a missing or wrong image", async () => {
    expect(msg(await adminPost("/admin/ads", form({ headline: "one two three four five six seven eight nine" })))).toMatch(/at most 8 words/);
    expect(msg(await adminPost("/admin/ads", form({ ctaUrl: "javascript:alert(1)" })))).toMatch(/https/);
    expect(msg(await adminPost("/admin/ads", form({ imageBase64: "" })))).toMatch(/Choose an image/);
    expect(msg(await adminPost("/admin/ads", form({ imageBase64: Buffer.from("<svg/>").toString("base64") })))).toMatch(/JPEG, PNG or WebP/);
    expect(await db.select().from(ads)).toHaveLength(0);
  });

  it("edits an ad keeping its image, and stores India-time dates", async () => {
    const ad = await addAd();
    await adminPost(`/admin/ads/${ad.id}`, form({ headline: "New headline", imageBase64: "", startsAt: "2027-01-01T09:00", active: "" }));
    const [row] = await db.select().from(ads).where(eq(ads.id, ad.id));
    expect(row).toMatchObject({ headline: "New headline", imageUrl: "https://cdn.test/a.jpg", active: false });
    expect(row!.startsAt!.toISOString()).toBe("2027-01-01T03:30:00.000Z");
    expect(storage).not.toHaveBeenCalled();
  });

  it("pauses and activates, and refuses cross-site posts", async () => {
    const ad = await addAd();
    await adminPost(`/admin/ads/${ad.id}/toggle`, {});
    expect((await db.select().from(ads))[0]!.active).toBe(false);
    expect((await adminPost(`/admin/ads/${ad.id}/toggle`, {}, "https://evil.test")).statusCode).toBe(403);
    expect((await db.select().from(ads))[0]!.active).toBe(false);
  });

  it("lists ads with their counts", async () => {
    const ad = await addAd();
    await db.insert(adStats).values({ adId: ad.id, day: todayDate(), views: 200, taps: 5 });
    const page = await app.inject({ method: "GET", url: "/admin/ads", headers: { authorization: auth, host } });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("200 / 5 / 2.5%");
  });
});
