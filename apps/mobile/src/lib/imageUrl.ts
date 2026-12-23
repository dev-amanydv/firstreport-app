// Outlets publish photos at 1200-1600 px, up to 1.6 MB, and most also host a smaller copy. This turns a photo's
// address into that copy's, still on the outlet's own servers. An address it does not know comes back unchanged.
// Plain string work, because React Native's URL class is incomplete.
// Rules checked against real photos on 2026-12-23. NDTV has none: its smaller copies are bigger files.
const withParam = (url: string, param: string) => `${url}${url.includes("?") ? "&" : "?"}${param}`;

const HT_MEDIA = (url: string) => url.replace(/\/1600x900\/(logo\/)?/, "/960x540/");
const THE_HINDU = (url: string) => url.replace("/LANDSCAPE_1200/", "/LANDSCAPE_660/");
const WIDTH_PARAM = (url: string) => (/[?&]w=/.test(url) ? url : withParam(url, "w=800"));

const RULES: Record<string, (url: string) => string> = {
  "www.hindustantimes.com": HT_MEDIA,
  "www.livemint.com": HT_MEDIA,
  "th-i.thgim.com": THE_HINDU,
  "bl-i.thgim.com": THE_HINDU,
  "images.indianexpress.com": WIDTH_PARAM,
  "cf-images.assettype.com": WIDTH_PARAM,
  "akm-img-a-in.tosshub.com": (url) => (/[?&]size=/.test(url) ? url : withParam(url, "size=690:388")),
  "static.toiimg.com": (url) => {
    const id = /\/photo\/msid-(\d+)/.exec(url)?.[1];
    return id ? `https://static.toiimg.com/thumb/msid-${id},width-800,resizemode-4.cms` : url;
  },
  // 4:3 or 16:9, both 1200 px wide.
  "img.etimg.com": (url) =>
    url.replace(/width-1200,height-(900|675),(?:imgsize-\d+,)?/, (_match, height) => `width-800,height-${height === "900" ? 600 : 450},`),
};

export function sizedImage(url: string) {
  const host = /^https?:\/\/([^/?#]+)/i.exec(url)?.[1]?.toLowerCase();
  const rule = host && Object.hasOwn(RULES, host) ? RULES[host] : undefined;
  return rule ? rule(url) : url;
}
