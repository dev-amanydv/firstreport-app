import { createDb, databaseUrl } from "@fr/db";
import { geminiFromEnv } from "../gemini/client.js";
import { pushClientFromEnv } from "../push/client.js";
import { runDailyQuiz } from "../quiz.js";

// Writes today's quiz now, if there is none yet (the worker does this at QUIZ_CRON).
const database = createDb(databaseUrl());
try {
  const gemini = geminiFromEnv(database.db);
  if (!gemini) throw new Error("GEMINI_API_KEY is not set");
  await runDailyQuiz(database, gemini, pushClientFromEnv());
} finally {
  await database.close();
}
