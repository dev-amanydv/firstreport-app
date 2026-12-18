import { describe, expect, it, vi } from "vitest";
import { parseServiceAccount, ttsClientsFromEnv } from "../src/tts/clients.js";

const b64 = (value: object | string) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64");
const key = { type: "service_account", project_id: "fr", client_email: "tts@fr.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n" };
const r2 = {
  R2_ACCOUNT_ID: "acc",
  R2_ACCESS_KEY_ID: "id",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET: "firstreport-audio",
  R2_PUBLIC_BASE_URL: "https://audio.test",
};

describe("parseServiceAccount", () => {
  it("reads a base64 JSON key file", () => {
    expect(parseServiceAccount(b64(key))).toEqual({ client_email: key.client_email, private_key: key.private_key, project_id: "fr" });
  });

  it("refuses what is not a service account key", () => {
    expect(() => parseServiceAccount("not base64 json")).toThrow(/not base64 of a JSON key file/);
    expect(() => parseServiceAccount(b64({ ...key, type: "authorized_user" }))).toThrow(/not a service account key/);
    expect(() => parseServiceAccount(b64({ type: "service_account" }))).toThrow(/not a service account key/);
  });
});

describe("ttsClientsFromEnv", () => {
  it("is on only with the service account and every R2 setting", () => {
    expect(ttsClientsFromEnv({ GOOGLE_TTS_CREDENTIALS: b64(key), ...r2 })).not.toBeNull();
    expect(ttsClientsFromEnv({ ...r2 })).toBeNull();
    expect(ttsClientsFromEnv({ GOOGLE_TTS_CREDENTIALS: "REPLACE_ME", ...r2 })).toBeNull();
    expect(ttsClientsFromEnv({ GOOGLE_TTS_CREDENTIALS: b64(key), ...r2, R2_PUBLIC_BASE_URL: "" })).toBeNull();
  });

  it("turns read aloud off, without throwing, when the key is broken", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(ttsClientsFromEnv({ GOOGLE_TTS_CREDENTIALS: b64("{}"), ...r2 })).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^read aloud off: /));
    log.mockRestore();
  });
});
