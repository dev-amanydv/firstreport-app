import { Expo } from "expo-server-sdk";
import { and, createDb, databaseUrl, desc, eq, events, isNotNull } from "@fr/db";
import { EXPO_PUSH_TOKEN_PATTERN } from "@fr/shared";
import { breakingMessage, quizMessage } from "../push/messages.js";

// Sends one sample of each push straight to one phone, to check the look and the tap: pnpm push:test <token>
// [breaking|quiz]. The breaking sample is the newest published card with a photo. Ignores PUSH_ENABLED and writes
// nothing (no push_sends row), so it never counts toward the daily cap.
const [token, only] = process.argv.slice(2);
if (!token || !EXPO_PUSH_TOKEN_PATTERN.test(token)) {
  console.error("usage: pnpm push:test 'ExponentPushToken[…]' [breaking|quiz]");
  process.exit(1);
}

const database = createDb(databaseUrl());
try {
  const [card] = await database.db
    .select({ id: events.id, headline: events.headline, neutral: events.neutral, category: events.category, imageUrl: events.imageUrl })
    .from(events)
    .where(and(eq(events.status, "published"), isNotNull(events.imageUrl)))
    .orderBy(desc(events.firstSeenAt))
    .limit(1);

  const messages = [];
  if (only !== "quiz") {
    if (card?.headline && card.neutral) messages.push({ ...breakingMessage({ ...card, headline: card.headline, neutral: card.neutral }), to: token });
    else console.warn("no published card with a photo: breaking sample skipped");
  }
  if (only !== "breaking") messages.push({ ...quizMessage("test"), to: token });

  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
  const expo = new Expo(accessToken ? { accessToken } : {});
  const tickets = await expo.sendPushNotificationsAsync(messages);
  for (const [index, ticket] of tickets.entries()) console.log(messages[index]!.data?.kind, JSON.stringify(ticket));
  console.log("Receipts are ready in about 15 minutes; an ok ticket only means Expo accepted the push.");
} finally {
  await database.close();
}
