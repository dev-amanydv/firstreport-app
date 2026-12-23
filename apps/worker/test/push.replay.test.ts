import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ExpoPushMessage, ExpoPushTicket } from "expo-server-sdk";
import { articles, events, pushDevices, pushSends, pushTickets, sources, sql, stories, type Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { BREAKING_DAILY_MAX, BREAKING_MAJOR_OUTLETS, BREAKING_MIN_OUTLETS } from "@fr/shared";
import { breakingCandidates, breakingGate, notifyBreaking, sendBreakingNow } from "../src/push/breaking.js";
import type { PushClient } from "../src/push/client.js";
import { notifyQuiz } from "../src/push/quiz.js";
import { checkReceipts } from "../src/push/receipts.js";
import { sendTestPush } from "../src/push/test.js";
import { normalize } from "../src/vector.js";

const centroid = normalize(Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)));
let database: Database;
let db: Database["db"];
let counter = 0;

// Today at noon in India, so no test lands in quiet hours.
const noon = (() => {
  const local = new Date(Date.now() + 330 * 60_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 12) - 330 * 60_000);
})();
const minutesBefore = (minutes: number, from = noon) => new Date(from.getTime() - minutes * 60_000);

// A fake Expo client: every token answers ok, except tokens containing "gone" (DeviceNotRegistered).
function fakeClient(receipts: Record<string, { status: "ok" } | { status: "error"; message: string; details: { error: "DeviceNotRegistered" } }> = {}) {
  const sent: ExpoPushMessage[] = [];
  const client = {
    chunkPushNotifications: (messages: ExpoPushMessage[]) => [messages],
    chunkPushNotificationReceiptIds: (ids: string[]) => [ids],
    sendPushNotificationsAsync: vi.fn(async (messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> => {
      sent.push(...messages);
      return messages.map((m) =>
        String(m.to).includes("gone")
          ? { status: "error", message: "not registered", details: { error: "DeviceNotRegistered" } }
          : { status: "ok", id: `ticket-${String(m.to)}` },
      );
    }),
    getPushNotificationReceiptsAsync: vi.fn(async (ids: string[]) => Object.fromEntries(ids.filter((id) => receipts[id]).map((id) => [id, receipts[id]!]))),
  } satisfies PushClient;
  return { client, sent };
}

async function addDevice(name: string, prefs: { breaking?: boolean; quiz?: boolean } = {}) {
  const [row] = await db
    .insert(pushDevices)
    .values({ token: `ExponentPushToken[${name}00000000]`, platform: "android", ...prefs })
    .returning();
  return row!;
}

async function addCard(outlets: number, fields: Partial<typeof events.$inferInsert> = {}) {
  const firstSeenAt = fields.firstSeenAt ?? minutesBefore(20);
  const [event] = await db
    .insert(events)
    .values({
      centroid,
      status: "published",
      headline: `Headline ${++counter}`,
      neutral: "Something happens. More later.",
      category: "national",
      imageUrl: "https://img.test/p.jpg",
      firstSeenAt,
      lastArticleAt: firstSeenAt,
      ...fields,
    })
    .returning();
  for (let i = 0; i < outlets; i++) {
    const [source] = await db.insert(sources).values({ name: `S${++counter}`, domain: `${counter}.test`, rssUrls: [] }).returning();
    await db.insert(articles).values({
      sourceId: source!.id,
      url: `https://n.test/${counter}`,
      canonicalUrl: `https://n.test/${counter}`,
      title: "t",
      lede: "l",
      contentHash: `h${counter}`,
      publishedAt: firstSeenAt,
      eventId: event!.id,
      status: "assigned",
    });
  }
  return event!;
}

async function addStory() {
  const [row] = await db.insert(stories).values({ label: "S", firstEventAt: noon, lastEventAt: noon }).returning();
  return row!;
}

beforeAll(async () => {
  database = await openTestDb();
  db = database.db;
});

beforeEach(async () => {
  await db.execute(sql`truncate push_tickets, push_sends, push_devices, articles, events, stories, sources cascade`);
});

afterAll(async () => {
  await database.close();
});

describe("breakingCandidates", () => {
  it("picks recent published cards covered by enough outlets, most outlets first", async () => {
    const few = await addCard(BREAKING_MIN_OUTLETS);
    const many = await addCard(BREAKING_MIN_OUTLETS + 2);
    await addCard(BREAKING_MIN_OUTLETS - 1);
    const picks = await breakingCandidates(db, noon);
    expect(picks.map((p) => p.id)).toEqual([many.id, few.id]);
    expect(picks[0]!.outlets).toBe(BREAKING_MIN_OUTLETS + 2);
  });

  it("still picks a card first reported two hours ago", async () => {
    const card = await addCard(BREAKING_MIN_OUTLETS, { firstSeenAt: minutesBefore(120) });
    expect((await breakingCandidates(db, noon)).map((p) => p.id)).toEqual([card.id]);
  });

  it("leaves out old, unpublished, blocked, local-only and 'other' cards", async () => {
    await addCard(6, { firstSeenAt: minutesBefore(200) });
    await addCard(6, { status: "collecting" });
    await addCard(6, { pushBlocked: true });
    await addCard(6, { places: ["pune", "maharashtra"], localOnly: true });
    await addCard(6, { category: "other" });
    expect(await breakingCandidates(db, noon)).toEqual([]);
  });

  it("leaves out a card already pushed, and a Story pushed in the last hours", async () => {
    const story = await addStory();
    const pushed = await addCard(6);
    await db.insert(pushSends).values({ kind: "breaking", eventId: pushed.id });
    const earlier = await addCard(6, { storyId: story.id });
    await db.insert(pushSends).values({ kind: "breaking", eventId: earlier.id, storyId: story.id, createdAt: minutesBefore(60) });
    await addCard(6, { storyId: story.id });
    expect(await breakingCandidates(db, noon)).toEqual([]);
  });

  it("allows a Story again once its cooldown is over", async () => {
    const story = await addStory();
    await db.insert(pushSends).values({ kind: "breaking", storyId: story.id, createdAt: minutesBefore(7 * 60) });
    const next = await addCard(6, { storyId: story.id });
    expect((await breakingCandidates(db, noon)).map((p) => p.id)).toEqual([next.id]);
  });
});

describe("breakingGate", () => {
  it("holds pushes in quiet hours", async () => {
    expect(await breakingGate(db, new Date(noon.getTime() + 11 * 3600_000), BREAKING_MAJOR_OUTLETS)).toBe("quiet_hours");
  });

  it("keeps a gap between pushes, shorter for a big story", async () => {
    expect(await breakingGate(db, noon, BREAKING_MIN_OUTLETS)).toBe("ok");
    await db.insert(pushSends).values({ kind: "breaking", createdAt: minutesBefore(30) });
    expect(await breakingGate(db, noon, BREAKING_MAJOR_OUTLETS - 1)).toBe("too_soon");
    expect(await breakingGate(db, noon, BREAKING_MAJOR_OUTLETS)).toBe("ok");
    await db.insert(pushSends).values({ kind: "breaking", createdAt: minutesBefore(10) });
    expect(await breakingGate(db, noon, BREAKING_MAJOR_OUTLETS)).toBe("too_soon");
  });

  it("stops at the daily cap, big story or not", async () => {
    for (let i = 0; i < BREAKING_DAILY_MAX; i++) await db.insert(pushSends).values({ kind: "breaking", createdAt: minutesBefore(100 + i * 30) });
    expect(await breakingGate(db, noon, BREAKING_MAJOR_OUTLETS)).toBe("daily_max");
  });
});

describe("notifyBreaking", () => {
  it("pushes the top card once to devices that want breaking news, and drops unregistered ones", async () => {
    const card = await addCard(5);
    await addDevice("alpha");
    await addDevice("gone");
    await addDevice("quizonly", { breaking: false });
    const { client, sent } = fakeClient();

    const result = await notifyBreaking(db, client, noon);
    expect(result.sent).toMatchObject({ eventId: card.id, recipients: 2, ok: 1, errors: 1, unregistered: 1 });
    expect(sent.map((m) => m.to)).toEqual(["ExponentPushToken[alpha00000000]", "ExponentPushToken[gone00000000]"]);
    expect(sent[0]).toMatchObject({ title: card.headline, data: { kind: "breaking", url: `/event/${card.id}`, image: "https://img.test/p.jpg" } });
    expect((await db.select().from(pushDevices)).map((d) => d.token).sort()).toEqual(["ExponentPushToken[alpha00000000]", "ExponentPushToken[quizonly00000000]"]);
    expect(await db.select().from(pushTickets)).toHaveLength(1);
    const [row] = await db.select().from(pushSends);
    expect(row).toMatchObject({ kind: "breaking", eventId: card.id, recipients: 2, okCount: 1, errorCount: 1, manual: false });

    // The next tick finds nothing new to push.
    expect((await notifyBreaking(db, client, noon)).sent).toBeUndefined();
    expect(client.sendPushNotificationsAsync).toHaveBeenCalledTimes(1);
  });

  it("sends nothing while the gate is closed", async () => {
    await addCard(5);
    await addDevice("alpha");
    await db.insert(pushSends).values({ kind: "breaking", createdAt: minutesBefore(10) });
    const { client } = fakeClient();
    expect(await notifyBreaking(db, client, noon)).toMatchObject({ gate: "too_soon", candidates: 1 });
    expect(client.sendPushNotificationsAsync).not.toHaveBeenCalled();
  });
});

describe("sendBreakingNow (admin)", () => {
  it("pushes a card below the outlet threshold once, and refuses blocked cards", async () => {
    const card = await addCard(1);
    const blocked = await addCard(6, { pushBlocked: true });
    await addDevice("alpha");
    const { client } = fakeClient();
    expect(await sendBreakingNow(db, client, card.id, noon)).toBe("sent");
    expect(await sendBreakingNow(db, client, card.id, noon)).toBe("already_sent");
    expect(await sendBreakingNow(db, client, blocked.id, noon)).toBe("blocked");
    expect((await db.select().from(pushSends))[0]!.manual).toBe(true);
  });
});

describe("notifyQuiz", () => {
  it("pushes today's quiz once to devices that want it", async () => {
    await addDevice("alpha");
    await addDevice("newsonly", { quiz: false });
    const { client, sent } = fakeClient();
    expect(await notifyQuiz(db, client, noon)).toMatchObject({ recipients: 1, ok: 1 });
    expect(await notifyQuiz(db, client, noon)).toBe("already_sent");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.data).toEqual({ kind: "quiz", url: "/quiz" });
  });
});

describe("checkReceipts", () => {
  it("deletes devices whose receipt says DeviceNotRegistered, and the checked tickets", async () => {
    const kept = await addDevice("kept");
    const lost = await addDevice("lost");
    const old = new Date(Date.now() - 20 * 60_000);
    await db.insert(pushTickets).values([
      { ticketId: "t-kept", deviceId: kept.id, createdAt: old },
      { ticketId: "t-lost", deviceId: lost.id, createdAt: old },
      { ticketId: "t-fresh", deviceId: kept.id },
    ]);
    const { client } = fakeClient({
      "t-kept": { status: "ok" },
      "t-lost": { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } },
    });
    expect(await checkReceipts(db, client)).toEqual({ checked: 2, unregistered: 1, errors: 1 });
    expect((await db.select().from(pushDevices)).map((d) => d.id)).toEqual([kept.id]);
    // Too new to check yet.
    expect((await db.select().from(pushTickets)).map((t) => t.ticketId)).toEqual(["t-fresh"]);
  });
});

describe("sendTestPush", () => {
  it("sends a real card to one token and writes nothing", async () => {
    const card = await addCard(1, { imageUrl: "https://img.test/p.jpg" });
    const device = await addDevice("one");
    const { client, sent } = fakeClient();
    const result = await sendTestPush(db, client, { kind: "breaking", token: device.token });
    expect(result).toMatchObject({ kind: "breaking", recipients: 1, ok: 1, errors: [] });
    expect(sent[0]).toMatchObject({ to: device.token, title: card.headline, data: { kind: "breaking", url: `/event/${card.id}` } });
    expect(sent[0]!.collapseId).toBeUndefined();
    expect(await db.select().from(pushSends)).toHaveLength(0);
    expect(await db.select().from(pushTickets)).toHaveLength(0);
  });

  it("overrides the text and link, and reports refused tokens without deleting them", async () => {
    await addDevice("a");
    await addDevice("gone");
    const { client, sent } = fakeClient();
    const result = await sendTestPush(db, client, { kind: "custom", all: true, title: "Hello", body: "Testing", url: "/quiz" });
    expect(result.recipients).toBe(2);
    expect(result.ok).toBe(1);
    expect(result.errors).toEqual([expect.objectContaining({ error: "DeviceNotRegistered" })]);
    expect(sent.every((m) => m.title === "Hello" && (m.data as { url: string }).url === "/quiz")).toBe(true);
    expect(await db.select().from(pushDevices)).toHaveLength(2);
  });

  it("explains when there is nothing to send", async () => {
    const { client } = fakeClient();
    expect((await sendTestPush(db, client, { kind: "breaking", token: "ExponentPushToken[x00000000]" })).note).toBe("no published card with a photo");
    expect((await sendTestPush(db, client, { kind: "quiz", all: true })).note).toBe("no registered phones");
  });
});
