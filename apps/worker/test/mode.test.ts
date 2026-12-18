import { afterEach, describe, expect, it, vi } from "vitest";
import { appMode, MODE_LIMITS, modeLimits, TRIAGE_MAX_WAIT_MINUTES } from "@fr/shared";
import { defaultArticleCaps } from "../src/tick.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("APP_MODE", () => {
  it("is testing unless set to production", () => {
    vi.stubEnv("APP_MODE", "");
    expect(appMode()).toBe("testing");
    vi.stubEnv("APP_MODE", "prod");
    expect(appMode()).toBe("testing");
    vi.stubEnv("APP_MODE", "production");
    expect(appMode()).toBe("production");
    expect(modeLimits()).toBe(MODE_LIMITS.production);
  });

  it("caps articles in testing only", () => {
    vi.stubEnv("APP_MODE", "testing");
    expect(defaultArticleCaps()).toEqual({ perDay: MODE_LIMITS.testing.articlesPerDay, perHour: MODE_LIMITS.testing.articlesPerHour });
    vi.stubEnv("APP_MODE", "production");
    expect(defaultArticleCaps()).toBeNull();
  });

  it("flushes a triage batch before its articles would skip the triage unread", () => {
    expect(MODE_LIMITS.testing.triageFlushMinutes).toBeLessThan(TRIAGE_MAX_WAIT_MINUTES);
  });
});
