import { TTS_END_GAP_MS } from "@fr/shared";

// The silence after a clip, so driving mode's stories do not run into each other. Chirp drops a [pause] tag at
// the end of the text, so silent MP3 frames are added to the file instead (they cost no characters).

// One silent frame in the format Chirp answers in: MPEG-2 Layer III, 24 kHz, mono, 32 kbit/s. 96 bytes, 24 ms.
// The header and side information say "no audio data"; the rest is padding.
const FRAME_BYTES = 96;
const FRAME_MS = 24;
const HEADER = Buffer.from("fff344c4", "hex");
const SILENT_FRAME = Buffer.concat([HEADER, Buffer.from("000000034800000000", "hex")], FRAME_BYTES);

export function withEndGap(mp3: Buffer, gapMs = TTS_END_GAP_MS): Buffer {
  // Another format (Google changed its output) is left as it is: no gap is better than a broken file.
  if (!mp3.subarray(0, 3).equals(HEADER.subarray(0, 3))) return mp3;
  return Buffer.concat([mp3, ...Array<Buffer>(Math.round(gapMs / FRAME_MS)).fill(SILENT_FRAME)]);
}
