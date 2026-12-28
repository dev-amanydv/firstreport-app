import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { EMBEDDING_DIMENSIONS, type TargetLang, type UpdateNote } from "@fr/shared";

export type FeedState = Record<string, { etag: string | null; lastModified: string | null }>;

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const tz = (name: string) => timestamp(name, { withTimezone: true });
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const articleStatus = pgEnum("article_status", ["new", "assigned", "skipped"]);
export const eventStatus = pgEnum("event_status", ["collecting", "published", "hidden", "failed", "merged"]);
export const storyStatus = pgEnum("story_status", ["active", "dormant"]);
export const category = pgEnum("category", [
  "national",
  "business",
  "technology",
  "sports",
  "entertainment",
  "world",
  "other",
]);
export const llmPurpose = pgEnum("llm_purpose", [
  "embed",
  "same_event",
  "card",
  "validate_retry",
  "story_link",
  "summary",
  "material_change",
  "triage",
  "quiz",
  "translate",
  "translate_check",
]);
export const adminActionType = pgEnum("admin_action_type", [
  "hide",
  "unhide",
  "regen",
  "flip_contested",
  "merge_events",
  "move_event",
  "merge_stories",
  "rename_story",
  "toggle_source",
  "push_breaking",
  "block_push",
  "ad_create",
  "ad_update",
  "ad_toggle",
  "retranslate",
  "edit_name",
  "release_update",
]);

export const sources = pgTable("sources", {
  id: id(),
  name: text("name").notNull().unique(),
  domain: text("domain").notNull(),
  rssUrls: text("rss_urls").array().notNull(),
  active: boolean("active").notNull().default(true),
  lean: text("lean"),
  feedState: jsonb("feed_state").$type<FeedState>().notNull().default({}),
  lastFetchedAt: tz("last_fetched_at"),
  lastNewItemAt: tz("last_new_item_at"),
});

export const stories = pgTable("stories", {
  id: id(),
  label: text("label").notNull(),
  eventCount: integer("event_count").notNull().default(1),
  firstEventAt: tz("first_event_at").notNull(),
  lastEventAt: tz("last_event_at").notNull(),
  status: storyStatus("status").notNull().default("active"),
});

export const events = pgTable(
  "events",
  {
    id: id(),
    status: eventStatus("status").notNull().default("collecting"),
    centroid: vector("centroid", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
    articleCount: integer("article_count").notNull().default(1),
    firstSeenAt: tz("first_seen_at").notNull(),
    lastArticleAt: tz("last_article_at").notNull(),
    headline: text("headline"),
    neutral: text("neutral"),
    contested: boolean("contested"),
    contestedReason: text("contested_reason"),
    leftText: text("left_text"),
    rightText: text("right_text"),
    category: category("category"),
    entities: text("entities").array().notNull().default([]),
    storyLabel: text("story_label"),
    // Where it happens: place ids (packages/shared/src/places.ts), each city with its state. Empty for national news.
    places: text("places").array().notNull().default([]),
    // Matters mainly to people in those states: other readers' feeds, breaking pushes and the quiz leave it out.
    localOnly: boolean("local_only").notNull().default(false),
    imageUrl: text("image_url"),
    storyId: uuid("story_id").references(() => stories.id),
    regenCount: integer("regen_count").notNull().default(0),
    needsRecheck: boolean("needs_recheck").notNull().default(false),
    genVersion: integer("gen_version"),
    mergedIntoId: uuid("merged_into_id").references((): AnyPgColumn => events.id),
    cardGeneratedAt: tz("card_generated_at"),
    // Read aloud: the R2 address of the card's MP3 and the hash of the text it speaks (apps/api/src/tts).
    // The API serves the URL only while the hash still matches the card, so a rewrite is voiced again.
    audioUrl: text("audio_url"),
    audioTextHash: text("audio_text_hash"),
    audioGeneratedAt: tz("audio_generated_at"),
    // Driving mode: the same pair for the clip that says only the headline.
    headlineAudioUrl: text("headline_audio_url"),
    headlineAudioHash: text("headline_audio_hash"),
    // Admin's "Never push": the breaking-news step leaves this Event alone.
    pushBlocked: boolean("push_blocked").notNull().default(false),
    // Explore search; events_search_doc() is defined in migration 0004.
    searchDoc: tsvector("search_doc").generatedAlwaysAs(sql`events_search_doc(headline, neutral, entities)`),
  },
  (t) => [
    index("events_status_first_seen_idx").on(t.status, t.firstSeenAt.desc()),
    index("events_search_doc_idx").using("gin", t.searchDoc),
    index("events_category_first_seen_idx").on(t.category, t.firstSeenAt.desc()),
    index("events_story_first_seen_idx").on(t.storyId, t.firstSeenAt),
    index("events_last_article_idx").on(t.lastArticleAt),
  ],
);

export const articles = pgTable(
  "articles",
  {
    id: id(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id),
    url: text("url").notNull(),
    canonicalUrl: text("canonical_url").notNull(),
    guid: text("guid"),
    title: text("title").notNull(),
    lede: text("lede").notNull(),
    bodyText: text("body_text"),
    contentHash: text("content_hash").notNull(),
    imageUrl: text("image_url"),
    publishedAt: tz("published_at").notNull(),
    fetchedAt: tz("fetched_at").notNull().defaultNow(),
    updatedAt: tz("updated_at").notNull().defaultNow(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    eventId: uuid("event_id").references(() => events.id),
    status: articleStatus("status").notNull().default("new"),
    // Set by step 1b (hard-news triage), kept or not; only triaged articles are embedded.
    triagedAt: tz("triaged_at"),
  },
  (t) => [
    uniqueIndex("articles_source_canonical_url_key").on(t.sourceId, t.canonicalUrl),
    uniqueIndex("articles_source_guid_key").on(t.sourceId, t.guid).where(sql`${t.guid} is not null`),
    uniqueIndex("articles_source_content_hash_key").on(t.sourceId, t.contentHash),
    index("articles_source_published_idx").on(t.sourceId, t.publishedAt),
    index("articles_event_idx").on(t.eventId),
  ],
);

export const storySummaries = pgTable("story_summaries", {
  id: id(),
  storyId: uuid("story_id")
    .notNull()
    .references(() => stories.id),
  asOfEventId: uuid("as_of_event_id")
    .notNull()
    .unique()
    .references(() => events.id),
  summary: text("summary").notNull(),
  createdAt: createdAt(),
});

// Translated story text, written by the worker's last tick step. A failed row stops the same text from being tried
// again; readers get English instead.
export const translationStatus = pgEnum("translation_status", ["ok", "failed"]);
const lang = () => text("lang").$type<TargetLang>().notNull();

// source_hash is cardTextHash of the English card it was made from (translations.ts): after a rewrite it no longer
// matches, so the old translation is not served and a new one is written.
export const eventTranslations = pgTable(
  "event_translations",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    lang: lang(),
    status: translationStatus("status").notNull(),
    headline: text("headline"),
    neutral: text("neutral"),
    sourceHash: text("source_hash").notNull(),
    errors: text("errors").array().notNull().default([]),
    promptVersion: integer("prompt_version").notNull(),
    createdAt: createdAt(),
    // Read aloud and driving mode in this language, like events.audio_url and headline_audio_url.
    audioUrl: text("audio_url"),
    audioHash: text("audio_hash"),
    headlineAudioUrl: text("headline_audio_url"),
    headlineAudioHash: text("headline_audio_hash"),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.lang] })],
);

// Summaries are never edited, so they need no hash.
export const summaryTranslations = pgTable(
  "summary_translations",
  {
    summaryId: uuid("summary_id")
      .notNull()
      .references(() => storySummaries.id, { onDelete: "cascade" }),
    lang: lang(),
    status: translationStatus("status").notNull(),
    summary: text("summary"),
    errors: text("errors").array().notNull().default([]),
    promptVersion: integer("prompt_version").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.summaryId, t.lang] })],
);

// The Story's name as shown above a headline; served only while source_label is still the Story's label.
export const storyTranslations = pgTable(
  "story_translations",
  {
    storyId: uuid("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    lang: lang(),
    sourceLabel: text("source_label").notNull(),
    label: text("label").notNull(),
  },
  (t) => [primaryKey({ columns: [t.storyId, t.lang] })],
);

// The names list: one spelling per person, place or organisation, so every card writes it the same way.
// name_key is the English name in lower case. edited: corrected in the admin.
export const nameTranslations = pgTable(
  "name_translations",
  {
    lang: lang(),
    nameKey: text("name_key").notNull(),
    name: text("name").notNull(),
    edited: boolean("edited").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.nameKey] })],
);

export const llmCalls = pgTable("llm_calls", {
  id: id(),
  purpose: llmPurpose("purpose").notNull(),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  costUsd: numeric("cost_usd", { precision: 12, scale: 6, mode: "number" }).notNull().default(0),
  latencyMs: integer("latency_ms").notNull(),
  ok: boolean("ok").notNull(),
  error: text("error"),
  createdAt: createdAt(),
});

// One row per Text-to-Speech call (read aloud). Apart from llm_calls, so Chirp's list price never counts
// toward the Gemini budget brake. The monthly character cap sums ok rows.
export const ttsCalls = pgTable(
  "tts_calls",
  {
    id: id(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    provider: text("provider").notNull(),
    voice: text("voice").notNull(),
    chars: integer("chars").notNull(),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6, mode: "number" }).notNull().default(0),
    latencyMs: integer("latency_ms").notNull(),
    ok: boolean("ok").notNull(),
    error: text("error"),
    // Made ahead by the hourly task, not for a reader: held to AGENT_AUDIO_DAILY_CHARS as well.
    premade: boolean("premade").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("tts_calls_created_idx").on(t.createdAt)],
);

// Append-only, one row per Google Translate request, written before it is sent: the hard stop sums `chars` of every
// row, answered or not.
export const googleTranslateCalls = pgTable(
  "google_translate_calls",
  {
    id: id(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    chars: integer("chars").notNull(),
    ok: boolean("ok").notNull(),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("google_translate_calls_created_idx").on(t.createdAt)],
);

export const adminActions = pgTable("admin_actions", {
  id: id(),
  action: adminActionType("action").notNull(),
  targetId: uuid("target_id").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Which photo the account shows: Google's, one the reader uploaded (user_avatars), or none (initials).
export const pictureChoice = pgEnum("picture_choice", ["google", "custom", "none"]);

// Optional sign-in (Google only). Reading never needs an account.
// name and picture_url are Google's and are refreshed at every sign-in; display_name and picture_choice are
// the reader's own edits, so a later sign-in never undoes them.
export const users = pgTable("users", {
  id: id(),
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull(),
  name: text("name"),
  pictureUrl: text("picture_url"),
  displayName: text("display_name"),
  pictureChoice: pictureChoice("picture_choice").notNull().default("google"),
  // Set on each upload; it versions the photo's URL so caches never serve an old one.
  avatarUpdatedAt: tz("avatar_updated_at"),
  createdAt: createdAt(),
  lastLoginAt: tz("last_login_at").notNull().defaultNow(),
});

// The photo a reader uploaded: a small square JPEG, resized on the phone. Deleted with the user.
export const userAvatars = pgTable("user_avatars", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  image: bytea("image").notNull(),
});

// Opaque bearer tokens; only their sha256 is stored. Deleting a user deletes its sessions.
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: createdAt(),
    lastUsedAt: tz("last_used_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

// Saved stories of signed-in readers. Signed-out readers keep theirs only on the phone.
// Deleting the user (or, never in practice, the Event) deletes the rows.
export const savedEvents = pgTable(
  "saved_events",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    savedAt: tz("saved_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.eventId] }), index("saved_events_user_saved_at_idx").on(t.userId, t.savedAt)],
);

// The daily quiz, one row per IST day. `questions` is the payload served by /v1/quiz/today.
export type QuizQuestionRow = { reviewTitle?: string; topic?: string; explanation?: string; eventId: string; question: string; options: string[]; answerIndex: number };
export const quizzes = pgTable("quizzes", {
  id: id(),
  quizDate: date("quiz_date", { mode: "string" }).notNull().unique(),
  questions: jsonb("questions").$type<QuizQuestionRow[]>().notNull(),
  genVersion: integer("gen_version").notNull(),
  createdAt: createdAt(),
});

// Push notifications (Expo Push Service). One row per phone that allowed notifications, signed in or not;
// signing in only links user_id. Turning notifications off, or Expo answering DeviceNotRegistered, deletes it.
export const pushPlatform = pgEnum("push_platform", ["android", "ios"]);
export const pushKind = pgEnum("push_kind", ["breaking", "quiz"]);
export const pushDevices = pgTable(
  "push_devices",
  {
    id: id(),
    token: text("token").notNull().unique(),
    platform: pushPlatform("platform").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    breaking: boolean("breaking").notNull().default(true),
    quiz: boolean("quiz").notNull().default(true),
    appVersion: text("app_version"),
    createdAt: createdAt(),
    lastSeenAt: tz("last_seen_at").notNull().defaultNow(),
  },
  (t) => [index("push_devices_user_id_idx").on(t.userId)],
);

// One row per push sent (append-only). The unique indexes make sure a card or a day's quiz is pushed once.
export const pushSends = pgTable(
  "push_sends",
  {
    id: id(),
    kind: pushKind("kind").notNull(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    storyId: uuid("story_id").references(() => stories.id, { onDelete: "set null" }),
    quizDate: date("quiz_date", { mode: "string" }),
    // Sent from the admin ("Send as breaking") rather than picked by the tick.
    manual: boolean("manual").notNull().default(false),
    recipients: integer("recipients").notNull().default(0),
    okCount: integer("ok_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("push_sends_event_key").on(t.kind, t.eventId).where(sql`${t.eventId} is not null`),
    uniqueIndex("push_sends_quiz_date_key").on(t.kind, t.quizDate).where(sql`${t.quizDate} is not null`),
    index("push_sends_created_idx").on(t.createdAt),
  ],
);

// Expo ticket ids waiting for their receipt (checked after PUSH_RECEIPT_DELAY_MINUTES), so tokens of
// uninstalled apps are pruned. Deleted once checked.
export const pushTickets = pgTable(
  "push_tickets",
  {
    ticketId: text("ticket_id").primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => pushDevices.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("push_tickets_created_idx").on(t.createdAt)],
);

// House ads (Taxila), shown as cards in the feed. Managed from the admin; the image lives in R2.
export const ads = pgTable("ads", {
  id: id(),
  advertiser: text("advertiser").notNull(),
  headline: text("headline").notNull(),
  body: text("body"),
  ctaLabel: text("cta_label").notNull(),
  ctaUrl: text("cta_url").notNull(),
  phone: text("phone"),
  imageUrl: text("image_url"),
  imageWidth: integer("image_width"),
  imageHeight: integer("image_height"),
  altText: text("alt_text").notNull().default(""),
  active: boolean("active").notNull().default(false),
  startsAt: tz("starts_at"),
  endsAt: tz("ends_at"),
  weight: integer("weight").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

// Views and taps per ad per IST day, as plain counters: nothing about who saw it.
export const adStats = pgTable(
  "ad_stats",
  {
    adId: uuid("ad_id")
      .notNull()
      .references(() => ads.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    views: integer("views").notNull().default(0),
    taps: integer("taps").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.adId, t.day] })],
);

// The newest app version in each store, written at /admin/updates and sent in /v1/config. One row per store; each
// release overwrites it (admin_actions keeps the history). min_version: older apps must update to go on.
export const appReleases = pgTable("app_releases", {
  id: id(),
  platform: pushPlatform("platform").notNull().unique(),
  version: text("version").notNull(),
  minVersion: text("min_version"),
  url: text("url").notNull(),
  notes: jsonb("notes").$type<UpdateNote[]>().notNull(),
  active: boolean("active").notNull().default(false),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});
