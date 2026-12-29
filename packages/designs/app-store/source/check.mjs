// Checks the images against Apple's rules: node packages/designs/app-store/source/check.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const OUT = dirname(dirname(fileURLToPath(import.meta.url)));
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what); };
const shots = readdirSync(join(OUT, "screenshots")).filter((f) => f.endsWith(".png")); check(shots.length >= 1 && shots.length <= 10, `${shots.length} screenshots (1 to 10)`);
for (const f of shots) { const b = readFileSync(join(OUT, "screenshots", f)), w = b.readUInt32BE(16), h = b.readUInt32BE(20); check(w === 1320 && h === 2868 && b[24] === 8 && b[25] === 2, `${f} ${w}x${h}, 24-bit without alpha, ${(b.length / 1048576).toFixed(1)} MB`); }
const scenes = readFileSync(join(OUT, "source/scenes.js"), "utf8"), words = scenes.match(/title: "(.*?)"/g).join(" ").replace(/<.*?>/g, " ");
check(scenes.match(/title: "/g).length === shots.length, "one image for every scene");
check(!/\b(best|top|new|free|sale|discount|#1|price|popular|million|download|install|award)\b/i.test(words), "no price, ranking or call-to-action words in the headlines (2.3.7)");
check(!/\b(android|google|play store|samsung|pixel|iphone|apple)\b/i.test(words), "no platform or device names in the headlines (2.3.10)");
check(!/type: "(phone|card)"/.test(scenes.replace(/import .*/g, "")), "the phone is Apple's frame, not drawn, and no piece is lifted over it");
process.exit(bad ? 1 : 0);
