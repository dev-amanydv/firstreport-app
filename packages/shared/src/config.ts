export const TICK_CRON = "*/5 * * * *";
export const TICK_LOCK_ID = 7_315_001;
export const TICK_EXPIRE_SECONDS = 60 * 60;

export const ROBOTS_AGENT = "FirstReportBot";
export const USER_AGENT = `${ROBOTS_AGENT}/0.1`;
export const FETCH_TIMEOUT_MS = 15_000;
export const PAGE_FETCH_GAP_MS = 3_000;
export const ROBOTS_CACHE_MS = 24 * 60 * 60 * 1000;

export const THIN_RSS_WORDS = 60;
export const LEDE_MAX_PARAGRAPHS = 2;
export const LEDE_MAX_WORDS = 120;
export const LEDE_MIN_PARAGRAPH_WORDS = 12;

export const MAX_TITLE_CHARS = 300;
export const MAX_LEDE_CHARS = 1_500;
export const MAX_BODY_CHARS = 20_000;
export const MAX_PAGE_BYTES = 2_000_000;

// Free first pass at hard news only: sections that are never breaking news. The Gemini triage (step 1b) does the rest.
export const FILTERED_URL_PATTERNS = [
  "/live/",
  "live-updates",
  "/opinion/",
  "/editorial/",
  "/blogs/",
  "/reviews/",
  "/life-style/",
  "/lifestyle/",
  "/web-stories/",
  "/webstories/",
  "/photos/",
  "/photogallery/",
  "/video/",
  "/videos/",
  "/astrology/",
  "/recipes/",
  "/how-to/",
  "/brand-post/",
  "/brandpost/",
  "/sponsored/",
  "/trending/",
  "/trends/",
  "/mobiles/",
  "/gadgets/",
  "/audio/",
  "/laptops/",
  "/smart-home/",
  "/home-appliances/",
];
export const FILTERED_TITLE_PATTERNS = [
  /^top \d+\b/i,
  /morning brief/i,
  /horoscope/i,
  /^daily quiz/i,
  /\breview:/i,
  /\bprice in india\b/i,
  /^best .+ under\b/i,
  /^how to\b/i,
  /\bin pics\b/i,
  /\blucky (number|colou?r)/i,
];

// Pictures an outlet sends when a story has no photo, as a Postgres regex. A card shows one only until another
// article about the same Event brings a real photo. msid-47529300 is the Times of India's red "TOI" logo.
export const STAND_IN_IMAGE_PATTERN = "toiimg\\.com/.*msid-47529300([^0-9]|$)";

export const TRACKING_PARAMS = ["fbclid", "gclid", "ref"];
export const TRACKING_PARAM_PREFIXES = ["utm_"];

export const EMBEDDING_DIMENSIONS = 768;

export const TIMEZONE = "Asia/Kolkata";

export const EMBED_MODEL = "gemini-embedding-2";
export const EMBED_TASK_PREFIX = "task: sentence similarity | query: ";
export const EMBED_BATCH_SIZE = 100;
export const TEXT_MODEL = "gemini-3.1-flash-lite";

export const MODEL_PRICES: Record<string, { inputPerMillion: number; outputPerMillion: number }> = {
  "gemini-embedding-2": { inputPerMillion: 0.2, outputPerMillion: 0 },
  "gemini-3.1-flash-lite": { inputPerMillion: 0.25, outputPerMillion: 1.5 },
};

export const GEMINI_MAX_RETRIES = 5;
export const GEMINI_BASE_DELAY_MS = 2_000;
export const GEMINI_MAX_DELAY_MS = 65_000;

export const NEAR_DUP_SAME_SOURCE = 0.97;
export const NEAR_DUP_WINDOW_HOURS = 72;

export const EVENT_JOIN = 0.94;
export const EVENT_BORDER_LOW = 0.86;
export const EVENT_WINDOW_HOURS = 72;
export const EVENT_CANDIDATES = 3;

export const LABEL_PAIR_COUNT = 200;
export const LABEL_MIN_SCORE = 0.8;
export const LABEL_BAND_WIDTH = 0.05;
export const LABEL_TARGET_PRECISION = 0.95;
export const LABEL_TARGET_RECALL = 0.95;

// Step 1b: one Flash-Lite call sorts up to TRIAGE_BATCH new headlines into hard news (kept) and soft news (skipped).
// In testing mode it waits for triageMinBatch headlines or for the oldest to wait triageFlushMinutes (MODE_LIMITS),
// to save requests; in production it runs every tick. Articles still untriaged after TRIAGE_MAX_WAIT_MINUTES are kept unread,
// so a Gemini outage never loses breaking news.
export const TRIAGE_BATCH = 50;
export const TRIAGE_MAX_WAIT_MINUTES = 20;
// Major film news (releases, awards, box-office records) kept per IST day, about 6% of the feed. Approximate: it counts
// today's entertainment cards plus what the current run kept. Deaths, arrests and court cases are never capped.
export const FILM_DAILY_MAX = 30;
export const EVENT_ASK_MAX_WAIT_HOURS = 2;

export const CARD_MODEL = TEXT_MODEL;
export const CARD_MAX_ARTICLES = 5;
export const CARD_MAX_WORDS = 60;
export const HEADLINE_MAX_WORDS = 12;
export const CARD_LEDE_MAX_CHARS = 1_000;
export const CARDS_PER_TICK = 40;
// An Event gets its card once it has waited this long for sibling articles, or at once when it already has
// articles from CARD_FAST_SOURCES outlets (breaking news). Ready Events are carded most-covered, then newest, first.
export const CARD_SETTLE_MINUTES = 10;
export const CARD_FAST_SOURCES = 2;
export const CARD_MAX_AGE_HOURS = 24;
// New feed items older than this are not stored: they could never become a card. City feeds go back weeks.
export const INGEST_MAX_AGE_HOURS = 24;
// Places one card can be tagged with, before each city's state is added.
export const CARD_MAX_PLACES = 3;

// Starting values for gemini-embedding-2 Event centroids; tune with pnpm label:pairs --events.
export const STORY_JOIN = 0.9;
export const STORY_BORDER_LOW = 0.85;
export const STORY_WINDOW_DAYS = 30;
export const STORY_RECENT_EVENTS = 3;
export const STORY_CANDIDATES = 3;
export const STORY_LABEL_PAIR_COUNT = 100;
export const STORY_LABEL_MIN_SCORE = 0.8;
export const SUMMARY_TARGET_WORDS = 120;
export const SUMMARY_MAX_WORDS = 150;

export const MATERIAL_WINDOW_HOURS = 24;
export const MAX_REGENS = 3;

// Paid-price USD per day. Soft skips the material-change step; hard also pauses card writing.
export const DAILY_BUDGET_SOFT = 1.5;
export const DAILY_BUDGET_HARD = 3.0;

export const NIGHTLY_CRON = "30 2 * * *"; // 02:30 in TIMEZONE
export const NIGHTLY_EXPIRE_SECONDS = 60 * 60;
export const MERGE_WINDOW_HOURS = 48;
export const BODY_RETENTION_DAYS = 14;
export const STORY_DORMANT_DAYS = 30;
export const SOURCE_SILENT_HOURS = 24;

// Admin "regenerate" and "flip to contested" are pg-boss jobs the worker runs, so the API never calls Gemini.
export const REGEN_QUEUE = "regen";
export const REGEN_EXPIRE_SECONDS = 15 * 60;

export const API_PORT = 3000;
export const PUBLIC_CACHE_SECONDS = 60;
export const FEED_PAGE_DEFAULT = 20;
export const FEED_PAGE_MAX = 50;
// Feed sort key = first_seen_at + least(article_count, FEED_BOOST_MAX_ARTICLES) * FEED_BOOST_MINUTES.
export const FEED_BOOST_MINUTES = 10;
export const FEED_BOOST_MAX_ARTICLES = 5;
export const CARD_MAX_SOURCES = 5;
// Local news (packages/shared/src/places.ts). With a reader's place, Top stories and the local tab add these hours to
// the sort key of cards from their city, or from elsewhere in their state.
export const LOCAL_BOOST_CITY_HOURS = 4;
export const LOCAL_BOOST_STATE_HOURS = 2;
// How far from a listed city a phone still counts as being there.
export const PLACE_CITY_RADIUS_KM = 40;
// The "all caught up" page comes after the category's cards from this window.
export const FEED_PROGRESS_WINDOW_HOURS = 24;
export const SHOW_AI_LABEL = false;
// Explore tab: storylines still developing, the Events most outlets covered, and today's topics.
export const EXPLORE_DEVELOPING_MIN_EVENTS = 3;
export const EXPLORE_DEVELOPING_WINDOW_HOURS = 72;
export const EXPLORE_DEVELOPING_LIMIT = 10;
export const EXPLORE_WINDOW_HOURS = 24;
export const EXPLORE_MOST_COVERED_MIN_SOURCES = 2;
export const EXPLORE_MOST_COVERED_LIMIT = 10;
export const EXPLORE_TOPICS_MIN_EVENTS = 2;
export const EXPLORE_TOPICS_LIMIT = 10;
// Onboarding tour: the newest card of a recent Story with enough Events to show History and Story so far.
// Tried in order: TOUR_MIN_EVENTS within TOUR_WINDOW_HOURS, then 2 Events within the same window, then 2
// within TOUR_FALLBACK_WINDOW_HOURS, so there is nearly always a card to show.
export const TOUR_MIN_EVENTS = 3;
export const TOUR_WINDOW_HOURS = 72;
export const TOUR_FALLBACK_WINDOW_HOURS = 7 * 24;
// Search: Postgres full-text over published cards from this window (no index needed at this size).
export const SEARCH_WINDOW_DAYS = 30;
export const SEARCH_QUERY_MIN = 2;
export const SEARCH_QUERY_MAX = 100;
export const SEARCH_LIMIT_DEFAULT = 20;
export const SEARCH_LIMIT_MAX = 50;

// Left/right perspectives (and the "contested" call that gates them) are paused. Off unless
// PERSPECTIVES_ENABLED=true: the card prompt then asks Gemini for facts only, and the API and admin
// show nothing about perspectives. Read at call time so tests can flip it.
export function perspectivesEnabled() {
  return process.env.PERSPECTIVES_ENABLED === "true";
}
// APP_MODE switches Gemini spend between testing (the dev server before launch: thin news, a hard daily spend
// stop) and production (no caps; only the budget brake above). Anything but "production" is testing, so a missing
// value is the cheap mode. Read at call time so tests can flip it.
export type AppMode = "testing" | "production";
export function appMode(): AppMode {
  return process.env.APP_MODE === "production" ? "production" : "testing";
}
export type ModeLimits = {
  // USD at estimated paid prices (llm_calls.cost_usd, IST day); every Gemini call is refused past it. null = none.
  dailySpendStopUsd: number | null;
  // Gemini requests per model per IST day; a model left out has no cap.
  dailyRequests: Record<string, number>;
  // New (non-skipped) articles per IST day and per rolling hour; null = no cap.
  articlesPerDay: number | null;
  articlesPerHour: number | null;
  cardsPerTick: number;
  triageMinBatch: number;
  triageFlushMinutes: number;
  // Step 12 (material-change rewrites) runs at all, and stops once a model has used this share of its daily cap.
  materialChecks: boolean;
  materialStopShare: number;
  // Cards translated per language per IST day; null = no cap (TRANSLATION_DAILY_USD still applies).
  translationsPerDay: number | null;
  // Read-aloud characters in any TTS_CAP_WINDOW_DAYS; the two modes together stay under TTS_FREE_MONTHLY_CHARS.
  ttsChars: number;
};
export const MODE_LIMITS: Record<AppMode, ModeLimits> = {
  // Starting values for about ₹20–30 a day; compare the admin cost page with the Google bill and tune.
  testing: {
    dailySpendStopUsd: 0.25,
    dailyRequests: { [TEXT_MODEL]: 200, [EMBED_MODEL]: 150 },
    articlesPerDay: 80,
    articlesPerHour: 6,
    cardsPerTick: 5,
    triageMinBatch: 20,
    triageFlushMinutes: 15, // keep under TRIAGE_MAX_WAIT_MINUTES, or articles skip the triage unread
    materialChecks: false,
    materialStopShare: 0.8,
    translationsPerDay: 20,
    ttsChars: 50_000,
  },
  production: {
    dailySpendStopUsd: null,
    dailyRequests: {},
    articlesPerDay: null,
    articlesPerHour: null,
    cardsPerTick: CARDS_PER_TICK,
    triageMinBatch: 1,
    triageFlushMinutes: 0,
    materialChecks: true,
    materialStopShare: 0.8,
    translationsPerDay: null,
    ttsChars: 900_000,
  },
};
export function modeLimits(): ModeLimits {
  return MODE_LIMITS[appMode()];
}
// Sent as minAppVersion because every app build expects the key. The minimum that is enforced is set per store at
// /admin/updates (app_releases.min_version).
export const MIN_APP_VERSION = "1.0.0";

// App updates (2026-12-28): announced at /admin/updates, sent in /v1/config. A newer version shows quietly in Account
// at once; the "What's new" sheet opens after this many cards in a visit where no other sheet has opened, at most
// UPDATE_PROMPT_MAX times per version and UPDATE_PROMPT_GAP_DAYS apart.
export const UPDATE_PROMPT_AFTER_CARDS = 4;
export const UPDATE_PROMPT_MAX = 2;
export const UPDATE_PROMPT_GAP_DAYS = 7;
export const UPDATE_NOTES_MAX = 5;
export const UPDATE_NOTE_MAX_CHARS = 90;
// The Play listing, prefilled in the admin. The App Store address is known once that listing exists.
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=in.firstreport.app";
// The app asks for /v1/config again when it comes back to the front after this long, so a phone that never closes
// the app still hears about an update.
export const APP_CONFIG_STALE_MS = 60 * 60_000;

// Privacy policy, terms and contact page, served by the API at /privacy, /terms and /contact (apps/api/src/legal).
// The name on the Google Play and App Store listings; under the phone's icon it is just "FirstReport". Google Play
// asks the account-deletion page to show the listing's name.
export const STORE_NAME = "FirstReport News";
// The company behind the app: the Google Play developer account's legal entity, named on the privacy, terms and contact pages
// because Play's news-app declaration asks for contact details for it.
export const PUBLISHER_NAME = "DaddysData Analytica AI Pvt. Ltd";
export const CONTACT_EMAIL = "info@firstreport.news";
export const LEGAL_UPDATED = "29 December 2026";
export const LEGAL_CACHE_SECONDS = 3600;
export const CATEGORY_LABELS = {
  national: "National & Politics",
  business: "Business & Economy",
  technology: "Technology",
  sports: "Sports",
  entertainment: "Entertainment",
  world: "World",
} as const;
// For the app's category strip and card meta line.
export const CATEGORY_SHORT_LABELS = {
  national: "National",
  business: "Business",
  technology: "Technology",
  sports: "Sports",
  entertainment: "Entertainment",
  world: "World",
} as const;

export const ADMIN_PAGE_SIZE = 50;
export const COST_PAGE_DAYS = 30;
// Admin cost page: how long news takes to reach a card, and how far behind each outlet's feed runs.
export const FRESHNESS_PAGE_DAYS = 7;

// Sign-in box for readers who are not signed in: after these many cards seen (counted once each,
// across app opens), then on every AUTH_PROMPT_EVERY-th card after the last of them.
export const AUTH_PROMPT_AT = [3, 5, 7];
export const AUTH_PROMPT_EVERY = 7;
// Bytes of randomness in a session token.
export const SESSION_TOKEN_BYTES = 32;

// Saved stories: kept on the phone for everyone, and on the account once signed in. At most this many;
// saving past it drops the oldest.
export const SAVED_MAX = 500;

// Edit profile (signed-in readers): a display name of at most PROFILE_NAME_MAX characters, and an uploaded photo
// the phone crops square and resizes to AVATAR_PX before sending; the API refuses one over AVATAR_MAX_BYTES.
// The photo's URL changes with each upload, so it is cached for AVATAR_CACHE_SECONDS.
export const PROFILE_NAME_MAX = 40;
export const AVATAR_PX = 320;
export const AVATAR_MAX_BYTES = 150_000;
export const AVATAR_CACHE_SECONDS = 365 * 24 * 60 * 60;

// Daily quiz: QUIZ_QUESTIONS multiple-choice questions, the same for every reader, written once a day at
// QUIZ_CRON (in TIMEZONE) from the most-covered published cards of the last QUIZ_WINDOW_HOURS, at most one per
// Story. One Gemini call (plus one retry). The answers stay on the phone; there are no server-side scores.
export const QUIZ_QUESTIONS = 5;
export const QUIZ_OPTIONS = 4;
export const QUIZ_EVENT_POOL = 24;
export const QUIZ_WINDOW_HOURS = 24;
export const QUIZ_CRON = "0 7 * * *"; // 07:00 in TIMEZONE
export const QUIZ_EXPIRE_SECONDS = 15 * 60;
export const QUIZ_MODEL = TEXT_MODEL;
export const QUIZ_PROMPT_VERSION = 3;
export const QUIZ_QUESTION_MAX_WORDS = 25;
export const QUIZ_OPTION_MAX_WORDS = 8;
// Share of the correct answer's words that must appear in its card, so the answer comes from the card.
export const QUIZ_ANSWER_MIN_OVERLAP = 0.6;

// Daily reading streak, kept on the phone: a day counts after this many distinct cards, or a finished quiz.
// One missed day a week is covered by a free freeze.
export const STREAK_MIN_CARDS = 5;
// TIMEZONE's offset from UTC; India has no daylight saving. The app counts streak days with it.
export const TIMEZONE_UTC_OFFSET_MINUTES = 330;

// Read aloud (2026-12-18): Google Cloud Text-to-Speech, Chirp 3 HD, Indian English. The one exception to
// "Gemini only" (CLAUDE.md §2). A card is voiced the first time any reader taps its speaker, stored as an MP3 in
// Cloudflare R2, and served from there to everyone after; a rewritten card gets a new file on its next tap.
// Pick the voice and rate by ear with `pnpm tts:sample`. Changing either re-voices cards on their next tap.
export const TTS_PROVIDER = "google-chirp3-hd";
export const TTS_LANGUAGE = "en-IN";
export const TTS_VOICE = "en-IN-Chirp3-HD-Kore"; // picked by ear 2026-12-18 from pnpm tts:sample
export const TTS_SPEAKING_RATE = 0.95;
// Chirp markup tag between the headline and the card text ([pause short] | [pause] | [pause long]).
export const TTS_HEADLINE_PAUSE = "[pause]";
// Voices `pnpm tts:sample` tries when none are named: female then male en-IN Chirp 3 HD voices.
export const TTS_SAMPLE_VOICES = ["Aoede", "Kore", "Leda", "Charon", "Orus", "Puck"].map((v) => `${TTS_LANGUAGE}-Chirp3-HD-${v}`);
export const TTS_SAMPLE_RATES = [0.95, 1.0, 1.08];
// The Hindi voice (picked by ear 2026-12-26: Kore, slow and loud).
export const TTS_HINDI_LANGUAGE = "hi-IN";
export const TTS_HINDI_VOICE = "hi-IN-Chirp3-HD-Kore";
export const TTS_HINDI_SPEAKING_RATE = 0.8;
export const TTS_HINDI_GAIN_DB = 10; // Google limits the peaks itself: about 5 dB louder, no clipping (measured 2026-12-26)
export const TTS_HINDI_SAMPLE_RATES = [0.8, 0.85, 0.9];
// HARD STOP: Chirp 3 HD is free up to this many characters a month, every language together. The caps are
// MODE_LIMITS.ttsChars: production's and testing's (a developer's own database, `pnpm tts:sample`) together stay under
// it. Past its cap a server answers 503 for new cards, which hide their speaker.
export const TTS_FREE_MONTHLY_CHARS = 1_000_000;
// Counted over a rolling window as long as the longest month, so no calendar month, in Google's time zone or ours,
// can hold more than the cap.
export const TTS_CAP_WINDOW_DAYS = 31;
// The last part of the cap is kept for driving mode's headlines: whole cards (the speaker, "Full stories") stop
// this share below it, so a busy month never silences the short clips.
export const TTS_HEADLINE_RESERVE_SHARE = 0.25;
// Silence added to the end of every clip: the gap between two stories in driving mode (2026-12-22).
export const TTS_END_GAP_MS = 1_000;
// How many stories one driving-mode session holds, newest first, from the past FEED_PROGRESS_WINDOW_HOURS.
export const LISTEN_QUEUE_MAX = 50;
// Clips kept on the phone beyond the one playing, for stretches with no signal. Fewer whole cards: each is
// about 25 s long, and every one prepared may cost characters.
export const LISTEN_AHEAD = { headlines: 10, full: 4 } as const;
export const LISTEN_PARALLEL_DOWNLOADS = 2;
export const LISTEN_RETRY_MS = 4_000;
// A clip whose address is known but whose file keeps failing is skipped after this many tries.
export const LISTEN_DOWNLOAD_TRIES = 5;
// With no signal for this long, driving mode stops waiting (it plays silence meanwhile to stay alive).
export const LISTEN_WAIT_MAX_MS = 15 * 60_000;
// Chirp 3 HD list price, for tts_calls.cost_usd only (the free tier makes the real bill $0 under the cap).
export const TTS_USD_PER_MILLION_CHARS = 30;
export const TTS_TIMEOUT_MS = 15_000;
// The MP3's address never changes (it carries the text hash), so it is cached for a year.
export const TTS_AUDIO_CACHE_SECONDS = 365 * 24 * 60 * 60;
// Acronyms an Indian newsreader says letter by letter. Others (ISRO, NITI, SEBI, NEET) are read as words,
// which is what the voice already does with an all-capitals word it can pronounce.
export const TTS_SPELLED_ACRONYMS = [
  "BJP", "CBI", "ED", "NIA", "RBI", "AAP", "TMC", "DMK", "CPI", "CPM", "NDA", "UPA", "IPL", "ICC", "BCCI", "GST",
  "UPI", "FIR", "PIL", "IAS", "IPS", "CRPF", "BSF", "NDRF", "SDRF", "IMD", "IIT", "IIM", "AIIMS", "UAE", "UK", "US",
  "UN", "EU", "GDP", "MLA", "MP", "CM", "PM", "SC", "HC", "LoC", "LAC", "EVM", "NHAI", "DGCA", "SBI", "LIC", "PSU",
];
// Words Chirp gets wrong, with their sound in IPA (input.customPronunciations). Add one only after hearing it.
export const TTS_PRONUNCIATIONS: { phrase: string; ipa: string }[] = [];

// On unless TTS_ENABLED=false. The API also needs GOOGLE_TTS_CREDENTIALS and the R2_* settings to offer it.
export function ttsSwitchedOn() {
  return process.env.TTS_ENABLED !== "false";
}

// Push notifications (2026-12-19), through the Expo Push Service (FCM V1 for Android, APNs for iOS).
// Off unless PUSH_ENABLED=true, so a dev server never pushes to testers by accident. Read at call time so tests can flip it.
export function pushEnabled() {
  return process.env.PUSH_ENABLED === "true";
}
// Android channels; the app creates them at launch and the server names one in every message.
export const PUSH_CHANNEL_BREAKING = "breaking";
export const PUSH_CHANNEL_DAILY = "daily";
// Breaking news, picked by the tick with no Gemini call: a published card that ≥ BREAKING_MIN_OUTLETS outlets
// covered within BREAKING_MAX_AGE_MINUTES of its first report. The admin cost page shows how many cards qualified
// each day, so tune them on real data. Keep the age above the gap, or a card that has to wait its turn expires first.
export const BREAKING_MIN_OUTLETS = 2;
export const BREAKING_MAX_AGE_MINUTES = 180;
// A day outside quiet hours has room for about this many pushes at the normal gap, so ordinary stories can't use
// up the day's limit by noon.
export const BREAKING_DAILY_MAX = 10;
export const BREAKING_MIN_GAP_MINUTES = 90;
// A big story (this many outlets) waits only the short gap.
export const BREAKING_MAJOR_OUTLETS = 4;
export const BREAKING_MAJOR_GAP_MINUTES = 20;
// No second push for the same Story within this long.
export const BREAKING_STORY_COOLDOWN_HOURS = 6;
// Quiet hours in TIMEZONE, as hours of the day: nothing is pushed from QUIET_START until QUIET_END. A breaking push
// held by quiet hours is dropped, not queued (by morning it is old news).
export const PUSH_QUIET_START_HOUR = 22;
export const PUSH_QUIET_END_HOUR = 7;
// How long Expo/FCM/APNs keep trying to deliver: stale breaking news is noise.
export const PUSH_TTL_BREAKING_SECONDS = 3 * 60 * 60;
export const PUSH_TTL_QUIZ_SECONDS = 12 * 60 * 60;
// The notification body: the card's first sentence, cut to this many characters.
export const PUSH_BODY_MAX_CHARS = 110;
// Expo keeps receipts 24 h; checking after 15 min is what it advises.
export const PUSH_RECEIPT_DELAY_MINUTES = 15;
export const PUSH_RECEIPT_MAX_AGE_HOURS = 24;
// Admin "Send as breaking" is a pg-boss job the worker runs, like regen.
export const PUSH_QUEUE = "push";
export const PUSH_EXPIRE_SECONDS = 15 * 60;
// Hidden test endpoint (POST /admin/api/push-test): the worker sends, the API waits this long for the result.
export const PUSH_TEST_QUEUE = "push-test";
export const PUSH_TEST_WAIT_MS = 20_000;
export const PUSH_TEST_POLL_MS = 500;
// Sending a test to every registered phone needs all: true and stops at this many.
export const PUSH_TEST_MAX_DEVICES = 50;
// The phone's own streak reminder (a local notification), at this time in TIMEZONE, only when the streak is at
// least STREAK_REMINDER_MIN_DAYS and today does not count yet.
export const STREAK_REMINDER_HOUR = 20;
export const STREAK_REMINDER_MINUTE = 30;
export const STREAK_REMINDER_MIN_DAYS = 2;
// The soft ask for notification permission: a sheet after this many cards in a visit on a later day than the
// first, at most PUSH_ASK_MAX times, PUSH_ASK_GAP_DAYS apart.
export const PUSH_ASK_AFTER_CARDS = 10;
export const PUSH_ASK_MAX = 2;
export const PUSH_ASK_GAP_DAYS = 3;

// House ads (Taxila), shown as cards in the feed. Off unless ADS_ENABLED=true; read at call time so tests can flip it.
// Never in a new reader's first visit (their first IST day) and never in the first cards of a visit: the first ad
// follows card AD_FIRST_AFTER, then one every AD_EVERY cards, at most AD_MAX_PER_VISIT a visit and AD_MAX_PER_DAY a day.
export function adsEnabled() {
  return process.env.ADS_ENABLED === "true";
}
export const AD_FIRST_AFTER = 6;
export const AD_EVERY = 10;
export const AD_MAX_PER_VISIT = 3;
export const AD_MAX_PER_DAY = 6;
// Our own text on the card, under the creative.
export const AD_ADVERTISER_MAX_CHARS = 40;
export const AD_HEADLINE_MAX_WORDS = 8;
export const AD_BODY_MAX_WORDS = 20;
export const AD_CTA_MAX_CHARS = 18;
export const AD_ALT_MAX_CHARS = 200;
// The creative: JPEG, PNG or WebP, uploaded from the admin to R2 at ads/<id>/<hash>.<ext>, served immutable.
export const AD_IMAGE_MAX_BYTES = 1_500_000;
export const AD_IMAGE_CACHE_SECONDS = 365 * 24 * 60 * 60;
// A view counts once the ad page has been in front of the reader this long.
export const AD_VIEW_MIN_MS = 1000;
// The phone sends its view/tap counts in batches; a request carries at most this many ads and this much per ad.
export const AD_STATS_MAX_ITEMS = 20;
export const AD_STATS_MAX_COUNT = 50;
// The admin's stats columns.
export const AD_STATS_DAYS = [7, 30];

// Languages. English is written first and is the only source of facts; the worker translates approved cards into the
// others. TRANSLATE_LANGUAGES lists the ones that are on ("hi"); unset = English only, everywhere. Read at call time.
export const LANGUAGES = ["en", "hi"] as const;
export type Lang = (typeof LANGUAGES)[number];
export type TargetLang = Exclude<Lang, "en">;
export function translateLanguages(): TargetLang[] {
  const on = (process.env.TRANSLATE_LANGUAGES ?? "").split(",").map((lang) => lang.trim());
  return LANGUAGES.filter((lang): lang is TargetLang => lang !== "en" && on.includes(lang));
}
export const TRANSLATION_MODEL = TEXT_MODEL;
// Hard daily stop (IST day, estimated prices) for all translation calls together: about $3 a month.
// It is let out evenly over the day (dayFraction): at midnight the whole of it used to go on yesterday's news.
export const TRANSLATION_DAILY_USD = 0.1;
// Kept back from Gemini's own translations to pay for its meaning check of Google's, while Google is on.
export const TRANSLATION_CHECK_RESERVE_USD = 0.01;
// Google Translate takes over cards once Gemini's share is used. HARD STOP: the free allowance is 500,000 characters a
// month, and a month in any time zone touches at most 32 of our days, so 32 × this must stay under it.
export const GOOGLE_TRANSLATE_FREE_MONTHLY_CHARS = 500_000;
export const GOOGLE_TRANSLATE_DAILY_CHARS = 15_500;
// How much of the TIMEZONE day has passed, 0 to 1.
export function dayFraction(now: Date) {
  const day = 86_400_000;
  return ((now.getTime() + TIMEZONE_UTC_OFFSET_MINUTES * 60_000) % day) / day;
}
export const TRANSLATIONS_PER_TICK = 40;
// The hourly Claude scheduled task (2026-12-26) translates what Gemini's money did not reach, through /agent/*. The API
// hands its requests to the worker as pg-boss jobs and waits for the answer.
export const AGENT_QUEUE = "agent-translate";
export const AGENT_EXPIRE_SECONDS = 60;
export const AGENT_WAIT_MS = 30_000;
export const AGENT_POLL_MS = 250;
export const AGENT_BATCH = 10;
export const AGENT_MAX_PER_RUN = 500;
export const AGENT_WINDOW_HOURS = 24;
// Headline clips made before anyone plays them, both languages together, per IST day and let out evenly over it. They
// also count toward MODE_LIMITS.ttsChars. Few per call, so a call ends well before Cloudflare's 100 s limit.
export const AGENT_AUDIO_DAILY_CHARS = 10_000;
export const AGENT_AUDIO_PER_CALL = 10;
// Only fresh news: there is not enough for every card, and older ones have mostly been read.
export const TRANSLATION_WINDOW_HOURS = 6;
// Hindi needs more words than English for the same facts, so the limits are looser than the English card's.
// The prompt asks for the target; up to the maximum is accepted.
export const TRANSLATION_HEADLINE_TARGET_WORDS = 15;
export const TRANSLATION_HEADLINE_MAX_WORDS = 17;
export const TRANSLATION_TARGET_WORDS = 60;
export const TRANSLATION_MAX_WORDS = 70;
export const TRANSLATION_SUMMARY_MAX_WORDS = 175;
// Share of letters that must be in the language's own script; the rest leaves room for LNG, BJP and the like.
export const TRANSLATION_MIN_SCRIPT_SHARE = 0.7;
