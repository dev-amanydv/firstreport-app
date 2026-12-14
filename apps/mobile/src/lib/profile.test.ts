import { describe, expect, it } from "vitest";
import { PROFILE_NAME_MAX, type User } from "@fr/shared";
import { draftSource, googleNameOffer, isDirty, nameError, previewPicture, savePlan } from "./profile";

const user: User = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "asha@example.com",
  name: "Asha",
  pictureUrl: "/v1/avatars/1/2.jpg",
  pictureSource: "custom",
  googleName: "Asha Rao",
  googlePictureUrl: "https://lh3.example.com/a.jpg",
};

describe("nameError", () => {
  it("needs a name and caps its length", () => {
    expect(nameError("   ")).toBe("Enter your name");
    expect(nameError("x".repeat(PROFILE_NAME_MAX + 1))).toMatch(/Keep it to/);
    expect(nameError("  Asha  ")).toBeNull();
  });
});

describe("isDirty", () => {
  it("ignores spacing changes and notices a new name or photo", () => {
    expect(isDirty(" Asha ", { kind: "keep" }, user)).toBe(false);
    expect(isDirty("Asha R", { kind: "keep" }, user)).toBe(true);
    expect(isDirty("Asha", { kind: "none" }, user)).toBe(true);
  });
});

describe("previewPicture and draftSource", () => {
  it("shows the draft's photo", () => {
    expect(previewPicture({ kind: "keep" }, user)).toBe(user.pictureUrl);
    expect(previewPicture({ kind: "upload", uri: "file:///p.jpg", width: 900, height: 1200 }, user)).toBe("file:///p.jpg");
    expect(previewPicture({ kind: "google" }, user)).toBe(user.googlePictureUrl);
    expect(previewPicture({ kind: "none" }, user)).toBeNull();
    expect(draftSource({ kind: "keep" }, user)).toBe("custom");
    expect(draftSource({ kind: "upload", uri: "x", width: 1, height: 1 }, user)).toBe("custom");
    expect(draftSource({ kind: "google" }, user)).toBe("google");
  });
});

describe("googleNameOffer", () => {
  it("offers the Google name only when it differs", () => {
    expect(googleNameOffer("Asha", user)).toBe("Asha Rao");
    expect(googleNameOffer(" Asha  Rao ", user)).toBeNull();
    expect(googleNameOffer("Asha", { ...user, googleName: null })).toBeNull();
  });
});

describe("savePlan", () => {
  it("sends only what changed", () => {
    expect(savePlan("Asha", { kind: "keep" }, user)).toEqual({ upload: null, patch: {} });
    expect(savePlan(" Asha  K ", { kind: "none" }, user)).toEqual({ upload: null, patch: { name: "Asha K", picture: "none" } });
    expect(savePlan("Asha", { kind: "upload", uri: "file:///p.jpg", width: 900, height: 1200 }, user)).toEqual({ upload: { uri: "file:///p.jpg", width: 900, height: 1200 }, patch: {} });
  });

  it("stores the Google name as 'follow Google'", () => {
    expect(savePlan("Asha Rao", { kind: "keep" }, user).patch).toEqual({ name: null });
  });
});
