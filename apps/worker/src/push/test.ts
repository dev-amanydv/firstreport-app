import type { ExpoPushMessage } from "expo-server-sdk";
import { and, desc, eq, events, isNotNull, pushDevices, sql, type Db } from "@fr/db";
import { PUSH_CHANNEL_DAILY, PUSH_TEST_MAX_DEVICES, type PushData, type PushTest, type PushTestResult } from "@fr/shared";
import type { PushClient } from "./client.js";
import { breakingMessage, quizMessage } from "./messages.js";

type Message = Omit<ExpoPushMessage, "to">;

// Builds the sample for a test push. A breaking sample is a real card (the one asked for, or the newest with a
// photo), so the tap opens something that exists.
async function sample(db: Db, test: PushTest): Promise<Message | string> {
  if (test.kind === "breaking") {
    const [card] = await db
      .select({ id: events.id, headline: events.headline, neutral: events.neutral, category: events.category, imageUrl: events.imageUrl })
      .from(events)
      .where(test.eventId ? and(eq(events.id, test.eventId), eq(events.status, "published")) : and(eq(events.status, "published"), isNotNull(events.imageUrl)))
      .orderBy(desc(events.firstSeenAt))
      .limit(1);
    if (!card?.headline || !card.neutral) return test.eventId ? "no published card with that id" : "no published card with a photo";
    return breakingMessage({ ...card, headline: card.headline, neutral: card.neutral });
  }
  if (test.kind === "quiz") return quizMessage(`test-${Date.now()}`);
  const streak: PushData = { kind: "streak", url: "/" };
  if (test.kind === "streak")
    return { title: "Keep your 6-day streak", body: "Read 5 stories before midnight to make it 7.", data: streak, channelId: PUSH_CHANNEL_DAILY, sound: "default" };
  const custom: PushData = { kind: "breaking", url: test.url ?? "/" };
  return { title: test.title, body: test.body, data: custom, channelId: "breaking", priority: "high", sound: "default" };
}

function withOverrides(message: Message, test: PushTest): Message {
  const data = { ...(message.data as PushData), ...(test.url ? { url: test.url } : {}) };
  return {
    ...message,
    ...(test.title ? { title: test.title } : {}),
    ...(test.body ? { body: test.body } : {}),
    data,
    // Every test is its own notification, never collapsed into the real one.
    collapseId: undefined,
    tag: undefined,
  };
}

const short = (token: string) => `${token.slice(0, 22)}…]`;

// Sends one test push and reports Expo's tickets. Writes no push_sends or push_tickets rows and keeps every device
// row (a real send does the clean-up). An ok ticket means Expo accepted it, not that the phone showed it.
export async function sendTestPush(db: Db, client: PushClient, test: PushTest): Promise<PushTestResult> {
  const built = await sample(db, test);
  if (typeof built === "string") return { kind: test.kind, title: "", recipients: 0, ok: 0, errors: [], note: built };
  const message = withOverrides(built, test);

  const tokens = test.token
    ? [test.token]
    : (
        await db
          .select({ token: pushDevices.token })
          .from(pushDevices)
          .orderBy(sql`${pushDevices.lastSeenAt} desc`)
          .limit(PUSH_TEST_MAX_DEVICES)
      ).map((d) => d.token);

  const result: PushTestResult = { kind: test.kind, title: message.title ?? "", recipients: tokens.length, ok: 0, errors: [] };
  if (!tokens.length) return { ...result, note: "no registered phones" };

  for (const chunk of client.chunkPushNotifications(tokens.map((to) => ({ ...message, to })))) {
    try {
      const tickets = await client.sendPushNotificationsAsync(chunk);
      tickets.forEach((ticket, i) => {
        if (ticket.status === "ok") result.ok++;
        else result.errors.push({ token: short(chunk[i]!.to as string), error: ticket.details?.error ?? ticket.message.slice(0, 200) });
      });
    } catch (error) {
      const text = error instanceof Error ? error.message.slice(0, 200) : String(error);
      for (const m of chunk) result.errors.push({ token: short(m.to as string), error: text });
    }
  }
  return result;
}
