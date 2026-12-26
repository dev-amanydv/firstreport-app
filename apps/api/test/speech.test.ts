import { describe, expect, it } from "vitest";
import { TTS_HEADLINE_PAUSE } from "@fr/shared";
import { hindiNumber } from "../src/tts/hindiNumbers.js";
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

  it("says Hindi amounts and numbers in Hindi words", () => {
    const cases = {
      "₹500 करोड़ की परियोजना": "पाँच सौ करोड़ रुपये की परियोजना",
      "₹1.2 लाख करोड़ का बजट": "एक दशमलव दो लाख करोड़ रुपये का बजट",
      "₹2.5 करोड़, 1.5 लाख लोग": "ढाई करोड़ रुपये, डेढ़ लाख लोग",
      "₹5,000 का जुर्माना": "पाँच हज़ार रुपये का जुर्माना",
      "₹10 लाख रुपये मिले": "दस लाख रुपये मिले",
      "$50 मिलियन का सौदा": "पचास मिलियन डॉलर का सौदा",
      "73.52% वोट, 40 किमी दूर": "तिहत्तर दशमलव पाँच दो प्रतिशत वोट, चालीस किलोमीटर दूर",
      "रात 9:53 बजे, सुबह 9:50 और 10:00 बजे": "रात नौ तिरपन बजे, सुबह नौ पचास और दस बजे",
      "24 दिसंबर 2026": "चौबीस दिसंबर दो हज़ार छब्बीस",
      "1999 में 1,999 लोग": "उन्नीस सौ निन्यानवे में एक हज़ार नौ सौ निन्यानवे लोग",
      "1,50,000 और 2,34,56,789": "एक लाख पचास हज़ार और दो करोड़ चौंतीस लाख छप्पन हज़ार सात सौ नवासी",
      "भारत 191/5, सीरीज में 2-0 की बढ़त": "भारत एक सौ इक्यानवे पर पाँच, सीरीज में दो शून्य की बढ़त",
      "10-15 लोग, 2026-27 सत्र": "दस से पंद्रह लोग, दो हज़ार छब्बीस सत्ताईस सत्र",
      "5वें दिन, 6वीं बार, 21वीं सदी": "पाँचवें दिन, छठी बार, इक्कीसवीं सदी",
      "टी20 और 5जी": "टी ट्वेंटी और फाइव जी",
      "सी-130जे, 28-अंडर-पार": "सी-एक सौ तीस जे, अट्ठाईस-अंडर-पार",
      "2024, 2025 और 2026.": "दो हज़ार चौबीस, दो हज़ार पच्चीस और दो हज़ार छब्बीस.",
      "-5 डिग्री, ४० लोग": "माइनस पाँच डिग्री, चालीस लोग",
      "फोन 9876543210": "फोन नौ आठ सात छह पाँच चार तीन दो एक शून्य",
    };
    for (const [written, said] of Object.entries(cases)) expect(speakable(written)).toBe(said.normalize("NFC"));
  });

  it("has a different word for every number to 99", () => {
    const words = Array.from({ length: 100 }, (_, n) => hindiNumber(String(n)));
    expect(new Set(words).size).toBe(100);
    expect(words.every(Boolean)).toBe(true);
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
