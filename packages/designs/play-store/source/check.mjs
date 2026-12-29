// Checks the images against Google Play's rules: node packages/designs/play-store/source/check.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const OUT = dirname(dirname(fileURLToPath(import.meta.url)));
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what); };
const size = (f) => { const b = readFileSync(join(OUT, f)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), rgb24: b[24] === 8 && b[25] === 2, mb: statSync(join(OUT, f)).size / 1048576 }; };
const fg = size("feature-graphic.png"); check(fg.w === 1024 && fg.h === 500 && fg.rgb24, `feature graphic ${fg.w}x${fg.h}, 24-bit without alpha`);
const shots = readdirSync(join(OUT, "screenshots")).filter((f) => f.endsWith(".png")); check(shots.length >= 4 && shots.length <= 8, `${shots.length} screenshots (4 to 8)`);
for (const f of shots) {
  const s = size(`screenshots/${f}`); check(s.w === 1080 && s.h === 1920 && s.rgb24 && s.mb <= 8, `${f} ${s.w}x${s.h}, 24-bit, ${s.mb.toFixed(1)} MB`);
  // The tagline's box: rows and columns above the phone that differ strongly from the background beside them.
  const px = execFileSync("ffmpeg", ["-v", "error", "-i", join(OUT, "screenshots", f), "-vf", "crop=1080:305:0:0,format=gray", "-f", "rawvideo", "-"], { maxBuffer: 1e7 });
  let x0 = 1080, x1 = 0, y0 = 305, y1 = 0; for (let y = 0; y < 305; y++) for (let x = 0; x < 1080; x++) if (Math.abs(px[y * 1080 + x] - px[y * 1080 + 8]) > 70) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const share = ((x1 - x0) * (y1 - y0)) / (1080 * 1920); check(share > 0.02 && share < 0.2 && x0 > 40 && x1 < 1040, `  tagline covers ${(share * 100).toFixed(1)}% (under 20%), ${x0}px clear of the edge`);
}
const words = readFileSync(join(OUT, "source/build.mjs"), "utf8").match(/title: "(.*?)"|<h1>(The.*?)<\/h1>/gs).join(" ").replace(/<.*?>/g, " ");
check(!/\b(best|top|new|free|sale|discount|#1|popular|million|download|install|try|play now|award)\b/i.test(words), "no ranking, price or call-to-action words in the taglines");
const alts = readFileSync(join(OUT, "README.md"), "utf8").split("\n").filter((l) => /^\| `(feature|screenshots)/.test(l)).map((l) => l.split("|")[3].trim());
check(alts.length === shots.length + 1 && alts.every((a) => a && a.length <= 140), `alt text for all ${alts.length}, longest ${Math.max(...alts.map((a) => a.length))} characters`);
process.exit(bad ? 1 : 0);
