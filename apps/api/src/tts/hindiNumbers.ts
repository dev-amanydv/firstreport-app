// Numbers in Hindi words, for the Hindi voice: it reads bare digits in English or gets them wrong.
// "9:50" → "नौ पचास", "4.8" → "चार दशमलव आठ", "1,50,000" → "एक लाख पचास हज़ार".

const TO_99 = (
  "शून्य एक दो तीन चार पाँच छह सात आठ नौ " +
  "दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस " +
  "बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस " +
  "तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस " +
  "चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास " +
  "पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ " +
  "साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर " +
  "सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी " +
  "अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी " +
  "नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे"
).split(" ");

const SCALES: [number, string][] = [
  [10_000_000, "करोड़"],
  [100_000, "लाख"],
  [1_000, "हज़ार"],
  [100, "सौ"],
];

function integer(n: number): string {
  if (n < 100) return TO_99[n]!;
  const [size, name] = SCALES.find(([scale]) => n >= scale)!;
  const rest = n % size;
  return `${integer(Math.floor(n / size))} ${name}${rest ? ` ${integer(rest)}` : ""}`;
}

const digits = (text: string) => [...text].map((digit) => TO_99[Number(digit)]).join(" ");

// One written number, commas and decimals allowed.
export function hindiNumber(written: string): string {
  const [whole = "", decimals] = written.replace(/,/g, "").split(".");
  // Phone numbers and codes: one digit at a time.
  if (whole.length > 9 || (whole.length > 1 && whole.startsWith("0"))) return digits(whole);
  const n = Number(whole);
  // 1999 is "उन्नीस सौ निन्यानवे"; with a comma (1,999) it is an amount.
  const year = !written.includes(",") && decimals === undefined && n >= 1100 && n <= 1999;
  const said = year ? `${integer(Math.floor(n / 100))} सौ${n % 100 ? ` ${integer(n % 100)}` : ""}` : integer(n);
  return decimals ? `${said} दशमलव ${digits(decimals)}` : said;
}

// Names that keep their English number in Hindi news.
const ENGLISH_NAMES: [RegExp, string][] = [
  [/(?:टी|T)-?20(?!\d)/g, "टी ट्वेंटी"],
  [/(?:जी|G)-?20(?!\d)/g, "जी ट्वेंटी"],
  [/(?:जी|G)-?7(?!\d)/g, "जी सेवन"],
  [/(?<!\d)5(?:जी|G)(?![\u0900-\u097F])/g, "फाइव जी"],
  [/(?<!\d)4(?:जी|G)(?![\u0900-\u097F])/g, "फोर जी"],
];

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const LARGE = "(?=\\s(?:सौ|हज़ार|हजार|लाख|करोड़|अरब|मिलियन|बिलियन))".normalize("NFC");
const re = (source: string) => new RegExp(source.normalize("NFC"), "g");

const HALVES: [RegExp, string][] = [
  [re(`(?<![\\d.,])1\\.50?${LARGE}`), "डेढ़"],
  [re(`(?<![\\d.,])2\\.50?${LARGE}`), "ढाई"],
];
const SIXTH: [RegExp, string][] = [
  [re("(?<!\\d)6(?:ठा|वां|वाँ)"), "छठा"],
  [re("(?<!\\d)6(?:ठे|वें)"), "छठे"],
  [re("(?<!\\d)6(?:ठी|वीं)"), "छठी"],
];

// Every number in a Hindi text, in words.
export function hindiNumbers(text: string): string {
  let said = text.normalize("NFC").replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966));
  for (const [pattern, words] of [...ENGLISH_NAMES, ...HALVES, ...SIXTH]) said = said.replace(pattern, words);
  return (
    said
      // The time: hour, then minutes.
      .replace(/(?<!\d)(\d{1,2}):(\d{2})(?!\d)/g, (_m, hour: string, minute: string) => {
        const past = Number(minute);
        return `${integer(Number(hour))}${past ? ` ${integer(past)}` : ""}`;
      })
      // Cricket's 191/5 is "एक सौ इक्यानवे पर पाँच"; 1/3 is a fraction; 24/7 is just said.
      .replace(/(?<![\d/])(\d{1,3})\/(\d{1,3})(?![\d/])/g, (_m, a: string, b: string) => {
        const between = Number(a) < Number(b) ? " बटा " : Number(a) > 24 && Number(b) <= 10 ? " पर " : " ";
        return hindiNumber(a) + between + hindiNumber(b);
      })
      // 2026-27 is a season, 10-15 a range, 2-0 a score.
      .replace(/(?<![\d,.-])(\d[\d,]*(?:\.\d+)?)[-–](\d[\d,]*(?:\.\d+)?)(?![\d-])/g, (_m, a: string, b: string) => {
        const [from, to] = [Number(a.replace(/,/g, "")), Number(b.replace(/,/g, ""))];
        return `${hindiNumber(a)}${from < to ? " से " : " "}${hindiNumber(b)}`;
      })
      .replace(/(^|\s)-(?=\d)/g, "$1माइनस ")
      // A comma that ends a clause is not part of the number. "5वें" stays one word, "130जे" becomes two.
      .replace(new RegExp(`(${NUMBER})([\\u0900-\\u097FA-Za-z]*)`, "g"), (_m, written: string, after: string) => {
        const comma = written.endsWith(",") ? "," : "";
        const gap = after && !/^(?:वां|वाँ|वें|वीं|वे|वी)$/.test(after) ? " " : "";
        return `${hindiNumber(written)}${comma}${gap}${after}`;
      })
      .normalize("NFC")
  );
}
