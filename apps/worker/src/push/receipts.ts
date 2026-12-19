import { inArray, lt, lte, pushDevices, pushTickets, type Db } from "@fr/db";
import { PUSH_RECEIPT_DELAY_MINUTES, PUSH_RECEIPT_MAX_AGE_HOURS } from "@fr/shared";
import type { PushClient } from "./client.js";

// At most this many tickets per run; a big send is worked through over a few ticks.
const RECEIPTS_PER_RUN = 5_000;

// Expo's receipts say whether FCM/APNs accepted each push. DeviceNotRegistered means the app is gone: its device
// row (and its other tickets) is deleted, so we stop sending to it. Receipts older than a day no longer exist.
export async function checkReceipts(db: Db, client: PushClient, now = new Date()) {
  const expired = new Date(now.getTime() - PUSH_RECEIPT_MAX_AGE_HOURS * 3600_000);
  await db.delete(pushTickets).where(lt(pushTickets.createdAt, expired));

  const due = new Date(now.getTime() - PUSH_RECEIPT_DELAY_MINUTES * 60_000);
  const tickets = await db
    .select({ ticketId: pushTickets.ticketId, deviceId: pushTickets.deviceId })
    .from(pushTickets)
    .where(lte(pushTickets.createdAt, due))
    .limit(RECEIPTS_PER_RUN);
  const result = { checked: 0, unregistered: 0, errors: 0 };
  if (!tickets.length) return result;

  const deviceOf = new Map(tickets.map((t) => [t.ticketId, t.deviceId]));
  for (const ids of client.chunkPushNotificationReceiptIds(tickets.map((t) => t.ticketId))) {
    let receipts;
    try {
      receipts = await client.getPushNotificationReceiptsAsync(ids);
    } catch (error) {
      console.warn("push receipts failed:", error instanceof Error ? error.message.slice(0, 200) : error);
      continue;
    }
    const gone = new Set<string>();
    for (const [id, receipt] of Object.entries(receipts)) {
      if (receipt.status !== "error") continue;
      result.errors++;
      if (receipt.details?.error === "DeviceNotRegistered") gone.add(deviceOf.get(id)!);
      else console.warn(`push receipt error: ${receipt.details?.error ?? ""} ${receipt.message.slice(0, 200)}`);
    }
    if (gone.size) {
      await db.delete(pushDevices).where(inArray(pushDevices.id, [...gone]));
      result.unregistered += gone.size;
    }
    // Checked (a receipt Expo no longer has is as good as checked).
    await db.delete(pushTickets).where(inArray(pushTickets.ticketId, ids));
    result.checked += ids.length;
  }
  return result;
}
