import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AD_STATS_MAX_COUNT, AD_STATS_MAX_ITEMS } from "@fr/shared";
import { apiRequest } from "./api/client";
import { parseSeen } from "./lib/authPrompt";
import { parseAsk } from "./lib/notifications";
import { NO_AD_HISTORY, parseAdHistory, recordAdShown, recordFirstAdDay, type AdHistory } from "./lib/ads";

// House ads on this phone: the first day (no ads then), today's count and recent ads, and the view/tap totals
// waiting to go to /v1/ads/stats. Nothing here identifies the reader.
const KEY = "fr.ads";
// Older stores that date or show an earlier visit (src/notifications.ts, src/authPrompt.ts).
const NOTIFY_ASK_KEY = "fr.notifyAsk";
const CARDS_SEEN_KEY = "fr.cardsSeen";
const FLUSH_EVERY_MS = 2 * 60_000;

let history: AdHistory = NO_AD_HISTORY;
let loading: Promise<void> | null = null;
const pending = new Map<string, { views: number; taps: number }>();

export function loadAdHistory() {
  loading ??= Promise.all([KEY, NOTIFY_ASK_KEY, CARDS_SEEN_KEY].map((key) => AsyncStorage.getItem(key).catch(() => null)))
    .then(([raw, ask, seen]) => {
      history = recordFirstAdDay(parseAdHistory(raw ?? null), new Date(), { day: parseAsk(ask ?? null).firstDay, readBefore: parseSeen(seen ?? null).count > 0 });
      save();
      startFlushing();
    });
  return loading;
}

export const getAdHistory = () => history;

function save() {
  void AsyncStorage.setItem(KEY, JSON.stringify(history)).catch(() => {});
}

function count(adId: string, field: "views" | "taps") {
  const total = pending.get(adId) ?? { views: 0, taps: 0 };
  total[field] = Math.min(AD_STATS_MAX_COUNT, total[field] + 1);
  pending.set(adId, total);
}

export function recordAdView(adId: string) {
  history = recordAdShown(history, adId, new Date());
  save();
  count(adId, "views");
}

export function recordAdTap(adId: string) {
  count(adId, "taps");
}

let flushing = false;
async function flush() {
  if (flushing || !pending.size) return;
  flushing = true;
  const items = [...pending.entries()].slice(0, AD_STATS_MAX_ITEMS).map(([adId, total]) => ({ adId, ...total }));
  for (const item of items) pending.delete(item.adId);
  try {
    await apiRequest("POST", "/v1/ads/stats", { body: { items } });
  } catch {
    // Offline or a server error: put the counts back for the next try, within the per-request cap.
    for (const { adId, views, taps } of items) {
      const total = pending.get(adId) ?? { views: 0, taps: 0 };
      pending.set(adId, { views: Math.min(AD_STATS_MAX_COUNT, total.views + views), taps: Math.min(AD_STATS_MAX_COUNT, total.taps + taps) });
    }
  } finally {
    flushing = false;
  }
}

let started = false;
function startFlushing() {
  if (started) return;
  started = true;
  setInterval(() => void flush(), FLUSH_EVERY_MS);
  AppState.addEventListener("change", (state) => {
    if (state !== "active") void flush();
  });
}
