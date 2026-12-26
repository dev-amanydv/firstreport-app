import { PgBoss } from "pg-boss";
import { createDb, databaseUrl } from "@fr/db";
import { AGENT_EXPIRE_SECONDS, AGENT_QUEUE, API_PORT, PUSH_EXPIRE_SECONDS, PUSH_QUEUE, PUSH_TEST_QUEUE, REGEN_EXPIRE_SECONDS, REGEN_QUEUE } from "@fr/shared";
import { configuredClientId, googleVerifier } from "./auth/google.js";
import { buildServer } from "./server.js";
import { r2PutFromEnv, ttsClientsFromEnv } from "./tts/clients.js";

const database = createDb(databaseUrl());
const boss = new PgBoss(databaseUrl());
boss.on("error", (error) => console.error("pg-boss error", error));
await boss.start();
// The worker creates it too; whichever starts first wins.
await boss.createQueue(REGEN_QUEUE, { expireInSeconds: REGEN_EXPIRE_SECONDS, retryLimit: 0 });
await boss.createQueue(PUSH_QUEUE, { expireInSeconds: PUSH_EXPIRE_SECONDS, retryLimit: 0 });
await boss.createQueue(PUSH_TEST_QUEUE, { expireInSeconds: PUSH_EXPIRE_SECONDS, retryLimit: 0 });
await boss.createQueue(AGENT_QUEUE, { expireInSeconds: AGENT_EXPIRE_SECONDS, retryLimit: 0, deleteAfterSeconds: 3600 });

const user = process.env.ADMIN_USER;
const password = process.env.ADMIN_PASSWORD;
const googleClientId = configuredClientId(process.env.GOOGLE_WEB_CLIENT_ID);
const app = buildServer({
  db: database.db,
  queue: boss,
  admin: user && password ? { user, password } : null,
  verifyGoogle: googleClientId ? googleVerifier(googleClientId) : null,
  tts: ttsClientsFromEnv(),
  storage: r2PutFromEnv(),
  agentKey: process.env.TRANSLATE_AGENT_KEY?.trim() || null,
  logger: true,
});

await app.listen({ host: "0.0.0.0", port: Number(process.env.PORT ?? API_PORT) });

async function shutdown() {
  await app.close();
  await boss.stop();
  await database.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
