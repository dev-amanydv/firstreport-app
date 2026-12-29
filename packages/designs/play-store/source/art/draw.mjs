// Original artwork for the store captures: layered, hazy landscapes drawn in SVG. Seeded, so it renders the same each time.
import { writeFileSync } from "node:fs";
const W = 1600, H = 1000;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const r = (a, b) => a + rnd() * (b - a);
const grad = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;
const radial = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;
// A ridge line made of summed sines, closed to the bottom of the picture.
const ridge = (base, amp, k, ph, fill) => {
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 10) d += ` L${x} ${(base + amp * Math.sin(x * k + ph) + amp * 0.45 * Math.sin(x * k * 2.7 + ph * 2) + amp * 0.18 * Math.sin(x * k * 7.1 + ph)).toFixed(1)}`;
  return `<path d="${d} L${W} ${H}Z" fill="${fill}"/>`;
};
const page = (defs, body) => `<!doctype html><style>*{margin:0}body{background:#000}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.9 0"/></filter>
<filter id="b4"><feGaussianBlur stdDeviation="4"/></filter><filter id="b12"><feGaussianBlur stdDeviation="12"/></filter><filter id="b30" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter><filter id="b60" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="60"/></filter>
<filter id="cloud" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="4" seed="11"/><feDisplacementMap in="SourceGraphic" scale="90"/><feGaussianBlur stdDeviation="7"/></filter>
${defs}</defs>${body}<rect width="${W}" height="${H}" filter="url(#grain)" opacity=".10" style="mix-blend-mode:overlay"/></svg>`;

// 1. Rocket at dawn over the sea.
{
  seed = 21;
  const smoke = [];
  for (let i = 0; i < 26; i++) { const t = i / 25, y = 560 + t * 330, s = 26 + t * 74; smoke.push(`<ellipse cx="${800 + r(-1, 1) * (10 + t * 46)}" cy="${y}" rx="${s}" ry="${s * 0.85}" fill="${["#fff1dc", "#ffd9ac", "#f6b58a", "#e8967a"][Math.floor(r(0, 4))]}" opacity="${0.95 - t * 0.25}"/>`); }
  const base = []; for (let i = 0; i < 60; i++) { const x = 800 + r(-1, 1) * r(60, 620), d = Math.abs(x - 800) / 620; base.push(`<ellipse cx="${x}" cy="${905 - (1 - d) * r(0, 70)}" rx="${r(60, 130)}" ry="${r(34, 72) * (1.15 - d)}" fill="${["#ffe3c2", "#f3b795", "#d98c7c", "#b8706f", "#fbd0a4"][Math.floor(r(0, 5))]}" opacity=".9"/>`); }
  const stars = []; for (let i = 0; i < 90; i++) stars.push(`<circle cx="${r(0, W)}" cy="${r(0, 360)}" r="${r(0.6, 2)}" fill="#fff" opacity="${r(0.2, 0.8)}"/>`);
  writeFileSync("rocket.html", page(
    grad("sky", [[0, "#141c3d"], [0.3, "#3a3565"], [0.55, "#a14d6a"], [0.76, "#ee8557"], [0.9, "#ffc98a"]]) + radial("glow", [[0, "#fff3d6"], [0.25, "#ffc67d", 0.8], [1, "#ff9a5a", 0]]) + grad("body", [[0, "#c9b9b8"], [0.35, "#ffffff"], [0.62, "#f2e6de"], [1, "#7d6876"]], 1, 0) + grad("flame", [[0, "#ffffff"], [0.3, "#ffe9a8"], [1, "#ff9a3c", 0]]) + grad("sea", [[0, "#e58a63"], [0.4, "#7a4a66"], [1, "#231d3f"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars.join("")}
    <g filter="url(#b12)" opacity=".5"><ellipse cx="330" cy="560" rx="330" ry="12" fill="#ffb487"/><ellipse cx="1260" cy="500" rx="360" ry="10" fill="#f59a7f"/><ellipse cx="1120" cy="620" rx="300" ry="13" fill="#ffd0a0"/><ellipse cx="240" cy="670" rx="280" ry="10" fill="#ffd9ae"/></g>
    <circle cx="800" cy="600" r="520" fill="url(#glow)" opacity=".8"/>
    <rect y="800" width="${W}" height="200" fill="url(#sea)"/>
    ${[...Array(34)].map(() => { const y = r(812, 990); return `<rect x="${r(300, 1250)}" y="${y}" width="${r(30, 170)}" height="${1 + (y - 800) / 80}" fill="#ffd9a6" opacity="${r(0.15, 0.55)}"/>`; }).join("")}
    <g filter="url(#cloud)">${base.join("")}</g><g filter="url(#cloud)">${smoke.join("")}</g>
    <ellipse cx="800" cy="560" rx="70" ry="150" fill="#ffd27d" opacity=".75" filter="url(#b30)"/>
    <path d="M776 508 Q800 740 824 508Z" fill="url(#flame)"/><path d="M738 494 Q748 640 760 494Z M840 494 Q852 640 862 494Z" fill="url(#flame)"/>
    <g><path d="M800 96 C792 112 790 128 790 150 L810 150 C810 128 808 112 800 96Z" fill="url(#body)"/>
    <path d="M790 150 L772 196 L828 196 L810 150Z" fill="url(#body)"/><rect x="772" y="196" width="56" height="312" fill="url(#body)"/>
    <rect x="772" y="250" width="56" height="16" fill="#c4502f"/><rect x="772" y="272" width="56" height="5" fill="#2b2340" opacity=".6"/><rect x="772" y="380" width="56" height="7" fill="#2b2340" opacity=".55"/>
    <path d="M736 318 C736 296 744 282 749 276 C754 282 762 296 762 318 L762 494 L736 494Z" fill="url(#body)"/><path d="M838 318 C838 296 846 282 851 276 C856 282 864 296 864 318 L864 494 L838 494Z" fill="url(#body)"/>
    <rect x="736" y="340" width="26" height="8" fill="#c4502f"/><rect x="838" y="340" width="26" height="8" fill="#c4502f"/>
    <path d="M778 508 L770 524 L830 524 L822 508Z" fill="#3a2d47"/><path d="M740 494 L735 506 L763 506 L758 494Z M842 494 L837 506 L865 506 L860 494Z" fill="#3a2d47"/></g>`));
}
// 2. High-speed train on a viaduct at sunrise.
{
  seed = 5;
  const piers = []; for (let x = -40; x < W + 80; x += 210) piers.push(`<path d="M${x + 6} 700 L${x + 54} 700 L${x + 48} 740 L${x + 44} 1000 L${x + 16} 1000 L${x + 12} 740Z" fill="url(#pier)"/>`);
  const win = []; for (let x = 60; x < 1010; x += 46) win.push(`<rect x="${x}" y="583" width="30" height="24" rx="6" fill="#22364a"/>`);
  const poles = []; for (let x = 100; x < W; x += 210) poles.push(`<path d="M${x} 660 V470 M${x} 486 H${x + 60} M${x} 512 L${x + 60} 486" stroke="#4d3f55" stroke-width="5" fill="none"/>`);
  writeFileSync("train.html", page(
    grad("sky", [[0, "#5b7fa8"], [0.35, "#a9b9c4"], [0.6, "#f5cf9f"], [0.8, "#f8a870"]]) + radial("sun", [[0, "#fffdf0"], [0.18, "#fff0c4"], [0.4, "#ffd58c", 0.55], [1, "#ffc27a", 0]]) + grad("pier", [[0, "#d9c3b0"], [1, "#8a6f72"]]) + grad("deck", [[0, "#f3e3d0"], [0.5, "#cbb1a0"], [1, "#8d7478"]]) + grad("tr", [[0, "#ffffff"], [0.55, "#f4eeea"], [1, "#b8b0b8"]]) + grad("field", [[0, "#c99a5c"], [1, "#4f5a3a"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="1120" cy="430" r="460" fill="url(#sun)"/>
    ${ridge(560, 46, 0.0042, 1, "#b99aa0")}${ridge(620, 34, 0.006, 3.1, "#97808e")}${ridge(690, 24, 0.008, 0.4, "#77697a")}
    <rect y="600" width="${W}" height="130" fill="#ffd6a6" opacity=".5" filter="url(#b30)"/>
    <path d="M0 800 Q800 740 ${W} 800 V${H} H0Z" fill="url(#field)"/>
    ${[...Array(12)].map((_, i) => `<path d="M${-300 + i * 200} 1000 Q${300 + i * 90} 850 ${620 + i * 34} 776" stroke="#eac083" stroke-width="${5}" opacity=".35" fill="none"/>`).join("")}
    ${[...Array(26)].map(() => { const x = r(0, W), s = r(14, 34); return `<ellipse cx="${x}" cy="${800 - s * 0.4}" rx="${s}" ry="${s * 0.8}" fill="#4c5a3e" opacity=".8"/>`; }).join("")}
    ${piers.join("")}<rect y="652" width="${W}" height="50" fill="url(#deck)"/><rect y="646" width="${W}" height="10" fill="#fff3e0"/><rect y="700" width="${W}" height="7" fill="#6d5663"/>
    ${poles.join("")}<path d="M0 474 H${W}" stroke="#4d3f55" stroke-width="3"/>
    <g><path d="M-20 548 H1010 C1150 548 1270 588 1392 634 C1404 639 1400 648 1386 648 H-20Z" fill="url(#tr)"/>
    <path d="M-20 616 H1240 C1300 620 1350 630 1396 640 C1400 646 1394 648 1386 648 H-20Z" fill="#c43d2f"/><path d="M-20 612 H1222 L1236 617 H-20Z" fill="#e9b9a6"/>
    ${win.join("")}<path d="M1048 566 C1112 570 1166 584 1216 604 L1078 604 C1060 604 1048 596 1048 584Z" fill="#1d2f42"/><path d="M1070 572 C1110 577 1140 585 1168 595 L1100 595Z" fill="#6f8ca3" opacity=".7"/>
    <path d="M-20 552 H1000" stroke="#fff" stroke-width="5" opacity=".9"/><path d="M330 550 V646 M690 550 V646 M1016 550 V646" stroke="#a89ea6" stroke-width="3"/></g>`));
}
// 3. Wind turbines and solar rows.
{
  seed = 9;
  const turbine = (x, y, s, rot, c = "#fff", shade = "#cfd6da") => { const h = 330 * s; const blade = (a) => `<path transform="rotate(${a})" d="M0 0 C${10 * s} ${-30 * s} ${9 * s} ${-120 * s} 0 ${-172 * s} C${-5 * s} ${-120 * s} ${-6 * s} ${-40 * s} 0 0Z" fill="${c}"/>`; return `<g transform="translate(${x} ${y})"><path d="M${-4 * s} 0 L${4 * s} 0 L${8 * s} ${h} L${-8 * s} ${h}Z" fill="${c}"/><path d="M0 0 L${4 * s} 0 L${8 * s} ${h} L0 ${h}Z" fill="${shade}"/>${[0, 120, 240].map((a) => blade(a + rot)).join("")}<circle r="${8 * s}" fill="${c}"/><circle r="${4 * s}" fill="${shade}"/></g>`; };
  const rows = []; // perspective solar rows
  for (let i = 0; i < 7; i++) { const t = i / 6, y = 742 + t * t * 250, h = 13 + t * 62, n = 12 - Math.floor(t * 6), gap = 10 + t * 20, w = (W + 500) / n; for (let j = 0; j < n + 1; j++) { const x = -250 + j * w + (i % 2) * 40, sk = h * 0.55; rows.push(`<path d="M${x + sk} ${y} H${x + w - gap + sk} L${x + w - gap} ${y + h} H${x}Z" fill="url(#pv)"/>`); for (let k = 1; k < 5; k++) { const xx = x + ((w - gap) * k) / 5; rows.push(`<path d="M${xx + sk} ${y} L${xx} ${y + h}" stroke="#a9c9dd" stroke-width="${0.8 + t * 1.6}" opacity=".6"/>`); } rows.push(`<path d="M${x + sk / 2} ${y + h / 2} H${x + w - gap + sk / 2}" stroke="#a9c9dd" stroke-width="${0.8 + t * 1.4}" opacity=".55"/><path d="M${x + sk} ${y} H${x + w - gap + sk}" stroke="#ffe9c0" stroke-width="${1.5 + t * 2.5}"/>`); } }
  writeFileSync("wind.html", page(
    grad("sky", [[0, "#1d6a86"], [0.35, "#58a3ab"], [0.6, "#c7d6b4"], [0.76, "#ffd993"]]) + radial("sun", [[0, "#fffef2"], [0.12, "#fff3c9"], [0.35, "#ffe09a", 0.6], [1, "#ffd27d", 0]]) + grad("pv", [[0, "#5e93b8"], [0.5, "#24527a"], [1, "#12304f"]]) + grad("land", [[0, "#d8b56a"], [1, "#7a6a3a"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="520" cy="600" r="520" fill="url(#sun)"/>
    <g filter="url(#b12)" opacity=".55"><ellipse cx="1200" cy="210" rx="330" ry="18" fill="#fff"/><ellipse cx="1330" cy="250" rx="240" ry="14" fill="#fff"/><ellipse cx="260" cy="300" rx="260" ry="13" fill="#fff"/></g>
    ${ridge(650, 40, 0.004, 2, "#a5b89b")}${turbine(300, 470, 0.5, 20, "#eef3ec", "#c3d0c4")}${turbine(1370, 480, 0.48, 70, "#eef3ec", "#c3d0c4")}${turbine(640, 500, 0.42, 50, "#eef3ec", "#c3d0c4")}
    ${ridge(700, 26, 0.0062, 0.6, "#7f9b77")}<rect y="620" width="${W}" height="110" fill="#ffe6b0" opacity=".45" filter="url(#b30)"/>
    <path d="M0 730 Q800 700 ${W} 730 V${H} H0Z" fill="url(#land)"/>
    ${turbine(1130, 300, 1.34, 8)}${turbine(840, 400, 0.95, 38)}${rows.join("")}`));
}
// 4. Metro viaduct and city towers by the sea at dusk (Mumbai-like, no real landmark).
{
  seed = 33;
  const tower = (x, w, h, c, lit) => { let s = `<rect x="${x}" y="${720 - h}" width="${w}" height="${h + 60}" fill="${c}"/>`; if (rnd() > 0.6) s += `<rect x="${x + w * 0.3}" y="${720 - h - 26}" width="${w * 0.4}" height="28" fill="${c}"/>`; if (rnd() > 0.7) s += `<rect x="${x + w / 2 - 1.5}" y="${720 - h - 90}" width="3" height="90" fill="${c}"/>`; if (lit) for (let yy = 720 - h + 14; yy < 700; yy += 17) for (let xx = x + 8; xx < x + w - 10; xx += 14) if (rnd() > 0.52) s += `<rect x="${xx}" y="${yy}" width="7" height="9" fill="${rnd() > 0.3 ? "#ffd58e" : "#ffeccb"}" opacity="${r(0.45, 1)}"/>`; return s; };
  let far = "", mid = "", near = "";
  for (let x = -20; x < W; x += r(46, 84)) far += tower(x, r(40, 76), r(110, 330), "#a26a86", false);
  for (let x = -20; x < W; x += r(74, 126)) mid += tower(x, r(58, 104), r(140, 400), "#5f4470", true);
  for (let x = -20; x < W; x += r(130, 210)) near += tower(x, r(92, 150), r(70, 230), "#35294f", true);
  const win = []; for (let c = 0; c < 4; c++) { const x0 = 250 + c * 262; win.push(`<rect x="${x0}" y="706" width="256" height="92" rx="${c === 3 ? 16 : 6}" fill="url(#mt)"/><rect x="${x0}" y="768" width="256" height="10" fill="#c43d2f"/>`); for (let k = 0; k < 4; k++) win.push(`<rect x="${x0 + 14 + k * 60}" y="722" width="46" height="34" rx="5" fill="#ffe3a3"/>`); win.push(`<rect x="${x0 + 120}" y="718" width="2.5" height="76" fill="#8d8399"/>`); }
  writeFileSync("metro.html", page(
    grad("sky", [[0, "#2b2c5c"], [0.35, "#7a4a82"], [0.6, "#e07a72"], [0.78, "#ffc183"]]) + radial("sun", [[0, "#fff2cf"], [0.2, "#ffd893", 0.9], [1, "#ff9e70", 0]]) + grad("mt", [[0, "#ffffff"], [0.6, "#e6e0ea"], [1, "#a79db4"]]) + grad("deck", [[0, "#8c7391"], [1, "#443356"]]) + grad("fg", [[0, "#2f2548"], [1, "#17122b"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="1050" cy="560" r="430" fill="url(#sun)"/><g filter="url(#b12)" opacity=".5"><ellipse cx="380" cy="230" rx="360" ry="14" fill="#ffa98c"/><ellipse cx="1200" cy="180" rx="320" ry="12" fill="#e78a93"/><ellipse cx="760" cy="320" rx="300" ry="10" fill="#ffc59b"/></g>
    <g opacity=".75">${far}</g><rect y="560" width="${W}" height="190" fill="#ffb78c" opacity=".45" filter="url(#b30)"/>${mid}<rect y="620" width="${W}" height="120" fill="#e58a86" opacity=".28" filter="url(#b30)"/>${near}
    <rect y="800" width="${W}" height="200" fill="url(#fg)"/>
    ${win.join("")}<path d="M1036 706 H1262 C1290 706 1306 740 1310 778 L1310 798 H1036Z" fill="url(#mt)"/><path d="M1240 718 C1272 720 1286 742 1290 764 H1240Z" fill="#2a2342"/><rect x="1036" y="768" width="273" height="10" fill="#c43d2f"/><rect x="1050" y="722" width="46" height="34" rx="5" fill="#ffe3a3"/><rect x="1110" y="722" width="46" height="34" rx="5" fill="#ffe3a3"/><rect x="1170" y="722" width="46" height="34" rx="5" fill="#ffe3a3"/>
    <ellipse cx="1350" cy="778" rx="90" ry="26" fill="#fff0c2" opacity=".55" filter="url(#b12)"/>
    <rect y="798" width="${W}" height="46" fill="url(#deck)"/><rect y="794" width="${W}" height="7" fill="#d9b7b8"/>
    ${[...Array(6)].map((_, i) => `<path d="M${90 + i * 290} 844 H${190 + i * 290} L${164 + i * 290} 884 V1000 H${116 + i * 290} V884Z" fill="#55426a"/>`).join("")}
    <g filter="url(#b4)">${[...Array(46)].map(() => `<circle cx="${r(0, W)}" cy="${r(905, 985)}" r="${r(3, 8)}" fill="${rnd() > 0.5 ? "#ffcf85" : "#ff7a5c"}" opacity="${r(0.4, 0.95)}"/>`).join("")}</g>`));
}
// 5. Misty forest and river (tiger reserve).
{
  seed = 14;
  const tree = (x, y, s, c) => { let d = ""; for (let k = 0; k < 7; k++) d += `<ellipse cx="${x + r(-1, 1) * 46 * s}" cy="${y - 120 * s + r(-1, 1) * 40 * s}" rx="${r(30, 52) * s}" ry="${r(24, 40) * s}" fill="${c}"/>`; return `<rect x="${x - 5 * s}" y="${y - 100 * s}" width="${10 * s}" height="${120 * s}" fill="${c}"/>${d}`; };
  const row = (n, y, s, c) => [...Array(n)].map((_, i) => tree((i + r(0, 1)) * (W / n), y + r(-14, 14), s * r(0.8, 1.25), c)).join("");
  writeFileSync("forest.html", page(
    grad("sky", [[0, "#7fa39a"], [0.45, "#e9dfb4"], [0.7, "#ffd993"]]) + radial("sun", [[0, "#fffbe6"], [0.2, "#fff0bd", 0.9], [1, "#ffe09a", 0]]) + grad("water", [[0, "#ffe3a8"], [0.5, "#8fae98"], [1, "#2f5a54"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="860" cy="380" r="480" fill="url(#sun)"/>
    ${ridge(470, 60, 0.0036, 2.4, "#a9bfa2")}${ridge(540, 44, 0.005, 0.7, "#86a68b")}<rect y="520" width="${W}" height="120" fill="#fff0c4" opacity=".6" filter="url(#b30)"/>
    ${row(26, 650, 0.7, "#6d937a")}<rect y="610" width="${W}" height="90" fill="#ffefc0" opacity=".5" filter="url(#b30)"/>${row(16, 740, 1.05, "#44705d")}
    <path d="M0 740 H${W} V${H} H0Z" fill="#355d4c"/><path d="M700 742 C860 790 620 850 760 910 C840 945 700 980 640 1000 H1220 C1180 940 1040 900 1010 860 C980 810 960 770 900 742Z" fill="url(#water)"/>
    ${[...Array(24)].map(() => { const y = r(760, 990); return `<rect x="${r(720, 1010)}" y="${y}" width="${r(20, 90)}" height="2.5" fill="#fff7d8" opacity="${r(0.3, 0.8)}"/>`; }).join("")}
    ${tree(130, 960, 2.6, "#1d3f38")}${tree(1480, 980, 2.9, "#1d3f38")}${tree(330, 1010, 1.7, "#24493f")}${tree(1290, 1020, 1.6, "#24493f")}
    <g stroke="#2b3f3a" stroke-width="4" fill="none" stroke-linecap="round"><path d="M560 230 q16 -14 30 0 q14 -14 30 0"/><path d="M640 270 q12 -11 23 0 q11 -11 23 0"/><path d="M510 290 q10 -9 19 0 q9 -9 19 0"/></g>`));
}
// 6. Chess pieces in warm light.
{
  const pawn = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${s})"><circle cy="-190" r="42" fill="url(#${f})"/><path d="M-38 -150 H38 L26 -136 C24 -90 44 -60 60 -34 H-60 C-44 -60 -24 -90 -26 -136Z M-74 -34 H74 L82 0 H-82Z" fill="url(#${f})"/></g>`;
  const king = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-9 -520 H9 V-496 H32 V-478 H9 V-448 H-9 V-478 H-32 V-496 H-9Z" fill="url(#${f})"/><path d="M-62 -430 C-40 -462 40 -462 62 -430 L44 -350 H-44Z M-60 -350 H60 L48 -328 C44 -220 60 -110 86 -56 H-86 C-60 -110 -44 -220 -48 -328Z M-104 -56 H104 L114 0 H-114Z" fill="url(#${f})"/></g>`;
  let sq = ""; for (let i = 0; i < 6; i++) for (let j = -8; j < 9; j++) { const y0 = 700 + i * i * 9 + i * 14, y1 = 700 + (i + 1) ** 2 * 9 + (i + 1) * 14; const f = (y) => 0.55 + (y - 700) / 300; if ((i + j) & 1) sq += `<path d="M${800 + j * 130 * f(y0)} ${y0} H${800 + (j + 1) * 130 * f(y0)} L${800 + (j + 1) * 130 * f(y1)} ${y1} H${800 + j * 130 * f(y1)}Z" fill="#5a2c22" opacity=".85"/>`; }
  writeFileSync("chess.html", page(
    radial("bg", [[0, "#f0a765"], [0.5, "#b4533a"], [1, "#4a1d25"]]) + grad("w", [[0, "#fff8ea"], [0.45, "#f4dcb8"], [1, "#a06a4a"]], 1, 0) + grad("k", [[0, "#7a4a44"], [0.35, "#3a2026"], [1, "#140a12"]], 1, 0) + grad("bd", [[0, "#e7b07c"], [1, "#f7d9ae"]]),
    `<rect width="${W}" height="${H}" fill="#4a1d25"/><ellipse cx="700" cy="420" rx="1200" ry="760" fill="url(#bg)"/>${[...Array(14)].map((_, i) => `<circle cx="${(i * 271) % W}" cy="${80 + ((i * 137) % 460)}" r="${24 + ((i * 31) % 50)}" fill="#ffd296" opacity=".13"/>`).join("")}
    <rect y="700" width="${W}" height="300" fill="url(#bd)"/>${sq}<rect y="690" width="${W}" height="60" fill="#7d3326" opacity=".5" filter="url(#b30)"/>
    <g opacity=".9" filter="url(#b4)">${pawn(250, 770, 0.8, "k")}${pawn(1390, 770, 0.8, "k")}${king(1180, 775, 0.72, "k")}</g>
    <g opacity=".35" filter="url(#b12)"><ellipse cx="860" cy="905" rx="210" ry="26" fill="#2a0f12"/><ellipse cx="460" cy="925" rx="150" ry="22" fill="#2a0f12"/></g>${king(790, 900, 1.38, "w")}${pawn(450, 925, 1.35, "w")}${pawn(1130, 940, 1.35, "k")}`));
}
