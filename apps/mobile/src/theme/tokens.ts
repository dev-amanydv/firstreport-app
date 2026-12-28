import type { TextStyle } from "react-native";

// The home redesign (packages/designs/home-redesign, 2026-12-12): warm paper and ink instead of neutral
// grey, and one accent, the logo's red, that means only "where you are" (exceptions: the FirstReport name and
// the story names under Developing stories, with the latest update on the Story screen).

export const light = {
  // The page: the home card sits straight on it, edge to edge.
  canvas: "#FAF8F4",
  // Behind the home feed's framed card and the tab bar on Today, so the card stands out.
  feedCanvas: "#E6E6E6",
  // Raised surfaces: sheets, grouped rows, popups.
  card: "#FFFFFF",
  ink: "#17140F",
  // Card and reading text, one step quieter than the headline.
  body: "#3D3832",
  muted: "#7A7268",
  navInactive: "#7A7268",
  hairline: "rgba(23,20,15,0.10)",
  // The one signal colour, the logo's own red: the current timeline row, breaking news.
  accent: "#C43D2F",
  onAccent: "#FFFFFF",
  // Segmented control: its track and the selected segment.
  segment: "rgba(23,20,15,0.05)",
  segmentOn: "#FFFFFF",
  // The toast: a solid, inverted bar (ink on paper in light, a raised surface in dark).
  toastBg: "#17140F",
  toastText: "#FAF8F4",
  toastMuted: "rgba(250,248,244,0.62)",
  toastEdge: "rgba(250,248,244,0)",
  // The card's action bar: a soft grey pill, with Timeline one step darker (never solid ink, which was too stark).
  actionBar: "#F0F0F2",
  actionBarOn: "#DADBDF",
  // The same shape elsewhere: ads, the quiz, the streak badge.
  actionPill: "#F0EDE7",
  actionDivider: "rgba(23,20,15,0.14)",
  // Frosted glass (the tour's coach panel and Skip): milky fill, top sheen and rim strengths (0–1), outer edge, and the chip behind its icon/button.
  glassFill: "rgba(252,250,246,0.86)",
  glassSheen: 0.9,
  glassRim: 0.95,
  glassEdge: "rgba(23,20,15,0.10)",
  glassIconBg: "rgba(23,20,15,0.06)",
  imageFallback: "#E6E1D9",
  creditChip: "rgba(0,0,0,0.62)",
  creditText: "#FFFFFF",
  placeholderInk: "rgba(23,20,15,0.09)",
  scrim: "rgba(16,13,10,0.38)",
  // Loading placeholders: a quiet block with a soft light sweeping across it.
  skeleton: "#EEEAE3",
  skeletonOnCanvas: "#E6E1D9",
  skeletonShine: "rgba(255,255,255,0.85)",
  // Outlet logos sit on white in both themes, so dark-on-transparent favicons stay visible.
  logoBg: "#FFFFFF",
  logoEdge: "rgba(23,20,15,0.12)",
  neutral: "#1B7A4B",
  // Text and marks drawn on a Neutral-green fill.
  onNeutral: "#FFFFFF",
  left: "#B3362B",
  right: "#6B3FA0",
};

export type Palette = typeof light;

export const dark: Palette = {
  canvas: "#100F0E",
  feedCanvas: "#0B0B0B",
  card: "#1E1C1A",
  ink: "#F2EEE8",
  body: "#CFC9BF",
  muted: "#8C857B",
  navInactive: "#8C857B",
  hairline: "rgba(242,238,232,0.10)",
  // A lighter logo red: #C43D2F is too dim for small text on the dark card.
  accent: "#E8604F",
  onAccent: "#100F0E",
  segment: "rgba(242,238,232,0.07)",
  segmentOn: "#3A3733",
  toastBg: "#2B2926",
  toastText: "#F2EEE8",
  toastMuted: "rgba(242,238,232,0.6)",
  toastEdge: "rgba(242,238,232,0.12)",
  actionBar: "#2A2A2C",
  actionBarOn: "#414144",
  actionPill: "#24221F",
  actionDivider: "rgba(242,238,232,0.16)",
  glassFill: "rgba(42,40,37,0.84)",
  glassSheen: 0.16,
  glassRim: 0.28,
  glassEdge: "rgba(0,0,0,0.55)",
  glassIconBg: "rgba(242,238,232,0.10)",
  imageFallback: "#26241F",
  creditChip: "rgba(0,0,0,0.62)",
  creditText: "#FFFFFF",
  placeholderInk: "rgba(242,238,232,0.07)",
  scrim: "rgba(0,0,0,0.6)",
  skeleton: "#23211E",
  skeletonOnCanvas: "#1C1A18",
  skeletonShine: "rgba(242,238,232,0.07)",
  logoBg: "#FFFFFF",
  logoEdge: "rgba(242,238,232,0.16)",
  neutral: "#3FA674",
  onNeutral: "#100F0E",
  left: "#E0675B",
  right: "#A585D6",
};

// Newsreader carries the editorial voice; everything else is the phone's own font (SF Pro / Roboto).
export const fonts = {
  headline: "NewsreaderHeadline",
  // Newsreader 400 for longer reading text (Story so far).
  reading: "Newsreader_400Regular",
  // Noto Serif Devanagari: Hindi headlines and reading text (see components/Text.tsx).
  headlineHindi: "NotoSerifDevanagari_600SemiBold",
  readingHindi: "NotoSerifDevanagari_400Regular",
};

// The system font at each weight: no family name, so iOS draws SF Pro and Android Roboto.
// Spread into a style: `{ ...sans.medium, fontSize: 13 }`.
export const sans = {
  regular: { fontWeight: "400" },
  medium: { fontWeight: "500" },
  semibold: { fontWeight: "600" },
} satisfies Record<string, TextStyle>;

// Sizes from the artboard, in dp (the artboard is 390 × 844 CSS px).
export const metrics = {
  cardInset: 8,
  cardRadius: 20,
  stripHeight: 44,
  navHeight: 60,
  navGap: 4,
  actionBarHeight: 72,
  tabsHeight: 40,
  sheetRadius: 20,
};

// A tap only counts if the finger barely moves; otherwise a quick swipe would toggle the action bar.
// Pass the fields one by one: the worklets Babel plugin rejects a spread in gesture-hook configs.
export const TAP_SLOP = { maxDistance: 10, maxDuration: 250 };
