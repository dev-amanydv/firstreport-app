import { todayDate, type Db } from "@fr/db";
import type { PushClient } from "./client.js";
import { inQuietHours, quizMessage } from "./messages.js";
import { recipientsFor, sendOnce } from "./send.js";

// "Today's quiz is ready", once per IST day, after the quiz job has written it. Not during quiet hours: a quiz
// written late by hand waits for tomorrow's.
export async function notifyQuiz(db: Db, client: PushClient, now = new Date()) {
  if (inQuietHours(now)) return "quiet_hours" as const;
  const quizDate = todayDate(now);
  const counts = await sendOnce(db, client, { kind: "quiz", quizDate }, await recipientsFor(db, "quiz"), quizMessage(quizDate));
  return counts ?? ("already_sent" as const);
}
