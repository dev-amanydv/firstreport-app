// The eight App Store images. No phone is drawn: Apple's marketing guidelines rule out rendering, tilting, cropping or covering
// its products, so the app's own iPhone screen is the object. The renderer and shared parts are in ../../play-store/source.
import { field } from "../../play-store/source/tracer.js";
import { RED, ROD, canvas, clock, key, letter, load, page, speed, studio } from "../../play-store/source/scenes.js";
const SW = 1206, SH = 2622; // an iPhone 18 Pro capture
const cache = {}, shot = (n) => (cache[n] ??= load(`/app-store/source/screens/${n}.png`));
const crop = async (n, X, Y, W, H, edit) => { const im = await shot(n); return canvas(W, H, (x) => { x.drawImage(im, X, Y, W, H, 0, 0, W, H); edit?.(x, W, H); }); };
const screen = (n, edit) => crop(n, 0, 0, SW, SH, edit);
const wipe = (y, h, c = "#fff", x0 = 0, w = SW) => (x) => { x.fillStyle = c; x.fillRect(x0, y, w, h); };
// 1320 x 2868, the 6.9-inch size. Units stay 1/10.8 of the width, as in the Play set.
const F = { size: [1320, 2868], unit: 1320 / 10.8, css: "h1{left:96px;top:136px;font-size:156px;letter-spacing:-4.6px}" };
const sheet = (tex, at, rot, w = 9.1, more = {}) => ({ type: "card", tex, at, rot, w, h: (w * SH) / SW, r: w * 0.125, t: 0.1, glow: 0.42, ...more });

const DARK = { color: "#5B5E6B", rough: 0.18 };

export const SCENES = [
  { ...F, out: "1-news-in-60-words", title: "The news,<br>in 60 words", ink: "#FFFFFF", color: RED, wallZ: -4.6, lights: studio(),
    textures: async () => [await screen("x-train", wipe(975, 1340, "#fff", 24, 1158)), await crop("1-card", 24, 318, 1158, 2010)], fields: async () => [],
    objects: [
      sheet(0, [1.1, -3.3, -1], [3, -19, -5], 8.7),
      { type: "card", at: [-1.05, -4.85, 3], rot: [2, 10, 3], w: 7.3, h: 12.67, r: 0.6, t: 0.08, tex: 1, glow: 0.42 },
      ...speed(-1.4, 5.0, -2.4, 9, 0.21, 1.05, ROD),
    ] },
  { ...F, out: "2-timeline", title: "See how each<br>story unfolded", ink: "#FFFFFF", color: "#1B3768", wallZ: -4.4, lights: studio(16),
    textures: async () => [await screen("2-timeline")], fields: async () => [],
    objects: [sheet(0, [0.45, -2.95, 0.4], [2, -13, 0], 8.7), ...clock([-3.6, 2.15, 2.6], [-8, 22, 6], 1.65)] },
  { ...F, out: "3-story-so-far", title: "Catch up on the<br>story so far", ink: "#1A1714", color: "#E4E1DC", wallZ: -4.6, lights: studio(13.5),
    textures: async () => [await screen("3-story-so-far", wipe(2445, 177, "#fff"))], fields: async () => [],
    objects: [sheet(0, [-0.45, -2.95, 0.4], [2, 13, 0], 8.7), ...page([3.75, 3.3, 2.4], [-10, -24, -8])] },
  { ...F, out: "4-local-news", title: "News from your<br>city and state", ink: "#FFFFFF", color: "#0A6664", wallZ: -4.2, lights: studio(16),
    textures: async () => [await screen("4-local", wipe(872, 535, "#fff", 24, 1158)), await crop("4-local", 40, 890, 1126, 400)], fields: async () => [],
    objects: [
      sheet(0, [-0.4, -3.2, -1], [2, 15, 3.5], 8.9),
      { type: "card", at: [-0.1, -1.6, 1.8], rot: [2, 9, 2.5], w: 9.4, h: 3.34, r: 0.45, t: 0.08, tex: 1, glow: 0.42 },
      { type: "sdf", at: [3.1, 2.5, 3.0], rot: [6, -14, -9], glsl: "cap(q,vec3(0,-2.75,0),vec3(0,.9,0),.05,1.62)*.86", color: "#E23A28", rough: 0.12 },
      { type: "ball", at: [3.28, 3.45, 4.35], r: 0.66, color: "#FFFFFF", rough: 0.15 },
    ] },
  { ...F, out: "5-english-hindi", title: "Read in English<br>or <span class=hi>हिंदी</span>", ink: "#1A1310", color: "#F0A019", wallZ: -4.6, lights: studio(14),
    textures: async () => [await screen("5-hindi")], fields: async () => [letter("A", "600 $ NR", 0.95), letter("अ", "600 $ ND", 0.8)],
    objects: [
      sheet(0, [0, -7.6, 0.6], [4, -9, 0], 9),
      { type: "glyph", at: [-2.45, 4.35, -1.2], rot: [-4, 18, 7], field: 0, w: 7.8, h: 0.75, e: 0.2, color: "#FFFFFF", rough: 0.2 },
      { type: "glyph", at: [2.5, 4.15, -0.6], rot: [-4, -18, -6], field: 1, w: 7.6, h: 0.75, e: 0.24, color: "#D93423", rough: 0.16 },
    ] },
  { ...F, out: "6-driving-mode", title: "Headlines read<br>aloud as you drive", ink: "#FFFFFF", color: "#2A2C38", floor: -11.3, wallZ: -120, cove: 10, floorRough: 0.14, floorCoat: 1, cam: 30, envLow: [0.004, 0.004, 0.007], envHigh: [0.014, 0.016, 0.034],
    lights: [key(3.4, [-10, 16, 18], [10, 10]), { at: [13, 2, 6], size: [2.4, 20], power: [20, 7, 4.6] }, { at: [-13, 2, 4], size: [2.4, 20], power: [10, 11, 16] }, { at: [0, 17, -2], size: [14, 3], power: [9, 9, 11] }],
    textures: async () => [await screen("6-driving")], fields: async () => [],
    objects: [
      sheet(0, [0, -2.3, 1.5], [0, -15, 0], 7.5, { ...DARK, glow: 0.95 }),
      ...[[-6.2, -10.7, 0.05], [-7.6, -9.9, 0.07], [-5.2, -10.9, 0.035], [-9.4, -8.7, 0.05], [-8.4, -10.5, 0.04], [-11, -10.1, 0.08], [-12, -7.5, 0.04]].map(([x, y, r]) => ({ type: "rod", at: [x, y, 0], a: [0, 0, -115], b: [0, 0, 12], r1: r, color: "#000000", emit: [7, 0.55, 0.22] })),
      ...[[5.4, -10.7, 0.05], [6.8, -9.9, 0.06], [8.6, -10.5, 0.05], [10.2, -9.1, 0.07], [7.6, -10.9, 0.035], [12, -7.9, 0.04]].map(([x, y, r]) => ({ type: "rod", at: [x, y, 0], a: [0, 0, -115], b: [0, 0, 12], r1: r, color: "#000000", emit: [6, 4.6, 2.9] })),
    ] },
  { ...F, out: "7-daily-quiz", title: "Five questions on<br>the day’s news", ink: "#FFFFFF", color: "#12704A", wallZ: -4.2, lights: studio(16),
    textures: async () => [await screen("7-quiz", (x) => { const [r, g, b] = x.getImageData(20, 1000, 1, 1).data; wipe(1020, 750, `rgb(${r},${g},${b})`)(x); }), ...(await Promise.all([0, 1, 2, 3].map((i) => crop("7-quiz", 68, 1042 + i * 186, 1070, 150, i === 1 ? (x) => { const [r, g, b] = x.getImageData(20, 75, 1, 1).data; x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(34, 34, 80, 82); } : undefined))))],
    fields: async () => [field((x, n) => { x.lineWidth = n * 0.19; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(n * 0.2, n * 0.54); x.lineTo(n * 0.41, n * 0.75); x.lineTo(n * 0.8, n * 0.28); x.stroke(); })],
    objects: [
      sheet(0, [0, -3.1, -1.2], [3, 14, -2.5], 8.9),
      ...[0, 1, 2, 3].map((i) => { const w = i === 1 ? 9.6 : 8.2; return { type: "card", at: [i === 1 ? 0.1 : 0.1, [-1.5, -2.98, -4.46, -5.84][i], i === 1 ? 3.2 : 1.4], rot: [0, 6, -1.5], w, h: (w * 150) / 1070, r: 0.3, t: 0.1, tex: i + 1, glow: 0.42 }; }),
      { type: "glyph", at: [-3.95, -2.65, 4.4], rot: [-6, 14, 2], field: 0, w: 2.1, h: 0.36, e: 0.19, color: "#19A463", rough: 0.14 },
    ] },
  { ...F, out: "8-explore", title: "Explore stories<br>as they develop", ink: "#FFFFFF", color: RED, wallZ: -6, lights: studio(15),
    textures: async () => [await screen("8-explore", (x) => { wipe(1150, 840, "#FAF8F4", 40, 800)(x); wipe(2040, 60, "#FAF8F4")(x); wipe(2150, 188, "#fff", 80, 1046)(x); }), await crop("8-explore", 48, 1167, 780, 805), await crop("x-explore-row", 48, 1648, 1109, 296)], fields: async () => [],
    objects: [
      sheet(0, [0.25, -3.1, -1.6], [3, -10, 1.5], 8.9),
      { type: "card", at: [-1.75, -4.72, 2.0], rot: [2, 12, 2.5], w: 5.6, h: 5.78, r: 0.42, t: 0.07, tex: 1, glow: 0.42 },
      { type: "card", at: [0.3, -9.1, 3.2], rot: [2, -7, -1.5], w: 8.9, h: 2.375, r: 0.36, t: 0.07, tex: 2, glow: 0.42 },
    ] },
];
