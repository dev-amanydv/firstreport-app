// The eight App Store images: a flat iPhone in Apple's own frame, unaltered and with nothing over it, as its marketing
// guidelines ask. Each scene renders only the background and the object behind the phone; build.mjs then places the phone.
// The renderer and shared parts are in ../../play-store/source. Units are 1/10.8 of the width from the middle.
import { field } from "../../play-store/source/tracer.js";
import { RED, ROD, clock, letter, page, speed, studio } from "../../play-store/source/scenes.js";
const F = { size: [1320, 2868], unit: 1320 / 10.8, css: "h1{left:96px;top:136px;font-size:156px;letter-spacing:-4.6px}", phone: { top: 640, height: 2125 }, wallZ: -4.4, textures: async () => [], fields: async () => [] };
// The Explore tab's compass, solid.
const compass = (at, rot, R) => clock(at, rot, R).slice(0, 2).map((o, i) => (i ? o : { ...o, color: "#1A1E2B" })).concat([1, -1].map((s) => {
  const [a, b] = [R * 0.36 * s, R * 0.5 * s];
  return { type: "sdf", at: [at[0] - 0.16, at[1] + 0.07, at[2] + 0.52], rot, glsl: `max(max(cap(q,vec3(0),vec3(${a.toFixed(3)},${b.toFixed(3)},0),.27,.03),abs(q.z)-.12),${(-s * 0.584).toFixed(3)}*q.x${s > 0 ? "-" : "+"}.811*q.y)`, color: s > 0 ? "#E03A28" : "#1A1E2B", rough: 0.2 };
}));
const trails = (list, emit) => list.map(([x, y, r]) => ({ type: "rod", at: [x, y, 0], a: [0, 0, -115], b: [0, 0, 12], r1: r, color: "#000000", emit }));

export const SCENES = [
  { ...F, out: "1-news-in-60-words", title: "The news,<br>in 60 words", ink: "#FFFFFF", color: RED, lights: studio(), shot: "1-card",
    objects: [...speed(6.2, 4.6, -2.6, 13, 0.3, 1.5, ROD), ...speed(6.2, -3.4, -2.6, 13, 0.3, 1.5, ROD)] },
  { ...F, out: "2-timeline", title: "See how each<br>story unfolded", ink: "#FFFFFF", color: "#1B3768", lights: studio(16), shot: "2-timeline",
    objects: clock([3.95, 6.75, -1.6], [-8, -18, 6], 1.55) },
  { ...F, out: "3-story-so-far", title: "Catch up on the<br>story so far", ink: "#1A1714", color: "#E4E1DC", lights: studio(13.5), shot: "3-story-so-far",
    objects: page([3.55, 7.2, -1.6], [-8, -20, -9]) },
  { ...F, out: "4-local-news", title: "News from your<br>city and state", ink: "#FFFFFF", color: "#0A6664", lights: studio(16), shot: "4-local",
    objects: [
      { type: "sdf", at: [3.55, 6.05, -1.6], rot: [4, -10, -10], glsl: "cap(q,vec3(0,-3.4,0),vec3(0,.6,0),.05,1.75)*.86", color: "#E23A28", rough: 0.12 },
      { type: "ball", at: [3.77, 6.65, -0.25], r: 0.72, color: "#FFFFFF", rough: 0.15 },
    ] },
  { ...F, out: "5-english-hindi", title: "Read in English<br>or <span class=hi>हिंदी</span>", ink: "#1A1310", color: "#F0A019", lights: studio(14), shot: "5-hindi",
    fields: async () => [letter("A", "600 $ NR", 0.95), letter("अ", "600 $ ND", 0.8)],
    objects: [
      { type: "glyph", at: [0.75, 7.65, -1.6], rot: [-4, 14, 5], field: 0, w: 3.7, h: 0.5, e: 0.13, color: "#FFFFFF", rough: 0.2 },
      { type: "glyph", at: [3.55, 7.6, -1.6], rot: [-4, -16, -6], field: 1, w: 3.9, h: 0.5, e: 0.15, color: "#D93423", rough: 0.16 },
    ] },
  { ...F, out: "6-driving-mode", title: "Headlines read<br>aloud as you drive", ink: "#FFFFFF", color: "#2A2C38", floor: -11.3, wallZ: -120, cove: 10, floorRough: 0.14, floorCoat: 1, cam: 30, envLow: [0.004, 0.004, 0.007], envHigh: [0.014, 0.016, 0.034], lights: studio(3), shot: "6-driving",
    objects: [
      ...trails([[-6.2, -10.7, 0.06], [-7.6, -9.9, 0.08], [-5.2, -10.9, 0.05], [-9.4, -8.7, 0.06], [-8.4, -10.5, 0.05], [-11, -10.1, 0.09], [-12, -7.5, 0.05], [-7, -5.5, 0.05], [-9, -3, 0.06]], [7, 0.55, 0.22]),
      ...trails([[5.4, -10.7, 0.06], [6.8, -9.9, 0.07], [8.6, -10.5, 0.06], [10.2, -9.1, 0.08], [7.6, -10.9, 0.05], [12, -7.9, 0.05], [7, -5.5, 0.05], [9, -3, 0.06]], [6, 4.6, 2.9]),
    ] },
  { ...F, out: "7-daily-quiz", title: "Five questions on<br>the day’s news", ink: "#FFFFFF", color: "#12704A", lights: studio(16), shot: "7-quiz",
    fields: async () => [field((x, n) => { x.lineWidth = n * 0.19; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(n * 0.2, n * 0.54); x.lineTo(n * 0.41, n * 0.75); x.lineTo(n * 0.8, n * 0.28); x.stroke(); })],
    objects: [{ type: "glyph", at: [3.35, 7.45, -1.6], rot: [-6, -14, 2], field: 0, w: 4.6, h: 0.7, e: 0.36, color: "#2BC27C", rough: 0.14 }] },
  { ...F, out: "8-explore", title: "Explore stories<br>as they develop", ink: "#FFFFFF", color: RED, lights: studio(15), shot: "8-explore",
    objects: compass([3.95, 6.75, -1.6], [-8, -18, 0], 1.55) },
];
