// Builds the store images: Google Play (../README.md) or, with --app-store, the App Store (../../app-store/README.md).
//   node packages/designs/play-store/source/build.mjs            everything, final quality
//   node packages/designs/play-store/source/build.mjs --draft 1  one panel, quick and grainy, into the temp folder it prints
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url)), DESIGNS = dirname(dirname(SRC)), SET = process.argv.includes("--app-store") ? "app-store" : "play-store", OUT = join(DESIGNS, SET), TMP = process.env.TMP_OUT ?? mkdtempSync(join(tmpdir(), "fr-store-"));
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const args = process.argv.slice(2), draft = args.includes("--draft"), textOnly = args.includes("--text"), only = args.filter((a) => /^\d+$/.test(a)).map(Number), SPP = Number(process.env.SPP ?? (draft ? 48 : 420));
mkdirSync(join(TMP, "raw"), { recursive: true });
globalThis.document = undefined;
const { SCENES } = await import(`../../${SET}/source/scenes.js`);

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf" };
let finish; const server = createServer((req, res) => {
  if (req.method === "POST") { const b = []; req.on("data", (d) => b.push(d)).on("end", () => { res.end(); const body = Buffer.concat(b); if (req.url === "/log") console.log(body.toString()); else finish(req.url === "/done" ? { png: body } : { error: body.toString() }); }); return; }
  const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)); if (p.includes("..")) { res.writeHead(403).end(); return; }
  try { const b = readFileSync(join(DESIGNS, p)); res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }).end(b); } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
async function trace(query, save, spp = SPP, again = true) {
  const chrome = spawn(CHROME, ["--headless=new", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--no-first-run", `--user-data-dir=${join(TMP, "gpu")}`, `http://127.0.0.1:${server.address().port}/play-store/source/render.html?set=${SET}&${query}&spp=${spp}`], { stdio: "ignore" });
  const r = await new Promise((ok) => { finish = ok; chrome.once("exit", () => ok({ closed: true })); setTimeout(() => ok({ error: "timed out" }), 900_000).unref(); }); 
  if (r.closed) { if (again) return trace(query, save, spp, false); r.error = "Chrome closed twice before finishing"; }
  if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r2) => chrome.once("exit", r2)); }
  if (r.error) throw new Error(`${query}: ${r.error}`); writeFileSync(save, r.png);
}

const file = (p) => pathToFileURL(p).href;
// The App Store phone: a capture under Apple's own frame, flat and unaltered. The frame is Apple's and is not kept in the
// repository (see ../../app-store/README.md); a draft without it shows a plain stand-in.
const FRAME = join(OUT, "source/frame/iphone.png");
function phone(s) {
  if (!s.phone) return "";
  const real = existsSync(FRAME); if (!real && !draft) throw new Error(`missing ${FRAME}: see app-store/README.md`);
  const b = real ? readFileSync(FRAME) : null, fw = b ? b.readUInt32BE(16) : 1350, fh = b ? b.readUInt32BE(20) : 2760, k = s.phone.height / fh, W = 1206 * k, H = 2622 * k, w = fw * k, x = (s.size[0] - w) / 2, y = s.phone.top;
  const at = (l, t2, w2, h2) => `position:absolute;left:${l}px;top:${t2}px;width:${w2}px;height:${h2}px;`;
  return `${real ? "" : `<div style="${at(x, y, w, s.phone.height)}border-radius:${200 * k}px;background:#55585f"></div>`}<img src="${file(join(OUT, "source/screens", `${s.shot}.png`))}" style="${at(x + (w - W) / 2, y + (s.phone.height - H) / 2, W, H)}border-radius:${165 * k}px;box-shadow:0 0 0 ${8 * k}px #000">${real ? `<img src="${file(FRAME)}" style="${at(x, y, w, s.phone.height)}">` : ""}`;
}
function type(s) {
  const [w, h] = s.size, html = `<!doctype html><meta charset=utf8><style>@font-face{font-family:NR;src:url(${file(join(SRC, "fonts/Newsreader-Headline-600.ttf"))})}@font-face{font-family:ND;src:url(${file(join(SRC, "fonts/NotoSerifDevanagari-600.ttf"))})}
*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;background:url(${file(join(TMP, "raw", `${s.out}.png`))}) 0 0/100% 100%}
h1{position:absolute;left:76px;top:88px;font:600 124px/.98 NR,ND;letter-spacing:-3.6px;color:${s.ink}}.hi{font-family:ND;font-size:.84em;letter-spacing:0}${s.css ?? ""}</style>${phone(s)}<h1>${s.title}</h1>`;
  const page = join(TMP, `${s.out}.html`), png = join(TMP, `${s.out}.png`); writeFileSync(page, html);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", `--user-data-dir=${join(TMP, "type")}`, `--window-size=${w},${h}`, "--force-device-scale-factor=1", "--virtual-time-budget=3000", `--screenshot=${png}`, file(page)], { stdio: "ignore" });
  if (!draft) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-pix_fmt", "rgb24", join(OUT, s.size[1] === 500 ? "" : "screenshots", `${s.out}.png`)]);
}
// --art rocket: renders one of the news pictures into source/art (they rarely change, so a normal build reuses them).
if (args.includes("--art")) {
  for (const a of args.slice(args.indexOf("--art") + 1)) { const png = join(TMP, `${a}.png`); await trace(`art=${a}`, png, draft ? 40 : 400); execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", "-i", png, "-q:v", "2", draft ? join(TMP, `${a}.jpg`) : join(SRC, "art", `${a}.jpg`)]); }
  server.close(); process.exit();
}
for (const [i, s] of SCENES.entries()) { if (only.length && !only.includes(i + 1)) continue; if (!textOnly) await trace(`i=${i}`, join(TMP, "raw", `${s.out}.png`)); type(s); }
server.close(); console.log(draft ? `Drafts in ${TMP}` : `Built in ${OUT}`);
