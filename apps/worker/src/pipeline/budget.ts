import type { Db } from "@fr/db";
import { DAILY_BUDGET_HARD, DAILY_BUDGET_SOFT, modeLimits, type ModeLimits } from "@fr/shared";
import { requestsToday, spentToday } from "../gemini/client.js";

export type Brake = { spentUsd: number; skipMaterial: boolean; pauseCards: boolean };
type BrakeLimits = Pick<ModeLimits, "dailyRequests" | "materialChecks" | "materialStopShare">;

export async function budgetBrake(db: Db, limits: BrakeLimits = modeLimits()): Promise<Brake> {
  const spentUsd = await spentToday(db);

  let nearCap = false;
  for (const [model, cap] of Object.entries(limits.dailyRequests)) {
    if ((await requestsToday(db, model)) >= cap * limits.materialStopShare) nearCap = true;
  }

  const pauseCards = spentUsd > DAILY_BUDGET_HARD;
  if (pauseCards) console.error(`ALERT: spent $${spentUsd.toFixed(2)} today, over the hard budget; card writing paused`);
  const skipMaterial = pauseCards || spentUsd > DAILY_BUDGET_SOFT || nearCap || !limits.materialChecks;
  return { spentUsd, skipMaterial, pauseCards };
}
