import { normaliseProfileName, PROFILE_NAME_MAX, type UpdateProfile, type User } from "@fr/shared";
import { t } from "./i18n";

// Edit profile's draft photo: unchanged, a new one picked on the phone (not uploaded until Save),
// back to Google's, or none (the initials show).
export type Picked = { uri: string; width: number; height: number };
export type PhotoDraft = { kind: "keep" } | ({ kind: "upload" } & Picked) | { kind: "google" } | { kind: "none" };

// The counter appears only near the limit, so the field stays quiet while typing a normal name.
export const COUNTER_FROM = PROFILE_NAME_MAX - 10;

export function nameError(raw: string): string | null {
  const name = normaliseProfileName(raw);
  if (!name) return t("Enter your name");
  if (name.length > PROFILE_NAME_MAX) return t("Keep it to {n} characters", { n: PROFILE_NAME_MAX });
  return null;
}

export function isDirty(rawName: string, photo: PhotoDraft, user: User) {
  return normaliseProfileName(rawName) !== (user.name ?? "") || photo.kind !== "keep";
}

// What the avatar shows while editing: a picture address, or null for the initials.
export function previewPicture(photo: PhotoDraft, user: User): string | null {
  switch (photo.kind) {
    case "upload":
      return photo.uri;
    case "google":
      return user.googlePictureUrl ?? null;
    case "none":
      return null;
    case "keep":
      return user.pictureUrl;
  }
}

// Which photo the draft ends on, to hide the sheet's option for the one already showing.
export function draftSource(photo: PhotoDraft, user: User) {
  if (photo.kind === "keep") return user.pictureSource ?? "google";
  return photo.kind === "upload" ? "custom" : photo.kind;
}

// "Use your Google name" is offered only when there is one and the draft differs from it.
export function googleNameOffer(rawName: string, user: User): string | null {
  const google = user.googleName?.trim();
  return google && normaliseProfileName(rawName) !== google ? google : null;
}

// What Save sends: the photo to upload (if any), then the PATCH. A name equal to Google's is stored as
// "follow Google" (null), so a later change of the Google name shows through.
export function savePlan(rawName: string, photo: PhotoDraft, user: User): { upload: Picked | null; patch: UpdateProfile } {
  const patch: UpdateProfile = {};
  const name = normaliseProfileName(rawName);
  if (name !== (user.name ?? "")) patch.name = name === user.googleName ? null : name;
  if (photo.kind === "google" || photo.kind === "none") patch.picture = photo.kind;
  const upload = photo.kind === "upload" ? { uri: photo.uri, width: photo.width, height: photo.height } : null;
  return { upload, patch };
}
