import { AwsClient } from "aws4fetch";
import { TTS_AUDIO_CACHE_SECONDS, TTS_LANGUAGE, TTS_PRONUNCIATIONS, TTS_TIMEOUT_MS } from "@fr/shared";
import type { Voice } from "./speech.js";

// The two outside services read aloud needs. Injected into the server, so tests pass fakes.
export type Synthesize = (markup: string, voice: Voice) => Promise<Buffer>;
// Stores the MP3 at key and answers with its public URL.
export type Upload = (key: string, mp3: Buffer) => Promise<string>;
export type TtsClients = { synthesize: Synthesize; upload: Upload };

// Google Cloud Text-to-Speech, Chirp 3 HD, synchronous REST call with an API key (no service-account file).
export function googleSynthesize(apiKey: string): Synthesize {
  return async (markup, voice) => {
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
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
      body: JSON.stringify({
        input,
        voice: { languageCode: TTS_LANGUAGE, name: voice.name },
        audioConfig: { audioEncoding: "MP3", speakingRate: voice.speakingRate },
      }),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`google tts ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const { audioContent } = (await response.json()) as { audioContent?: string };
    if (!audioContent) throw new Error("google tts: no audioContent");
    return Buffer.from(audioContent, "base64");
  };
}

type R2Settings = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicBaseUrl: string };

// Cloudflare R2 through its S3-compatible API, signed with aws4fetch.
export function r2Upload({ accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl }: R2Settings): Upload {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  return async (key, mp3) => {
    const response = await client.fetch(`${endpoint}/${key}`, {
      method: "PUT",
      body: new Uint8Array(mp3),
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": `public, max-age=${TTS_AUDIO_CACHE_SECONDS}, immutable`,
      },
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`r2 put ${response.status}: ${(await response.text()).slice(0, 300)}`);
    return `${publicBaseUrl.replace(/\/+$/, "")}/${key}`;
  };
}

const configured = (value: string | undefined) => (value && value !== "REPLACE_ME" ? value : undefined);

// Both clients from the environment, or null (read aloud off) when any setting is missing.
export function ttsClientsFromEnv(env: NodeJS.ProcessEnv = process.env): TtsClients | null {
  const apiKey = configured(env.GOOGLE_TTS_API_KEY);
  const accountId = configured(env.R2_ACCOUNT_ID);
  const accessKeyId = configured(env.R2_ACCESS_KEY_ID);
  const secretAccessKey = configured(env.R2_SECRET_ACCESS_KEY);
  const bucket = configured(env.R2_BUCKET);
  const publicBaseUrl = configured(env.R2_PUBLIC_BASE_URL);
  if (!apiKey || !accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) return null;
  return {
    synthesize: googleSynthesize(apiKey),
    upload: r2Upload({ accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl }),
  };
}
