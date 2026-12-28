import { describe, expect, it } from "vitest";
import { appConfigSchema, compareVersions, UPDATE_PROMPT_AFTER_CARDS, UPDATE_PROMPT_GAP_DAYS, type AppRelease } from "@fr/shared";
import { groupNotes, parseUpdatePrompts, promptsFor, recordUpdatePrompt, updatePromptDue, updateStatus } from "./appUpdate";

const release = (fields: Partial<AppRelease> = {}): AppRelease => ({
  version: "1.10.0",
  url: "https://play.google.com/store/apps/details?id=in.firstreport.app",
  notes: [{ kind: "new", text: "Hindi audio" }],
  ...fields,
});
const at = (day: string) => new Date(`${day}T12:00:00+05:30`);

describe("updateStatus", () => {
  it("compares by number, not by text", () => {
    expect(compareVersions("1.9.0", "1.10.0")).toBeLessThan(0);
    expect(compareVersions("2.0.0", "1.99.99")).toBeGreaterThan(0);
    expect(updateStatus("1.9.0", release())).toBe("available");
  });

  it("says nothing on the newest version, a newer one, or without an answer", () => {
    expect(updateStatus("1.10.0", release())).toBe("none");
    expect(updateStatus("1.11.0", release({ minVersion: "1.10.0" }))).toBe("none");
    expect(updateStatus("1.0.0", undefined)).toBe("none");
    expect(updateStatus("", release({ minVersion: "1.10.0" }))).toBe("none");
  });

  it("requires an update only below the oldest version allowed", () => {
    expect(updateStatus("1.1.0", release({ minVersion: "1.2.0" }))).toBe("required");
    expect(updateStatus("1.2.0", release({ minVersion: "1.2.0" }))).toBe("available");
  });
});

describe("the update sheet", () => {
  const none = promptsFor(null, "1.10.0");

  it("waits for a few cards of a visit", () => {
    expect(updatePromptDue(none, UPDATE_PROMPT_AFTER_CARDS - 1, at("2026-12-28"))).toBe(false);
    expect(updatePromptDue(none, UPDATE_PROMPT_AFTER_CARDS, at("2026-12-28"))).toBe(true);
  });

  it("opens twice per version, a week apart, then never", () => {
    const once = recordUpdatePrompt(none, at("2026-12-28"));
    expect(UPDATE_PROMPT_GAP_DAYS).toBe(7);
    expect(updatePromptDue(once, 10, at("2027-01-03"))).toBe(false);
    expect(updatePromptDue(once, 10, at("2027-01-04"))).toBe(true);
    const twice = recordUpdatePrompt(once, at("2027-01-04"));
    expect(updatePromptDue(twice, 10, at("2027-03-01"))).toBe(false);
    expect(updatePromptDue(promptsFor(twice, "1.11.0"), 10, at("2027-01-05"))).toBe(true);
  });

  it("starts again when the stored record is broken", () => {
    const stored = { version: "1.10.0", shown: 1, lastDay: "2026-12-28", seen: true };
    expect(parseUpdatePrompts(JSON.stringify(stored))).toEqual(stored);
    for (const raw of [null, "", "null", "{", '{"version":1}', '{"version":"1.0.0","shown":-1}']) expect(parseUpdatePrompts(raw)).toBeNull();
  });
});

describe("groupNotes", () => {
  it("puts new things before fixes, in Hindi where there is any", () => {
    const notes = [
      { kind: "fix" as const, text: "Photos load faster", hi: "फ़ोटो जल्दी खुलती हैं" },
      { kind: "new" as const, text: "Hindi audio" },
    ];
    expect(groupNotes(notes, "hi")).toEqual([
      { kind: "new", lines: ["Hindi audio"] },
      { kind: "fix", lines: ["फ़ोटो जल्दी खुलती हैं"] },
    ]);
    expect(groupNotes(notes.slice(1), "en")).toEqual([{ kind: "new", lines: ["Hindi audio"] }]);
  });
});

describe("app config", () => {
  it("keeps the rest when the update part is malformed", () => {
    const config = appConfigSchema.parse({ minAppVersion: "1.0.0", tts: true, updates: { android: { version: "soon" } } });
    expect(config).toMatchObject({ tts: true });
    expect(config.updates).toBeUndefined();
  });
});
