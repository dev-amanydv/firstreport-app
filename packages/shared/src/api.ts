import { z } from "zod";
import { PLACE_IDS } from "./places.js";
import { appReleasesSchema } from "./version.js";
import { AD_STATS_MAX_COUNT, AD_STATS_MAX_ITEMS, AGENT_BATCH, LANGUAGES, PROFILE_NAME_MAX, SAVED_MAX } from "./config.js";

// Public API payloads, shared by apps/api and the mobile app.

export const categorySchema = z.enum(["national", "business", "technology", "sports", "entertainment", "world", "other"]);
export type Category = z.infer<typeof categorySchema>;

// ?lang= on the public routes. Text with no translation is answered in English, and `lang` on a payload says
// which one it is; it is only sent when the request asked for a language, so older apps see no change.
export const langSchema = z.enum(LANGUAGES);

// ?place= and ?scope=local on the feed.
export const placeIdSchema = z.enum(PLACE_IDS);
export const feedScopeSchema = z.enum(["local"]);

export const cardPayloadSchema = z.object({
  lang: langSchema.optional(),
  id: z.uuid(),
  headline: z.string(),
  category: categorySchema,
  // Where it happens (place ids, places.ts), so the app can say why a local card is up. Optional: saved and older cards.
  places: z.array(z.string()).optional(),
  firstSeenAt: z.iso.datetime({ offset: true }),
  imageUrl: z.string().nullable(),
  // Name of the outlet the image comes from, for the photo credit.
  imageCredit: z.string().nullable(),
  neutral: z.string(),
  // Only sent while perspectives are enabled on the server (PERSPECTIVES_ENABLED).
  contested: z.boolean().optional(),
  left: z.string().nullable().optional(),
  right: z.string().nullable().optional(),
  sources: z.array(z.object({ name: z.string(), url: z.string() })),
  // label: the Story's hashtag-style label ("ConstitutionDay"); optional so cards saved on a phone before it existed still parse.
  story: z.object({ id: z.uuid(), eventCount: z.number().int(), label: z.string().optional() }).nullable(),
  // Read aloud: the card's MP3 in R2, null until a reader first taps its speaker (then GET /v1/events/:id/audio).
  // Optional so cards saved on a phone before it existed still parse.
  audioUrl: z.string().nullable().optional(),
  // Driving mode: the MP3 of the headline alone, null until first voiced (GET /v1/events/:id/audio?part=headline).
  headlineAudioUrl: z.string().nullable().optional(),
});
export type CardPayload = z.infer<typeof cardPayloadSchema>;

export const feedSchema = z.object({
  items: z.array(cardPayloadSchema),
  nextCursor: z.string().nullable(),
  // Published Events in this category from the last FEED_PROGRESS_WINDOW_HOURS, for the "all caught up" page.
  windowTotal: z.number().int(),
});
export type Feed = z.infer<typeof feedSchema>;

export const timelineSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), headline: z.string(), firstSeenAt: z.iso.datetime({ offset: true }) })),
});
export type Timeline = z.infer<typeof timelineSchema>;

export const summarySchema = z.object({
  storyId: z.uuid(),
  asOfEventId: z.uuid(),
  summary: z.string(),
  lang: langSchema.optional(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Summary = z.infer<typeof summarySchema>;

// The onboarding tour: one card of a developing Story, with its timeline and its story-so-far as of that card,
// so the app can show every step without another request.
export const tourSchema = z.object({ card: cardPayloadSchema, timeline: timelineSchema, summary: summarySchema });
export type Tour = z.infer<typeof tourSchema>;

export const categoriesSchema = z.object({ items: z.array(z.object({ id: categorySchema, label: z.string() })) });
export type Categories = z.infer<typeof categoriesSchema>;

// showAiLabel and perspectives are only sent while perspectives are enabled on the server.
export const appConfigSchema = z.object({
  showAiLabel: z.boolean().optional(),
  perspectives: z.boolean().optional(),
  minAppVersion: z.string(),
  // Read aloud is offered (the server has its keys and TTS_ENABLED is not "false").
  tts: z.boolean().optional(),
  // House ads are on: the app fetches /v1/ads.
  ads: z.boolean().optional(),
  // The feed understands ?place=: the app offers local news.
  local: z.boolean().optional(),
  // Languages the reader can choose; absent = English only.
  languages: z.array(langSchema).optional().catch(undefined),
  // The newest version per store. A malformed one is ignored: an update notice must never cost the reader the rest.
  updates: appReleasesSchema.optional().catch(undefined),
});
export type AppConfig = z.infer<typeof appConfigSchema>;

// Optional Google sign-in. These routes are never cached.
export const googleSignInRequestSchema = z.object({ idToken: z.string().min(1).max(4096) });

// name and pictureUrl are what the app shows: the reader's own edits, else Google's. An uploaded photo's
// pictureUrl is a path on the API ("/v1/avatars/..."); Google's is a full URL. googleName and googlePictureUrl
// let Edit profile offer "Use your Google name/photo"; optional, so sessions saved before them still parse.
export const pictureSourceSchema = z.enum(["google", "custom", "none"]);
export type PictureSource = z.infer<typeof pictureSourceSchema>;

export const userSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string().nullable(),
  pictureUrl: z.string().nullable(),
  pictureSource: pictureSourceSchema.optional(),
  googleName: z.string().nullable().optional(),
  googlePictureUrl: z.string().nullable().optional(),
});
export type User = z.infer<typeof userSchema>;

// A display name as stored: no control or text-direction override characters (zero-width joiners stay, since
// Indic scripts need them), single spaces, trimmed, 1 to PROFILE_NAME_MAX characters.
export function normaliseProfileName(raw: string) {
  return raw
    .replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export const profileNameSchema = z
  .string()
  .max(PROFILE_NAME_MAX * 4)
  .transform(normaliseProfileName)
  .pipe(z.string().min(1).max(PROFILE_NAME_MAX));

// PATCH /v1/me. name null goes back to the Google name; picture picks Google's photo or none (an uploaded
// one is set with PUT /v1/me/avatar).
export const updateProfileSchema = z
  .object({ name: profileNameSchema.nullable().optional(), picture: z.enum(["google", "none"]).optional() })
  .strict();
export type UpdateProfile = z.input<typeof updateProfileSchema>;

// PUT /v1/me/avatar: a square JPEG, base64-encoded (the size limit is checked on the decoded bytes).
export const avatarUploadSchema = z.object({ jpegBase64: z.string().min(1).max(400_000) });

export const signInResponseSchema = z.object({ token: z.string(), user: userSchema });
export type SignInResponse = z.infer<typeof signInResponseSchema>;

// Explore tab. One cacheable payload with three sections.
const exploreEventSchema = z.object({
  id: z.uuid(),
  headline: z.string(),
  imageUrl: z.string().nullable(),
  firstSeenAt: z.iso.datetime({ offset: true }),
  category: categorySchema,
});

export const exploreSchema = z.object({
  developing: z.array(
    z.object({
      storyId: z.uuid(),
      label: z.string(),
      eventCount: z.number().int(),
      lastEventAt: z.iso.datetime({ offset: true }),
      // The Story's newest published Event: its headline for the card, its id for the summary's asOf.
      latestEvent: z.object({ id: z.uuid(), headline: z.string(), imageUrl: z.string().nullable() }),
    }),
  ),
  mostCovered: z.array(exploreEventSchema.extend({ sourceCount: z.number().int() })),
  topics: z.array(z.object({ name: z.string(), label: z.string().optional(), count: z.number().int() })),
});
export type Explore = z.infer<typeof exploreSchema>;

export const searchResultSchema = z.object({ items: z.array(exploreEventSchema) });
export type SearchResult = z.infer<typeof searchResultSchema>;

// Saved stories. The phone keeps the same rows, so the Saved list shows offline and before sign-in.
export const savedItemSchema = exploreEventSchema.extend({ savedAt: z.iso.datetime({ offset: true }) });
export type SavedItem = z.infer<typeof savedItemSchema>;

export const savedListSchema = z.object({ items: z.array(savedItemSchema) });
export type SavedList = z.infer<typeof savedListSchema>;

// POST /v1/saved adds these (one tap, or everything saved on the phone at sign-in) and answers with the full list.
export const saveRequestSchema = z.object({
  items: z
    .array(z.object({ eventId: z.uuid(), savedAt: z.iso.datetime({ offset: true }) }))
    .min(1)
    .max(SAVED_MAX),
});

// Daily quiz. The same for every reader, answers included: scores stay on the phone, so there is nothing to cheat.
export const quizQuestionSchema = z.object({
  topic: z.string().optional(),
  reviewTitle: z.string().optional(),
  explanation: z.string().optional(),
  // The card the question comes from, so the app can open it after the answer.
  eventId: z.uuid(),
  question: z.string(),
  options: z.array(z.string()),
  answerIndex: z.number().int().min(0),
});
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;

export const quizSchema = z.object({
  // The IST day it was written for, "YYYY-MM-DD".
  date: z.iso.date(),
  questions: z.array(quizQuestionSchema),
});
export type Quiz = z.infer<typeof quizSchema>;

// Push notifications: the phone's Expo push token and what it wants to receive. Sent at every launch and on
// every change; the server upserts on the token. The streak reminder is local and never reaches the server.
export const EXPO_PUSH_TOKEN_PATTERN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,200}\]$/;
export const pushTokenSchema = z.string().max(256).regex(EXPO_PUSH_TOKEN_PATTERN);
export const pushDeviceSchema = z.object({
  token: pushTokenSchema,
  platform: z.enum(["android", "ios"]),
  appVersion: z.string().max(32).optional(),
  breaking: z.boolean(),
  quiz: z.boolean(),
});
export type PushDevice = z.infer<typeof pushDeviceSchema>;
export const pushDeviceDeleteSchema = z.object({ token: pushTokenSchema });
// What a notification carries in `data`; the app opens `url` when it is tapped. `image` is the card's photo, for the
// in-app banner (the system notification gets it through richContent).
export const pushDataSchema = z.object({ kind: z.enum(["breaking", "quiz", "streak"]), url: z.string(), image: z.string().optional() });
export type PushData = z.infer<typeof pushDataSchema>;

// A test push from the hidden admin endpoint. kind picks the sample (breaking: a real card, eventId or the newest
// with a photo; quiz; streak; custom: title and body required). title/body/url override the sample. Goes to one
// token, or to every registered phone with all: true. Ignores PUSH_ENABLED, caps and quiet hours; writes no
// push_sends row.
export const pushTestSchema = z
  .object({
    kind: z.enum(["breaking", "quiz", "streak", "custom"]).default("breaking"),
    token: pushTokenSchema.optional(),
    all: z.boolean().optional(),
    eventId: z.uuid().optional(),
    title: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().min(1).max(300).optional(),
    url: z.union([z.literal("/"), z.literal("/quiz"), z.string().regex(/^\/event\/[0-9a-f-]{36}$/i)]).optional(),
  })
  .strict()
  .refine((t) => Boolean(t.token) !== Boolean(t.all), { message: "give either token or all: true" })
  .refine((t) => t.kind !== "custom" || (t.title && t.body), { message: "custom needs title and body" });
export type PushTest = z.infer<typeof pushTestSchema>;
export type PushTestResult = {
  kind: PushTest["kind"];
  title: string;
  recipients: number;
  ok: number;
  errors: { token: string; error: string }[];
  note?: string;
};

// House ads (Taxila). The creative's size lets the app keep its aspect ratio before it loads.
export const adPayloadSchema = z.object({
  id: z.uuid(),
  advertiser: z.string(),
  headline: z.string(),
  body: z.string().nullable(),
  ctaLabel: z.string(),
  ctaUrl: z.string(),
  phone: z.string().nullable(),
  imageUrl: z.string(),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive(),
  altText: z.string(),
  weight: z.number().int().positive(),
});
export type AdPayload = z.infer<typeof adPayloadSchema>;
export const adsSchema = z.object({ ads: z.array(adPayloadSchema) });
export type Ads = z.infer<typeof adsSchema>;

// The phone's batched counts. Plain totals: no device or user id.
export const adStatsRequestSchema = z.object({
  items: z
    .array(
      z.object({
        adId: z.uuid(),
        views: z.number().int().min(0).max(AD_STATS_MAX_COUNT),
        taps: z.number().int().min(0).max(AD_STATS_MAX_COUNT),
      }),
    )
    .min(1)
    .max(AD_STATS_MAX_ITEMS),
});
export type AdStatsRequest = z.infer<typeof adStatsRequestSchema>;

// The hourly Claude translation task's requests (POST /agent/*), checked by the API and again by the worker.
const agentNames = z.array(z.object({ english: z.string().max(200), translated: z.string().max(200) })).max(50).default([]);
export const agentNextSchema = z.object({ skip: z.array(z.uuid()).max(200).default([]) }).strict();
export const agentSubmitSchema = z
  .object({
    items: z
      .array(
        z.object({
          id: z.uuid(),
          hash: z.string().max(100),
          headline: z.string().max(500),
          text: z.string().max(3000),
          story_label: z.string().max(200).optional(),
          names: agentNames,
          summary: z.object({ text: z.string().max(6000), names: agentNames }).optional(),
        }),
      )
      .min(1)
      .max(AGENT_BATCH),
  })
  .strict();
export type AgentSubmit = z.infer<typeof agentSubmitSchema>;
export const agentJobSchema = z.discriminatedUnion("action", [
  agentNextSchema.extend({ action: z.literal("next") }),
  agentSubmitSchema.extend({ action: z.literal("submit") }),
]);
export type AgentStory = {
  id: string;
  hash: string;
  instructions: string;
  // The story so far as of this card, when it has no translation yet.
  summary: { instructions: string } | null;
};
export type AgentBatch = { stories: AgentStory[]; remaining: number; maxPerRun: number };
export type AgentResult = { id: string; status: "saved" | "outdated" | "rejected"; problems: string[] };
