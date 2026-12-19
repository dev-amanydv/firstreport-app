import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@fr/db";
import { openTestDb } from "@fr/db/testing";
import { PUSH_TEST_QUEUE } from "@fr/shared";
import { buildServer } from "../src/server.js";

let database: Database;
let app: ReturnType<typeof buildServer>;
const output = { kind: "breaking", title: "Headline", recipients: 1, ok: 1, errors: [] };
const queue = {
  send: vi.fn(async (): Promise<string | null> => "job-1"),
  getJobById: vi.fn(async (): Promise<{ state: string; output?: unknown } | null> => ({ state: "completed", output })),
};
const auth = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
const token = "ExponentPushToken[abcdefgh12345]";

beforeAll(async () => {
  database = await openTestDb();
  app = buildServer({ db: database.db, queue, admin: { user: "admin", password: "secret" } });
});
beforeEach(() => {
  queue.send.mockClear();
  queue.getJobById.mockClear();
});
afterAll(async () => {
  await app.close();
  await database.close();
});

const send = (body: unknown, headers: Record<string, string> = { authorization: auth }) =>
  app.inject({ method: "POST", url: "/admin/api/push-test", headers: { "content-type": "application/json", ...headers }, payload: JSON.stringify(body) });

describe("POST /admin/api/push-test", () => {
  it("queues the push for the worker and answers with its result", async () => {
    const res = await send({ kind: "breaking", token });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(output);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(queue.send).toHaveBeenCalledWith(PUSH_TEST_QUEUE, { kind: "breaking", token });
    expect(queue.getJobById).toHaveBeenCalledWith(PUSH_TEST_QUEUE, "job-1");
  });

  it("needs admin credentials, and works without an Origin header", async () => {
    expect((await send({ token }, {})).statusCode).toBe(401);
    expect((await send({ token })).statusCode).toBe(200);
  });

  it("takes only JSON, so a cross-site form cannot post it", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/admin/api/push-test",
      headers: { authorization: auth, "content-type": "application/x-www-form-urlencoded" },
      payload: `token=${encodeURIComponent(token)}`,
    });
    expect(res.statusCode).toBe(415);
    expect(queue.send).not.toHaveBeenCalled();
  });

  it("rejects a bad request", async () => {
    expect((await send({ kind: "breaking" })).statusCode).toBe(400);
    expect((await send({ token, all: true })).statusCode).toBe(400);
    expect((await send({ token: "nope" })).statusCode).toBe(400);
    expect((await send({ kind: "custom", token })).statusCode).toBe(400);
    expect((await send({ token, url: "https://evil.test" })).statusCode).toBe(400);
    expect(queue.send).not.toHaveBeenCalled();
  });

  it("reports a failed job", async () => {
    queue.getJobById.mockResolvedValueOnce({ state: "failed", output: { message: "boom" } });
    const res = await send({ all: true, kind: "quiz" });
    expect(res.statusCode).toBe(502);
  });
});
