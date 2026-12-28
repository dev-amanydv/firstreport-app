import { appVersionSchema, compareVersions, UPDATE_PROMPT_AFTER_CARDS, UPDATE_PROMPT_GAP_DAYS, UPDATE_PROMPT_MAX, type AppRelease, type UpdateNote } from "@fr/shared";
import type { Lang } from "./i18n";
import { dayOf } from "./streak";

// Pure rules for app updates: whether there is one, and when to mention it. The store is src/appUpdate.ts.

// "required": this version is below the oldest one allowed. Anything unknown (offline, an older server, a version we
// cannot read) is "none", so a failed check never stops anyone reading.
export type UpdateStatus = "none" | "available" | "required";

export function updateStatus(current: string, release: AppRelease | undefined): UpdateStatus {
  if (!release || !appVersionSchema.safeParse(current).success || compareVersions(current, release.version) >= 0) return "none";
  return release.minVersion && compareVersions(current, release.minVersion) < 0 ? "required" : "available";
}

// What this phone has done about one version: how often the sheet opened, the last day it did, and whether the
// reader has seen the notice in Account (which clears the dot on the tab).
export type UpdatePrompts = { version: string; shown: number; lastDay: string | null; seen: boolean };
const fresh = (version: string): UpdatePrompts => ({ version, shown: 0, lastDay: null, seen: false });

// A new version starts again from zero.
export const promptsFor = (state: UpdatePrompts | null, version: string) => (state?.version === version ? state : fresh(version));

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

export function updatePromptDue(prompts: UpdatePrompts, visitCards: number, now: Date) {
  if (visitCards < UPDATE_PROMPT_AFTER_CARDS || prompts.shown >= UPDATE_PROMPT_MAX) return false;
  return !prompts.lastDay || dayNumber(dayOf(now)) - dayNumber(prompts.lastDay) >= UPDATE_PROMPT_GAP_DAYS;
}

export const recordUpdatePrompt = (prompts: UpdatePrompts, now: Date): UpdatePrompts => ({ ...prompts, shown: prompts.shown + 1, lastDay: dayOf(now) });

// Stored state is untrusted: anything malformed starts again.
export function parseUpdatePrompts(raw: string | null): UpdatePrompts | null {
  try {
    const value = JSON.parse(raw ?? "") as Partial<UpdatePrompts> | null;
    if (!value || typeof value.version !== "string" || !Number.isInteger(value.shown) || value.shown! < 0) return null;
    const lastDay = typeof value.lastDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.lastDay) ? value.lastDay : null;
    return { version: value.version, shown: value.shown!, lastDay, seen: value.seen === true };
  } catch {
    return null;
  }
}

// The notes in the reader's language, new things before fixes; a group with nothing in it is left out.
export function groupNotes(notes: UpdateNote[], lang: Lang) {
  return (["new", "fix"] as const)
    .map((kind) => ({ kind, lines: notes.filter((note) => note.kind === kind).map((note) => (lang === "hi" && note.hi) || note.text) }))
    .filter((group) => group.lines.length > 0);
}
