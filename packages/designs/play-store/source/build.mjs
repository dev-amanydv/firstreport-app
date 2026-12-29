// Builds the Google Play feature graphic and phone screenshots. See ../README.md.
//   node packages/designs/play-store/source/build.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url)), OUT = dirname(SRC), TMP = mkdtempSync(join(tmpdir(), "fr-store-"));
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const file = (p) => pathToFileURL(join(SRC, p)).href;
const W = 1080, H = 1920;

const CREAM = "#FFF4E3", INK = "#17140F";
// dark: the app's status bar needs light icons.
const PANELS = [
  { out: "1-news-in-60-words", screen: "1-card", bg: ["#D24A38", "#B53325"], text: CREAM, title: "The news,<br>in 60 words" },
  { out: "2-timeline", screen: "2-timeline", bg: ["#F6E7CF", "#EBCFA6"], text: INK, title: "See how each<br>story unfolded", dark: true },
  { out: "3-story-so-far", screen: "3-story-so-far", bg: ["#4C7196", "#2E4C6E"], text: CREAM, title: "Catch up on the<br>story so far", dark: true },
  { out: "4-local-news", screen: "4-local", bg: ["#6E4380", "#472A60"], text: CREAM, title: "News from your<br>city and state" },
  { out: "5-english-hindi", screen: "5-hindi", bg: ["#2B8291", "#17596C"], text: CREAM, title: "Read in English<br>or <span class=hi>हिंदी</span>" },
  { out: "6-driving-mode", screen: "6-driving", bg: ["#F3B24F", "#E0902F"], text: INK, title: "Headlines read<br>aloud as you drive", dark: true },
  { out: "7-daily-quiz", screen: "7-quiz", bg: ["#2C7F5B", "#175A3F"], text: CREAM, title: "Five questions on<br>the day’s news" },
  { out: "8-explore", screen: "8-explore", bg: ["#D24A38", "#B53325"], text: CREAM, title: "Explore stories<br>as they develop" },
];

const PHONE = { w: 700, h: Math.round((700 * 2408) / 1080), top: 326 };
// The logo's four speed lines: tapered, pointing left, trailing from the thing in front.
const speed = (x, y, len, thick, gap, fill, op) =>
  [0.72, 1, 0.97, 0.76].map((k, i) => { const cy = y + i * gap; return `<path d="M${x} ${cy - thick / 2} L${x - len * k} ${cy + (i - 1.5) * 5} L${x} ${cy + thick / 2}Z" fill="${fill}" opacity="${op}"/>`; }).join("");
// Clean status bar, as Play asks: no carrier, no notifications, full battery and signal.
const status = (light) => { const c = light ? "#FFFFFF" : INK; return `<svg class="status" viewBox="0 0 1080 68"><text x="78" y="49" font-family="Roboto,Helvetica Neue,Arial" font-weight="500" font-size="37" fill="${c}">10:00</text>
  <path d="M868 47 L844 21 A34 34 0 0 1 892 21Z" fill="${c}"/><path d="M906 47 H936 V17Z" fill="${c}"/><rect x="956" y="20" width="44" height="26" rx="7" fill="${c}"/><rect x="1002" y="28" width="5" height="10" rx="2" fill="${c}"/></svg>`; };

const fonts = `@font-face{font-family:NR;src:url(${file("fonts/Newsreader-Headline-600.ttf")})}@font-face{font-family:ND;src:url(${file("fonts/NotoSerifDevanagari-600.ttf")})}*{margin:0;box-sizing:border-box}`;
const grain = `<svg style="position:absolute;inset:0;width:100%;height:100%;opacity:.13;mix-blend-mode:soft-light"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;

const screenshots = `<!doctype html><meta charset=utf8><style>${fonts}
body{width:${W * PANELS.length}px;height:${H}px;position:relative;overflow:hidden}
.p{position:absolute;top:0;width:${W}px;height:${H}px;overflow:hidden}
h1{position:absolute;z-index:2;left:0;right:0;top:78px;text-align:center;font:600 100px/1.02 NR,ND;letter-spacing:-2.4px}
.hi{font-family:ND;font-size:86px;letter-spacing:0}
.phone{position:absolute;left:${(W - PHONE.w) / 2}px;top:${PHONE.top}px;width:${PHONE.w}px;height:${PHONE.h}px;border-radius:58px;overflow:hidden;background:#000;
 box-shadow:0 0 0 9px #14110d,0 0 0 10.5px rgba(255,255,255,.22),0 40px 80px -12px rgba(20,8,4,.5),0 12px 26px rgba(20,8,4,.28)}
.phone img{width:100%;display:block}.status{position:absolute;left:0;top:0;width:100%}
.lines{position:absolute;inset:0}</style><body>
${PANELS.map((p, i) => {
  // Lines from this phone, and the tips of the next phone's, so the set reads as one strip.
  const x = (W - PHONE.w) / 2 + 4, c = p.text === INK ? "#C43D2F" : "#FFFFFF", o = p.text === INK ? 0.2 : 0.17, y = (n) => [760, 1180, 560, 1010, 700, 1240, 860, 620][n % 8];
  return `<section class="p" style="left:${i * W}px;background:radial-gradient(120% 80% at 50% 30%,${p.bg[0]},${p.bg[1]})">
  <svg class="lines" viewBox="0 0 ${W} ${H}">${speed(x, y(i), 900, 62, 104, c, o)}${i < PANELS.length - 1 ? speed(x + W, y(i + 1), 900, 62, 104, c, o) : ""}</svg>${grain}
  <h1 style="color:${p.text}">${p.title}</h1><div class="phone"><img src="${file(`screens/${p.screen}.png`)}">${status(p.dark)}</div></section>`;
}).join("")}`;

// The feature graphic: news cards, no phone (Play discourages device imagery) and no logo (it sits beside the icon).
// Cut under the headline: outlets' names are their trademarks and "22 min ago" would date the graphic.
// tall: where the capture is cut; the card goes on a little in plain white, for an even bottom margin.
const card = (screen, x, y, w, rot, z, tall = 1.017) => `<div class="c" style="left:${x}px;top:${y}px;width:${w}px;height:${w * (tall + 0.035)}px;transform:rotate(${rot}deg);z-index:${z}"><div style="position:relative;overflow:hidden;height:${w * tall}px"><img src="${file(`screens/${screen}.png`)}" style="width:${(w * 1080) / 1036}px;left:${(-w * 22) / 1036}px;top:${(-w * 191) / 1036}px"></div></div>`;
const feature = `<!doctype html><meta charset=utf8><style>${fonts}
body{width:1024px;height:500px;position:relative;overflow:hidden;background:radial-gradient(90% 130% at 66% 45%,#E2604A,#C43D2F 48%,#A92C20)}
h1{position:absolute;z-index:9;left:104px;top:155px;font:600 62px/1.03 NR;letter-spacing:-1.5px;color:${CREAM}}
.c{position:absolute;border-radius:20px;overflow:hidden;background:#fff;box-shadow:0 22px 44px -8px rgba(60,10,4,.5),0 4px 12px rgba(60,10,4,.25)}.c img{position:absolute}
svg.l{position:absolute;inset:0}</style><body>
<svg class="l" viewBox="0 0 1024 500">${speed(600, 120, 640, 44, 84, "#fff", 0.13)}</svg>${grain}
<h1>The whole story,<br>not just<br>the headline</h1>
${card("4-local", 812, 112, 272, 11, 1)}${card("x-train", 706, 90, 296, 5, 2, 1.034)}${card("1-card", 564, 78, 328, -3, 3)}`;

function shoot(name, html, w, h) {
  const page = join(TMP, `${name}.html`), png = join(TMP, `${name}.png`);
  writeFileSync(page, html);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", `--user-data-dir=${join(TMP, "chrome")}`, `--window-size=${w},${h}`, "--force-device-scale-factor=1", "--virtual-time-budget=4000", `--screenshot=${png}`, pathToFileURL(page).href], { stdio: "ignore" });
  return png;
}
const crop = (png, w, h, x, out) => execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", `crop=${w}:${h}:${x}:0`, "-pix_fmt", "rgb24", join(OUT, out)]);

crop(shoot("feature", feature, 1024, 500), 1024, 500, 0, "feature-graphic.png");
const strip = shoot("strip", screenshots, W * PANELS.length, H);
PANELS.forEach((p, i) => crop(strip, W, H, i * W, `screenshots/${p.out}.png`));
console.log("Built", PANELS.length, "screenshots and the feature graphic in", OUT);
