import { z } from "zod";
import { UPDATE_NOTE_MAX_CHARS, UPDATE_NOTES_MAX } from "./config.js";

// App updates: the version the app compares itself with, and what the "What's new" sheet says.

// The `version` in apps/mobile/app.json, always three numbers.
export const appVersionSchema = z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/, "version must look like 1.2.0");

// Negative when a is older than b. By number, so 1.10.0 is newer than 1.9.0.
export function compareVersions(a: string, b: string) {
  const [left, right] = [a, b].map((version) => version.split(".").map(Number));
  for (let i = 0; i < 3; i++) {
    const difference = (left![i] ?? 0) - (right![i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

export const updateNoteSchema = z.object({
  kind: z.enum(["new", "fix"]),
  text: z.string().min(1).max(UPDATE_NOTE_MAX_CHARS),
  // Hindi, when the admin wrote it; otherwise the English is shown.
  hi: z.string().min(1).max(UPDATE_NOTE_MAX_CHARS).optional(),
});
export type UpdateNote = z.infer<typeof updateNoteSchema>;

// The newest version in one store. minVersion: older apps must update before going on.
export const appReleaseSchema = z.object({
  version: appVersionSchema,
  minVersion: appVersionSchema.optional(),
  url: z.url({ protocol: /^https$/ }),
  notes: z.array(updateNoteSchema).min(1).max(UPDATE_NOTES_MAX),
});
export type AppRelease = z.infer<typeof appReleaseSchema>;

export const UPDATE_PLATFORMS = ["android", "ios"] as const;
export type UpdatePlatform = (typeof UPDATE_PLATFORMS)[number];
export const appReleasesSchema = z.object({ android: appReleaseSchema.optional(), ios: appReleaseSchema.optional() });
export type AppReleases = z.infer<typeof appReleasesSchema>;
