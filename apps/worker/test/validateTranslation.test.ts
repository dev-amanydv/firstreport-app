import { describe, expect, it } from "vitest";
import { namesIn } from "../src/pipeline/translate.js";
import { asciiDigits, nameAppears, scriptShare, validateTranslation } from "../src/pipeline/validateTranslation.js";
import type { Translation, TranslationSource } from "../src/prompts/translate.js";

const source: TranslationSource = {
  headline: "Delhi raises circle rates",
  text: "Delhi raises land rates from ₹53 lakh to ₹2 crore per acre, a 20% increase for 1,20,000 owners.",
  storyLabel: null,
  names: ["Delhi"],
  knownNames: { Delhi: "दिल्ली" },
  maxWords: 70,
};
const good: Translation = {
  headline: "दिल्ली में सर्किल रेट बढ़े",
  text: "दिल्ली में जमीन के रेट ₹53 लाख से बढ़कर ₹2 करोड़ प्रति एकड़ हुए, 120000 मालिकों के लिए 20% की बढ़ोतरी।",
  storyLabel: null,
  newNames: {},
};
const check = (change: Partial<Translation>, from: Partial<TranslationSource> = {}) =>
  validateTranslation("hi", { ...source, ...from }, { ...good, ...change });

describe("validateTranslation", () => {
  it("accepts a faithful translation, with Hindi digits or grouped numbers too", () => {
    expect(check({})).toEqual([]);
    expect(check({ text: good.text.replace("53", "५३").replace("120000", "1,20,000") })).toEqual([]);
  });

  it("takes a hyphen before the English unit", () => {
    expect(check({}, { text: source.text.replace("₹2 crore", "₹2-crore") })).toEqual([]);
  });

  it("takes the short English units, and still wants करोड़ for them", () => {
    const short = { text: source.text.replace("₹2 crore", "₹2cr") };
    expect(check({}, short)).toEqual([]);
    expect(check({ text: good.text.replace("₹2 करोड़", "₹2cr") }, short)).toEqual(['"crore" must be written as करोड़']);
    expect(check({}, { text: source.text.replace("₹2 crore", "2 creatures") }).join()).toContain("not a unit");
  });

  it("accepts either spelling of करोड़", () => {
    expect(check({ text: good.text.replace("ड़ प्रति", "\u095c प्रति") })).toEqual([]);
  });

  it("rejects missing, added and rescaled numbers", () => {
    expect(check({ text: good.text.replace("20%", "भारी") })).toEqual([expect.stringContaining("leaves out these numbers: 20")]);
    expect(check({ headline: "दिल्ली में 30 साल बाद रेट बढ़े" })).toEqual([expect.stringContaining("not in the English: 30")]);
    expect(check({ text: good.text.replace("लाख", "हजार") })).toEqual([expect.stringContaining('"lakh"')]);
  });

  it("rejects text over the limit or left in English", () => {
    expect(check({ text: `${good.text} ${"और ".repeat(70)}` })[0]).toContain("the limit is 70");
    expect(check({ headline: "Delhi circle rates दिल्ली" })).toEqual([expect.stringContaining('"headline" is not written')]);
  });

  it("wants every name, in the listed spelling or a new one", () => {
    expect(check({}, { knownNames: { Delhi: "देहली" } })).toEqual([expect.stringContaining("must appear in the text as देहली")]);
    expect(check({}, { knownNames: {} })).toEqual([expect.stringContaining("no entry for Delhi")]);
    expect(check({ newNames: { Delhi: "दिल्ली" } }, { knownNames: {} })).toEqual([]);
  });
});

describe("helpers", () => {
  it("reads Hindi digits and script", () => {
    expect(asciiDigits("hi", "१,२०,००० और 5")).toBe("1,20,000 और 5");
    expect(scriptShare("hi", "दिल्ली")).toBe(1);
    expect(scriptShare("hi", "Delhi")).toBe(0);
  });

  it("finds a name through its case endings", () => {
    expect(nameAppears("भारतीय सेना", "भारतीय सेनाओं ने")).toBe(true);
    expect(nameAppears("राहुल गांधी", "राहुल ने कहा")).toBe(false);
  });

  it("keeps only entities the text names, as whole words, once", () => {
    expect(namesIn(["Goa", "goa", "Vishnu Deo Sai", "AAP"], "Goa police question a leader aapologising")).toEqual(["goa"]);
  });
});
