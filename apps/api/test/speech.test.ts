import { describe, expect, it } from "vitest";
import { TTS_HEADLINE_PAUSE } from "@fr/shared";
import { audioHash, currentAudioHash, speakable, spokenMarkup } from "../src/tts/speech.js";

describe("speakable", () => {
  it("says rupee amounts the Indian way, after the number and its crore or lakh", () => {
    expect(speakable("A ₹500 crore project")).toBe("A 500 crore rupees project");
    expect(speakable("fined Rs 2.5 lakh.")).toBe("fined 2.5 lakh rupees.");
    expect(speakable("Rs. 5,000 each")).toBe("5,000 rupees each");
    expect(speakable("a ₹1.2 lakh crore budget")).toBe("a 1.2 lakh crore rupees budget");
    expect(speakable("INR 40 cr deal")).toBe("40 crore rupees deal");
  });

  it("keeps the sentence's full stop after a rupee amount", () => {
    expect(speakable("It cost ₹10 crore.")).toBe("It cost 10 crore rupees.");
  });

  it("says per cent, kilometres and versus", () => {
    expect(speakable("up 6.5% this year")).toBe("up 6.5 per cent this year");
    expect(speakable("40 km away at 120 kmph")).toBe("40 kilometres away at 120 kilometres per hour");
    expect(speakable("India vs Australia")).toBe("India versus Australia");
  });

  it("writes out short month names before a day", () => {
    expect(speakable("on Dec 3 and Sept. 14")).toBe("on December 3 and September 14");
    expect(speakable("the March rally")).toBe("the March rally");
  });

  it("spells out listed acronyms, plurals included, and leaves others as words", () => {
    expect(speakable("The CBI and ED questioned 3 MLAs")).toBe("The C B I and E D questioned 3 M L As");
    expect(speakable("ISRO launched it")).toBe("ISRO launched it");
    expect(speakable("Ed Sheeran sang")).toBe("Ed Sheeran sang");
  });

  it("says Hindi amounts in Hindi words", () => {
    expect(speakable("₹500 करोड़ की परियोजना")).toBe("500 करोड़ रुपये की परियोजना".normalize("NFC"));
    expect(speakable("₹1.2 लाख करोड़ का बजट")).toBe("1.2 लाख करोड़ रुपये का बजट".normalize("NFC"));
    expect(speakable("₹5,000 का जुर्माना")).toBe("5,000 रुपये का जुर्माना");
    expect(speakable("₹10 लाख रुपये मिले")).toBe("10 लाख रुपये मिले");
    expect(speakable("73.52% वोट, 40 किमी दूर")).toBe("73.52 प्रतिशत वोट, 40 किलोमीटर दूर");
  });

  it("ends a Hindi headline with a danda", () => {
    expect(spokenMarkup({ headline: "बारिश जारी", neutral: "मुंबई में बारिश हुई।" })).toBe(`बारिश जारी। ${TTS_HEADLINE_PAUSE} मुंबई में बारिश हुई।`);
  });

  it("turns dashes into a breath and keeps card text from opening a markup tag", () => {
    expect(speakable("Rain — and floods")).toBe("Rain, and floods");
    expect(speakable("a [pause long] trick")).toBe("a (pause long) trick");
    expect(speakable("well-known")).toBe("well-known");
  });
});

describe("spokenMarkup", () => {
  it("reads the headline, pauses, then reads the card", () => {
    expect(spokenMarkup({ headline: "Bridge collapses in Bihar", neutral: "Four people died." })).toBe(
      `Bridge collapses in Bihar. ${TTS_HEADLINE_PAUSE} Four people died.`,
    );
  });

  it("does not double the headline's own punctuation", () => {
    expect(spokenMarkup({ headline: "Who won?", neutral: "India." })).toBe(`Who won. ${TTS_HEADLINE_PAUSE} India.`);
  });
});

describe("audioHash", () => {
  it("changes with the text, the voice and the speaking rate", () => {
    const base = audioHash("Hello.", { name: "en-IN-Chirp3-HD-Aoede", speakingRate: 1 });
    expect(audioHash("Hello.", { name: "en-IN-Chirp3-HD-Aoede", speakingRate: 1 })).toBe(base);
    expect(audioHash("Hello!", { name: "en-IN-Chirp3-HD-Aoede", speakingRate: 1 })).not.toBe(base);
    expect(audioHash("Hello.", { name: "en-IN-Chirp3-HD-Charon", speakingRate: 1 })).not.toBe(base);
    expect(audioHash("Hello.", { name: "en-IN-Chirp3-HD-Aoede", speakingRate: 1.1 })).not.toBe(base);
  });

  it("is null for a card with no text", () => {
    expect(currentAudioHash({ headline: "x", neutral: null })).toBeNull();
  });
});
