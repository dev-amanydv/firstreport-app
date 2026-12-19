import type { ExpoPushMessage } from "expo-server-sdk";
import { eq, inArray, pushDevices, pushSends, pushTickets, sql, type Db } from "@fr/db";
import type { PushClient } from "./client.js";

export type Recipient = { id: string; token: string };
export type SendCounts = { recipients: number; ok: number; errors: number; unregistered: number };

// Every push goes out through here: one message per device, in Expo's chunks of 100. Accepted tickets are kept
// for the receipt check; a device Expo says is no longer registered (app uninstalled, token gone) is deleted.
export async function sendToDevices(
  db: Db,
  client: PushClient,
  recipients: Recipient[],
  message: Omit<ExpoPushMessage, "to">,
): Promise<SendCounts> {
  const counts: SendCounts = { recipients: recipients.length, ok: 0, errors: 0, unregistered: 0 };
  const deviceOf = new Map(recipients.map((r) => [r.token, r.id]));
  const chunks = client.chunkPushNotifications(recipients.map((r) => ({ ...message, to: r.token })));

  for (const chunk of chunks) {
    try {
      const tickets = await client.sendPushNotificationsAsync(chunk);
      const accepted: { ticketId: string; deviceId: string }[] = [];
      const gone: string[] = [];
      tickets.forEach((ticket, index) => {
        const deviceId = deviceOf.get(chunk[index]!.to as string);
        if (!deviceId) return;
        if (ticket.status === "ok") {
          counts.ok++;
          accepted.push({ ticketId: ticket.id, deviceId });
        } else {
          counts.errors++;
          if (ticket.details?.error === "DeviceNotRegistered") gone.push(deviceId);
          else console.warn(`push ticket error: ${ticket.details?.error ?? ""} ${ticket.message.slice(0, 200)}`);
        }
      });
      if (accepted.length) await db.insert(pushTickets).values(accepted).onConflictDoNothing();
      if (gone.length) {
        await db.delete(pushDevices).where(inArray(pushDevices.id, gone));
        counts.unregistered += gone.length;
      }
    } catch (error) {
      // A whole chunk refused (Expo down, bad access token): count it and go on with the next one.
      counts.errors += chunk.length;
      console.warn("push chunk failed:", error instanceof Error ? error.message.slice(0, 200) : error);
    }
  }
  return counts;
}

type SendRecord = Pick<typeof pushSends.$inferInsert, "kind" | "eventId" | "storyId" | "quizDate" | "manual">;

// Claims the push_sends row before sending, so a card or a quiz day is pushed at most once even if two runs race
// or a run crashes half-way (a missed push is better than a double one). Returns null if it was already sent.
export async function sendOnce(db: Db, client: PushClient, record: SendRecord, recipients: Recipient[], message: Omit<ExpoPushMessage, "to">) {
  const [claimed] = await db.insert(pushSends).values(record).onConflictDoNothing().returning({ id: pushSends.id });
  if (!claimed) return null;
  const counts = await sendToDevices(db, client, recipients, message);
  await db
    .update(pushSends)
    .set({ recipients: counts.recipients, okCount: counts.ok, errorCount: counts.errors })
    .where(eq(pushSends.id, claimed.id));
  return counts;
}

export async function recipientsFor(db: Db, kind: "breaking" | "quiz"): Promise<Recipient[]> {
  return db
    .select({ id: pushDevices.id, token: pushDevices.token })
    .from(pushDevices)
    .where(kind === "breaking" ? eq(pushDevices.breaking, true) : eq(pushDevices.quiz, true))
    .orderBy(sql`${pushDevices.createdAt}`);
}
