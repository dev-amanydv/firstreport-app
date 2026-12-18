import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { llmCalls, sql, type Database } from "@fr/db";
import { DAILY_BUDGET_HARD, DAILY_BUDGET_SOFT, MODE_LIMITS } from "@fr/shared";
import { budgetBrake } from "../src/pipeline/budget.js";
import { openTestDb } from "@fr/db/testing";

let database: Database;
const open = { dailyRequests: {}, materialChecks: true, materialStopShare: 0.8 };

async function logCalls(count: number, costUsd: number, model = "gemini-3.1-flash-lite") {
  const rows = Array.from({ length: count }, () => ({ purpose: "card" as const, model, costUsd, latencyMs: 1, ok: true }));
  await database.db.insert(llmCalls).values(rows);
}

beforeAll(async () => {
  database = await openTestDb();
});

beforeEach(async () => {
  await database.db.execute(sql`truncate llm_calls`);
});

afterAll(async () => {
  await database.close();
});

describe("budgetBrake", () => {
  it("lets everything run under the soft budget", async () => {
    await logCalls(1, DAILY_BUDGET_SOFT - 0.01);
    expect(await budgetBrake(database.db, open)).toMatchObject({ skipMaterial: false, pauseCards: false });
  });

  it("skips the material check over the soft budget", async () => {
    await logCalls(1, DAILY_BUDGET_SOFT + 0.01);
    expect(await budgetBrake(database.db, open)).toMatchObject({ skipMaterial: true, pauseCards: false });
  });

  it("also pauses cards over the hard budget", async () => {
    await logCalls(1, DAILY_BUDGET_HARD + 0.01);
    expect(await budgetBrake(database.db, open)).toMatchObject({ skipMaterial: true, pauseCards: true });
  });

  it("skips the material check once a capped model nears its cap", async () => {
    const caps = { ...open, dailyRequests: { "gemini-3.1-flash-lite": 10 } };
    await logCalls(10 * open.materialStopShare - 1, 0);
    expect((await budgetBrake(database.db, caps)).skipMaterial).toBe(false);
    await logCalls(1, 0);
    expect(await budgetBrake(database.db, caps)).toMatchObject({ skipMaterial: true, pauseCards: false });
  });

  it("never runs the material check in testing mode", async () => {
    expect(await budgetBrake(database.db, MODE_LIMITS.testing)).toMatchObject({ skipMaterial: true, pauseCards: false });
    expect((await budgetBrake(database.db, MODE_LIMITS.production)).skipMaterial).toBe(false);
  });
});
