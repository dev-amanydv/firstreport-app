// The nine sets. Each: one colour, one phone, one piece of the app lifted out of it, one object that carries the idea.
// Positions are in units of 100 px from the middle of the image; z comes towards the viewer. See tracer.js.
import { field } from "./tracer.js";
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("missing " + src)); i.src = src; });
// Captures, with our rendered pictures in the photo slots: picture, x, y, width, height, corner radius, dimmed by an open sheet.
const SLOTS = { "1-card": [["rocket", 22, 192, 1036, 0, 60]], "x-train": [["train", 22, 192, 1036, 0, 60]], "4-local": [["metro", 22, 192, 1036, 0, 60]], "5-hindi": [["wind", 22, 192, 1036, 0, 60]],
  "2-timeline": [["rocket", 22, 192, 1036, 658, 60, 0.357]], "3-story-so-far": [["train", 22, 192, 1036, 672, 60, 0.357, 602]],
  "8-explore": [["train", 45, 994, 731, 366, 48], ["rocket", 810, 994, 731, 366, 48], ["rocket", 788, 1947, 202, 202, 36]] };
const cache = {};
const shot = (n) => (cache[n] ??= (async () => { const im = await load(`screens/${n}.png`), arts = await Promise.all((SLOTS[n] ?? []).map(([a]) => load(`art/${a}.jpg`)));
  return canvas(im.width, im.height, (x) => { x.drawImage(im, 0, 0); const px = x.getImageData(0, 0, im.width, im.height).data;
    (SLOTS[n] ?? []).forEach(([, X, Y, W, H, R, dim, sheet], i) => { if (!H) { let y = 800; const white = (r) => { for (let c = 40; c < 1040; c += 4) if (px[(r * im.width + c) * 4] < 254) return false; return true; }; while (!white(y) || !white(y + 6)) y++; H = y - Y; }
      const a = arts[i], k = Math.max(W / a.width, H / a.height), square = W === H; x.save(); x.beginPath(); x.roundRect(X - 1, Y - 1, W + 2, H + 1, square ? R : [R, R, 0, 0]); x.clip(); if (sheet) { x.beginPath(); x.rect(0, 0, 1080, 2408); x.roundRect(0, sheet, 1080, 1900, 84); x.clip("evenodd"); }
      x.drawImage(a, X - 1 + (W - a.width * k) / 2, Y - 1 + (H - a.height * k) / 2, a.width * k + 2, a.height * k + 2); if (dim) { x.fillStyle = `rgba(0,0,0,${dim})`; x.fillRect(X, Y, W, H); } x.restore(); }); }); })());
const canvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; draw(x, w, h); return c; };

const ANDROID = globalThis.location?.search.includes("android"); // a neutral phone with a round camera (build.mjs --android)
// A capture on the 1320 x 2868 display: moved down to clear the island, with a clean status bar.
const SW = 1080, SH = 2346, DOWN = 74;
export const screen = async (name, { light = false, down = DOWN, edit } = {}) => { const im = await shot(name); return canvas(SW, SH, (x) => {
  x.drawImage(im, 0, 0, SW, 1, 0, 0, SW, down + 1); x.drawImage(im, 0, down); edit?.(x, im);
  x.fillStyle = "#000"; x.beginPath(); if (ANDROID) x.arc(SW / 2, 77, 30, 0, 7); else x.roundRect(SW / 2 - 110, 34, 220, 86, 43); x.fill();
  const L = ANDROID ? SW / 2 : SW / 2 + 66, g = x.createRadialGradient(L, 77, 2, L, 77, 21); g.addColorStop(0, "#27324d"); g.addColorStop(0.45, "#0d1220"); g.addColorStop(1, "#050507"); x.fillStyle = g; x.beginPath(); x.arc(L, 77, 20, 0, 7); x.fill();
  const c = light ? "#fff" : "#17140F"; x.fillStyle = c; x.font = ANDROID ? "500 42px Roboto,'Helvetica Neue'" : "600 43px -apple-system,'SF Pro Text','Helvetica Neue'"; x.textAlign = "center"; x.fillText("9:41", 196, 92);
  [15, 21, 27, 33].forEach((h, i) => { x.beginPath(); x.roundRect(806 + i * 13, 93 - h, 9, h, 3); x.fill(); });
  x.lineWidth = 6.5; x.strokeStyle = c; x.lineCap = "butt"; [[35, 1], [22.5, 1]].forEach(([r]) => { x.beginPath(); x.arc(892, 95, r, -Math.PI * 0.76, -Math.PI * 0.24); x.stroke(); }); x.beginPath(); x.moveTo(892, 95); x.arc(892, 95, 13, -Math.PI * 0.77, -Math.PI * 0.23); x.fill();
  x.globalAlpha = 0.4; x.lineWidth = 3; x.beginPath(); x.roundRect(937, 61, 62, 32, 10); x.stroke(); x.beginPath(); x.roundRect(1002, 71, 5, 12, 2); x.fill(); x.globalAlpha = 1; x.beginPath(); x.roundRect(942, 66, 52, 22, 6); x.fill();
}); };
export const crop = async (name, X, Y, W, H, edit) => { const im = await shot(name); return canvas(W, H, (x) => { x.drawImage(im, X, Y, W, H, 0, 0, W, H); edit?.(x, W, H); }); };
export const letter = (s, font, size = 0.8, dy = 0) => field((x, n) => { x.font = `${font.replace("$", Math.round(n * size) + "px")}`; x.textAlign = "center"; x.textBaseline = "alphabetic"; const m = x.measureText(s); x.fillText(s, n / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, n / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 + dy * n); });

// The logo's four tapered speed lines, as solid rods.
const speed = (x, y, z, len, thick, gap, m) => [0.72, 1, 0.97, 0.76].map((k, i) => ({ type: "rod", at: [x, y - i * gap, z], a: [0, 0, 0], b: [-len * k, (1.5 - i) * 0.05, 0], r1: thick, r2: 0.02, ...m }));
const key = (p, at = [-13, 17, 24], size = [13, 13]) => ({ at, size, power: [p, p * 0.98, p * 0.95] });
const S = [1080, 1920];

// A studio: a big soft key light, a tall strip on each side to draw the phone's metal edge, and a low fill.
const studio = (p = 15, more = []) => [key(p), { at: [19, 2, 9], size: [4, 22], power: [11, 11, 11] }, { at: [-19, -4, 7], size: [3, 20], power: [8, 8, 8.4] }, ...more];
const SILVER = "#C9CBD0", GRAPHITE = "#74777E";
// Takes empty rows out of a capture, so a full screen fits the slightly shorter display.
const cut = (y, n) => (x, im) => { x.drawImage(im, 0, y + n, SW, 2408 - y - n, 0, y + DOWN, SW, 2408 - y - n); };
// Clears the place on the phone that a lifted piece came from, so nothing is said twice.
const clear = (y, h, c = "#fff") => (x) => { x.fillStyle = c; x.fillRect(0, y + DOWN, SW, h); };
// A card cut under its headline (the outlet row below is their name), with an even white margin.
const head = (n, end = 1246) => crop(n, 22, 191, 1036, end - 191 + 44, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, end - 191, w, h); });
const row = (y) => crop("2-timeline", 40, y - 115, 1010, 230, (x) => { x.fillStyle = "#fff"; x.fillRect(208, 0, 84, 230); });
const RED = "#CE3324", ROD = { color: "#E04432", rough: 0.2 };

export const SCENES = [
  { out: "1-news-in-60-words", size: S, title: "The news,<br>in 60 words", ink: "#FFFFFF", color: RED, wallZ: -4.6, lights: studio(),
    textures: async () => [await screen("x-train"), await crop("1-card", 22, 191, 1036, 2027)], fields: async () => [],
    objects: [
      { type: "phone", at: [1.05, -3.3, -1], rot: [3, -21, -6], tex: 0, frame: SILVER, glow: 0.4 },
      { type: "card", at: [-1.2, -4.35, 3], rot: [2, 11, 3.5], w: 6.9, h: 13.5, r: 0.4, t: 0.07, tex: 1, glow: 0.42 },
      ...speed(-1.4, 4.0, -2.4, 9, 0.21, 1.05, ROD),
    ] },
  { out: "2-timeline", size: S, title: "See how each<br>story unfolded", ink: "#FFFFFF", color: "#1B3768", wallZ: -4.2, lights: studio(16),
    textures: async () => [await screen("2-timeline", { light: true, edit: clear(1045, 1363) }), await row(1520), await row(1757), await row(1994), await row(2224)], fields: async () => [],
    objects: [
      { type: "phone", at: [1.25, -2.35, -1.4], rot: [2, -16, 0], tex: 0, frame: SILVER, glow: 0.4 },
      { type: "rod", at: [-4.3, 0, 2.4], a: [0, -12, 0], b: [0, 0.05, 0], r1: 0.075, color: "#E9EDF5", rough: 0.2 },
      ...[0, 1, 2, 3].flatMap((i) => [
        { type: "ball", at: [-4.3, -1.35 - i * 2.13, 2.4], r: i === 3 ? 0.42 : 0.26, color: i === 3 ? "#E03A28" : "#FFFFFF", rough: 0.12 },
        { type: "card", at: [0.5 + i * 0.1, -1.35 - i * 2.13, 2.4 + i * 0.4], rot: [0, 5, 0], w: 8.3, h: 1.89, r: 0.36, t: 0.07, tex: i + 1, glow: 0.42 },
      ]),
    ] },
  { out: "3-story-so-far", size: S, title: "Catch up on the<br>story so far", ink: "#1A1714", color: "#E4E1DC", wallZ: -5, lights: studio(13.5),
    textures: async () => [await screen("3-story-so-far", { light: true, edit: clear(660, 1748) }), await crop("3-story-so-far", 22, 796, 1036, 1526), await head("1-card"), await head("4-local"), await head("x-train", 1262)], fields: async () => [],
    objects: [
      { type: "card", at: [-2.75, 1.1, -2.6], rot: [0, 6, 17], w: 5, h: 5.3, r: 0.32, t: 0.06, tex: 2, glow: 0.42 },
      { type: "card", at: [2.75, 1.0, -2.9], rot: [0, -6, -17], w: 5, h: 5.3, r: 0.32, t: 0.06, tex: 3, glow: 0.42 },
      { type: "card", at: [0, 2.3, -3.4], rot: [0, 0, 0], w: 5, h: 5.3, r: 0.32, t: 0.06, tex: 4, glow: 0.42 },
      { type: "phone", at: [0, -5.6, -0.6], rot: [6, 0, 0], tex: 0, frame: GRAPHITE, glow: 0.4 },
      { type: "card", at: [0, -7.1, 2.0], rot: [3, 0, 0], w: 8.4, h: 12.37, r: 0.42, t: 0.08, tex: 1, glow: 0.42 },
    ] },
  { out: "4-local-news", size: S, title: "News from your<br>city and state", ink: "#FFFFFF", color: "#0A6664", wallZ: -4.2, lights: studio(16),
    textures: async () => [await screen("4-local", { edit: clear(862, 640) }), await crop("4-local", 40, 860, 1000, 412, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 374, w, h); })], fields: async () => [],
    objects: [
      { type: "phone", at: [-0.75, -3.4, -1], rot: [2, 17, 5], scale: 1.02, tex: 0, frame: SILVER, glow: 0.4 },
      { type: "card", at: [-0.55, -4.05, 1.6], rot: [2, 10, 3], w: 8.7, h: 3.58, r: 0.42, t: 0.08, tex: 1, glow: 0.42 },
      { type: "sdf", at: [3.15, 0.35, 3.0], rot: [6, -14, -9], glsl: "cap(q,vec3(0,-2.75,0),vec3(0,.9,0),.05,1.62)*.86", color: "#E23A28", rough: 0.12 },
      { type: "ball", at: [3.33, 1.3, 4.35], r: 0.66, color: "#FFFFFF", rough: 0.15 },
    ] },
  { out: "5-english-hindi", size: S, title: "Read in English<br>or <span class=hi>हिंदी</span>", ink: "#1A1310", color: "#F0A019", wallZ: -4.6, lights: studio(14),
    textures: async () => [await screen("5-hindi")], fields: async () => [letter("A", "600 $ NR", 0.95), letter("अ", "600 $ ND", 0.8)],
    objects: [
      { type: "phone", at: [0, -8.1, 0.6], rot: [5, -10, 0], scale: 1.08, tex: 0, frame: GRAPHITE, glow: 0.4 },
      { type: "glyph", at: [-2.45, 2.75, -1.2], rot: [-4, 18, 7], field: 0, w: 7.8, h: 0.75, e: 0.2, color: "#FFFFFF", rough: 0.2 },
      { type: "glyph", at: [2.5, 2.55, -0.6], rot: [-4, -18, -6], field: 1, w: 7.6, h: 0.75, e: 0.24, color: "#D93423", rough: 0.16 },
    ] },
  { out: "6-driving-mode", size: S, title: "Headlines read<br>aloud as you drive", ink: "#FFFFFF", color: "#2A2C38", floor: -9.4, wallZ: -120, cove: 10, floorRough: 0.14, floorCoat: 1, cam: 30, envLow: [0.004, 0.004, 0.007], envHigh: [0.014, 0.016, 0.034],
    lights: [key(3.4, [-10, 16, 18], [10, 10]), { at: [13, 2, 6], size: [2.4, 20], power: [20, 7, 4.6] }, { at: [-13, 2, 4], size: [2.4, 20], power: [10, 11, 16] }, { at: [0, 17, -2], size: [14, 3], power: [9, 9, 11] }],
    textures: async () => [await screen("6-driving", { light: true, edit: cut(250, 140) })], fields: async () => [],
    objects: [
      { type: "phone", at: [0, -1.85, 1.5], rot: [0, -17, 0], scale: 0.86, tex: 0, frame: SILVER, glow: 0.95, coat: 0.02 },
      ...[[-6.2, -8.8, 0.05], [-7.6, -8.0, 0.07], [-5.2, -9.0, 0.035], [-9.4, -6.8, 0.05], [-8.4, -8.6, 0.04], [-11, -8.2, 0.08], [-12, -5.6, 0.04]].map(([x, y, r]) => ({ type: "rod", at: [x, y, 0], a: [0, 0, -115], b: [0, 0, 12], r1: r, color: "#000000", emit: [7, 0.55, 0.22] })),
      ...[[5.4, -8.8, 0.05], [6.8, -8.0, 0.06], [8.6, -8.6, 0.05], [10.2, -7.2, 0.07], [7.6, -9.0, 0.035], [12, -6, 0.04]].map(([x, y, r]) => ({ type: "rod", at: [x, y, 0], a: [0, 0, -115], b: [0, 0, 12], r1: r, color: "#000000", emit: [6, 4.6, 2.9] })),
    ] },
  { out: "7-daily-quiz", size: S, title: "Five questions on<br>the day’s news", ink: "#FFFFFF", color: "#12704A", wallZ: -4.2, lights: studio(16),
    textures: async () => [await screen("7-quiz", { edit: clear(850, 815, "#F9F8F4") }), ...(await Promise.all([0, 1, 2, 3].map((i) => crop("7-quiz", 66, 871 + i * 175, 948, 136, i === 1 ? (x) => { const [r, g, b] = x.getImageData(20, 60, 1, 1).data; x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(30, 30, 82, 80); } : undefined))))], fields: async () => [field((x, n) => { x.lineWidth = n * 0.19; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(n * 0.2, n * 0.54); x.lineTo(n * 0.41, n * 0.75); x.lineTo(n * 0.8, n * 0.28); x.stroke(); })],
    objects: [
      { type: "phone", at: [0, -3.1, -1.2], rot: [3, 15, -3], scale: 1.02, tex: 0, frame: SILVER, glow: 0.4 },
      ...[0, 1, 2, 3].map((i) => { const w = i === 1 ? 9.4 : 7.9; return { type: "card", at: [i === 1 ? 0 : 0.1, [-2.1, -3.5, -4.92, -6.24][i], i === 1 ? 3.2 : 1.4], rot: [0, 6, -1.5], w, h: (w * 136) / 948, r: 0.28, t: 0.1, tex: i + 1, glow: 0.42 }; }),
      { type: "glyph", at: [-4.05, -3.2, 4.4], rot: [-6, 14, 2], field: 0, w: 2.1, h: 0.36, e: 0.19, color: "#19A463", rough: 0.14 },
    ] },
  { out: "8-explore", size: S, title: "Explore stories<br>as they develop", ink: "#FFFFFF", color: RED, wallZ: -6, lights: studio(15),
    textures: async () => [await screen("8-explore"), await crop("8-explore", 47, 996, 726, 760), await crop("8-explore", 50, 1906, 978, 322), await head("4-local")], fields: async () => [],
    objects: [
      { type: "phone", at: [0, -3.3, -1.8], rot: [3, 0, 0], tex: 0, frame: SILVER, glow: 0.4 },
      { type: "card", at: [2.75, -0.7, 1.2], rot: [2, -16, -5], w: 4.5, h: 4.77, r: 0.32, t: 0.07, tex: 3, glow: 0.42 },
      { type: "card", at: [-2.25, -3.55, 2.8], rot: [2, 15, 4], w: 5.5, h: 5.76, r: 0.36, t: 0.07, tex: 1, glow: 0.42 },
      { type: "card", at: [0.75, -7.75, 3.8], rot: [2, -7, -2.5], w: 8.2, h: 2.7, r: 0.36, t: 0.07, tex: 2, glow: 0.42 },
    ] },
  { out: "feature-graphic", size: [1024, 500], title: "The whole story,<br>not just<br>the headline", ink: "#FFFFFF", css: "h1{left:80px;top:154px;font-size:62px;line-height:1.03;letter-spacing:-1.7px}", color: RED, wallZ: -2.4, lights: studio(15),
    textures: async () => [await head("1-card"), await head("x-train", 1262), await head("4-local")], fields: async () => [],
    objects: [
      { type: "card", at: [3.62, -0.02, -0.7], rot: [0, -14, -12], w: 2.4, h: 2.55, r: 0.17, t: 0.04, tex: 2, glow: 0.42 },
      { type: "card", at: [2.82, 0, 0.4], rot: [0, -11, -5], w: 2.75, h: 2.96, r: 0.19, t: 0.04, tex: 1, glow: 0.42 },
      { type: "card", at: [1.72, -0.02, 1.6], rot: [0, -6, 3], w: 3.15, h: 3.34, r: 0.21, t: 0.045, tex: 0, glow: 0.42 },
      ...speed(0.7, 0.99, -1.3, 6.4, 0.1, 0.64, ROD),
    ] },
];
