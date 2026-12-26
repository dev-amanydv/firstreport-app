import { AwsClient } from "aws4fetch";
import { JWT } from "google-auth-library";
import { TTS_AUDIO_CACHE_SECONDS, TTS_PRONUNCIATIONS, TTS_TIMEOUT_MS } from "@fr/shared";
import type { Voice } from "./speech.js";

// The two outside services read aloud needs. Injected into the server, so tests pass fakes.
export type Synthesize = (markup: string, voice: Voice) => Promise<Buffer>;
// Stores the MP3 at key and answers with its public URL.
export type Upload = (key: string, mp3: Buffer) => Promise<string>;
export type TtsClients = { synthesize: Synthesize; upload: Upload };

// Google said no before making any sound: nothing sent, or a 4xx answer.
export class TtsNotBilled extends Error {}

export type ServiceAccount = { client_email: string; private_key: string; project_id?: string };

// GOOGLE_TTS_CREDENTIALS: the service account's JSON key file, base64-encoded on one line so it fits in .env
// (`base64 -i key.json | tr -d '\n'`). Throws with a readable message when it is not one.
export function parseServiceAccount(base64: string): ServiceAccount {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(base64.trim(), "base64").toString("utf8"));
  } catch {
    throw new Error("GOOGLE_TTS_CREDENTIALS is not base64 of a JSON key file");
  }
  const key = parsed as Partial<ServiceAccount> & { type?: string };
  if (key.type !== "service_account" || !key.client_email || !key.private_key) {
    throw new Error("GOOGLE_TTS_CREDENTIALS is not a service account key (type, client_email, private_key)");
  }
  return { client_email: key.client_email, private_key: key.private_key, project_id: key.project_id };
}

// Google Cloud Text-to-Speech, Chirp 3 HD, synchronous REST call. The API refuses API keys, so it signs in as a
// service account; google-auth-library caches the access token and renews it before it expires.
export function googleSynthesize(serviceAccount: ServiceAccount): Synthesize {
  const auth = new JWT({
    email: serviceAccount.client_email,
    key: serviceAccount.private_key,
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });
  return async (markup, voice) => {
    const token = await auth.getAccessToken().then(
      (answer) => answer.token,
      (error: unknown) => {
        throw new TtsNotBilled(`google tts sign-in: ${error instanceof Error ? error.message : String(error)}`);
      },
    );
    if (!token) throw new TtsNotBilled("google tts: no access token for the service account");
    const input: Record<string, unknown> = { markup };
    if (TTS_PRONUNCIATIONS.length) {
      input.customPronunciations = {
        pronunciations: TTS_PRONUNCIATIONS.map(({ phrase, ipa }) => ({
          phrase,
          phoneticEncoding: "PHONETIC_ENCODING_IPA",
          pronunciation: ipa,
        })),
      };
    }
    const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        input,
        // "hi-IN-Chirp3-HD-Kore" speaks hi-IN.
        voice: { languageCode: voice.name.slice(0, 5), name: voice.name },
        audioConfig: { audioEncoding: "MP3", speakingRate: voice.speakingRate, volumeGainDb: voice.volumeGainDb },
      }),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
    if (!response.ok) {
      const message = `google tts ${response.status}: ${(await response.text()).slice(0, 300)}`;
      throw response.status < 500 ? new TtsNotBilled(message) : new Error(message);
    }
    const { audioContent } = (await response.json()) as { audioContent?: string };
    if (!audioContent) throw new Error("google tts: no audioContent");
    return Buffer.from(audioContent, "base64");
  };
}

type R2Settings = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicBaseUrl: string };

// Stores bytes at key in the public bucket and answers with their public URL. Used by read aloud and by ad images.
export type R2Put = (key: string, body: Buffer, contentType: string, cacheSeconds: number) => Promise<string>;

// Cloudflare R2 through its S3-compatible API, signed with aws4fetch. Everything stored is immutable: a new
// version always gets a new key.
export function r2Put({ accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl }: R2Settings): R2Put {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  return async (key, body, contentType, cacheSeconds) => {
    const response = await client.fetch(`${endpoint}/${key}`, {
      method: "PUT",
      body: new Uint8Array(body),
      headers: { "Content-Type": contentType, "Cache-Control": `public, max-age=${cacheSeconds}, immutable` },
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`r2 put ${response.status}: ${(await response.text()).slice(0, 300)}`);
    return `${publicBaseUrl.replace(/\/+$/, "")}/${key}`;
  };
}

export function r2Upload(settings: R2Settings): Upload {
  const put = r2Put(settings);
  return (key, mp3) => put(key, mp3, "audio/mpeg", TTS_AUDIO_CACHE_SECONDS);
}

const configured = (value: string | undefined) => (value && value !== "REPLACE_ME" ? value : undefined);

function r2SettingsFromEnv(env: NodeJS.ProcessEnv): R2Settings | null {
  const accountId = configured(env.R2_ACCOUNT_ID);
  const accessKeyId = configured(env.R2_ACCESS_KEY_ID);
  const secretAccessKey = configured(env.R2_SECRET_ACCESS_KEY);
  const bucket = configured(env.R2_BUCKET);
  const publicBaseUrl = configured(env.R2_PUBLIC_BASE_URL);
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl };
}

// The bucket on its own (ad images), or null while an R2_* setting is missing.
export function r2PutFromEnv(env: NodeJS.ProcessEnv = process.env): R2Put | null {
  const settings = r2SettingsFromEnv(env);
  return settings ? r2Put(settings) : null;
}

// Both clients from the environment, or null (read aloud off) when any setting is missing.
export function ttsClientsFromEnv(env: NodeJS.ProcessEnv = process.env): TtsClients | null {
  const credentials = configured(env.GOOGLE_TTS_CREDENTIALS);
  const settings = r2SettingsFromEnv(env);
  if (!credentials || !settings) return null;
  // A broken key turns read aloud off rather than stopping the API.
  let serviceAccount: ServiceAccount;
  try {
    serviceAccount = parseServiceAccount(credentials);
  } catch (error) {
    console.error(`read aloud off: ${(error as Error).message}`);
    return null;
  }
  return { synthesize: googleSynthesize(serviceAccount), upload: r2Upload(settings) };
}
