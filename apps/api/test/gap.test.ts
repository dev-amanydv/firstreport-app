import { describe, expect, it } from "vitest";
import { withEndGap } from "../src/tts/gap.js";

describe("withEndGap", () => {
  it("adds whole silent frames after a Chirp MP3", () => {
    const speech = Buffer.concat([Buffer.from("fff344c4", "hex")], 96);
    const joined = withEndGap(speech, 240);
    expect(joined).toHaveLength(96 * 11);
    expect(joined.subarray(0, 96).equals(speech)).toBe(true);
    for (let at = 96; at < joined.length; at += 96) expect(joined.subarray(at, at + 4).toString("hex")).toBe("fff344c4");
  });

  it("leaves any other format alone", () => {
    const other = Buffer.from("ID3 something else");
    expect(withEndGap(other)).toBe(other);
  });
});
