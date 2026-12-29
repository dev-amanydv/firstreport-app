# FirstReport — Project Brief for Claude Code

You are the engineering partner on **FirstReport**, a mobile-first Indian news aggregator in the style of Inshorts. It is built by **one developer, solo**, in **Node.js/TypeScript**, on a **hard budget of about \$20–40/month**. Read this whole file before writing any code. The decisions in it are settled. If you think one is wrong, say so and wait for an answer; do not quietly change it.

---

## 0\. Current status (keep this section up to date)

- **Done:** M1 (ingest), M2 (embeddings + Events, thresholds tuned from labelled data), M3 (cards, prompt v2), M4 (Stories, summaries, material-change rewrites, budget brake, nightly job). M5 is built (`apps/api`: public `/v1` API, admin, cost page), and the worker and API run under Docker Compose (`--profile app`).
- **In progress:** M6. The home screen and the History and Story-so-far sheets are built in `apps/mobile` (Expo SDK 58), following the design in `packages/designs`. **M6b (optional Google sign-in) is built**: the sign-in sheet after cards 3, 5, 7 then every 7th, the settings-style Account page (Log in / Sign up or the profile, Appearance System/Light/Dark, Sign out, Delete account), and `/v1/auth/*`; the Google OAuth client IDs (web, iOS; Android by package + SHA-1) are set (2026-12-14); each new signing key (EAS, Play app signing) needs its own Android client. **Privacy policy and terms** are served at `/privacy` and `/terms` (2026-11-26). **Explore is built** (2026-11-26): search, trending topics, developing stories (opening a Story screen) and most covered today, from `/v1/explore` and `/v1/search`, with no extra Gemini calls. **Saved stories are built** (2026-11-26): a bookmark at the end of each card's byline, kept on the phone for everyone and synced to the account once signed in (`saved_events`, `/v1/saved`), listed under Account → Saved stories. **The quick tour is rebuilt** (2026-11-30): a three-step spotlight over a real developing card (Timeline, Story so far, bookmark), opened once for new readers only when its data is already on the phone, with Skip, and Replay the tour under Account → About. **The daily quiz, the "all caught up" page and the reading streak are built** (2026-12-02, moved forward from v1.1 by the developer): a 5-question quiz written at 07:00 IST from the most-covered cards (one Gemini call), served at `/v1/quiz/today` and played in `app/quiz.tsx`; a finish page after the past 24 h's last card; a streak kept on the phone. Follow-story pushes, milestones and leaderboards are not built. **The home screen is redesigned** (2026-12-12, design and audit in `packages/designs/home-redesign`): warm paper/ink colours with one vermilion accent, edge-to-edge cards, a kicker line, the outlets in the byline, one Timeline / Story so far sheet and the system font instead of Public Sans. On 2026-12-14 the developer brought back the older icon-only action pill (with the update-count badge), the icon-only tab bar and the rounded card framed on a grey page (`feedCanvas`). **Tab swipe and Edit profile** (2026-12-14; the swipe rebuilt 2026-12-15 as a native pager that follows the finger): a sideways drag moves between Explore, Today and You; signed-in readers can change their name and photo (Account → Edit profile, `app/profile.tsx`; `PATCH /v1/me`, `PUT /v1/me/avatar`, `user_avatars`). **Read aloud is built** (2026-12-18): a speaker beside each card's bookmark reads the headline and card text in a Google Cloud TTS Chirp 3 HD `en-IN` voice, voiced by the API on the first tap anyone makes, stored in Cloudflare R2 and streamed from there afterwards (`GET /v1/events/:id/audio`, `tts_calls`, `pnpm tts:sample` to pick the voice by ear); it needs `GOOGLE_TTS_CREDENTIALS` (a service account's JSON key, base64; Chirp refuses API keys, the Gemini key included) and the `R2_*` values, the voice is Kore at 0.95 speed (picked by ear 2026-12-18), and the MP3s are served from the bucket's `r2.dev` address for now (rate-limited; switch to signed links before the beta). **Notifications are built** (2026-12-19, design in `packages/designs/notifications`): breaking-news pushes chosen by the worker (no Gemini), the daily-quiz push and a streak reminder the phone schedules itself, through the Expo Push Service (FCM V1 for Android with `google-services.json`, APNs via EAS); a soft ask, Account → Notifications, and an in-app banner. Sending needs `PUSH_ENABLED=true` and `EXPO_ACCESS_TOKEN` on the server. Breaking news was made more frequent on 2026-12-23 (up to 10 a day from 2 outlets, was 3 a day from 4). **House ads are built** (2026-12-21): Taxila's own ads as cards in the Today feed (`AdCard`), after card 6 then every 10, at most 3 a visit and 6 a day, none on a reader's first day; managed at `/admin/ads` (image in R2, text, dates, weight, views/taps); off unless `ADS_ENABLED=true`. **Branding is built** (2026-12-22, design in `packages/designs/branding`): the FirstReport name pinned in the category strip, the launch animation, the logo's symbol behind cards with no photo and on the "all caught up" page, the tagline "News in 60 words", and the accent moved to the logo's red; the reading-progress line was removed. **New logo** (2026-12-28, the developer's artwork, `apps/mobile/assets/first-icon-red.png`): a slanted "First" with speed lines, white on red for the app icon; inside the app the full name, "First" in red and "Report" in ink, and the F alone (`MarkIcon`) in small places. It replaced the two-page symbol. **Hindi is built** (2026-12-22): readers choose English or Hindi on a first-launch screen or under Account → Language. The worker translates each approved card once for everyone (`TRANSLATE_LANGUAGES=hi`; off when unset), code and a second Gemini call check it, and anything missing, failed or outdated is served in English. It went live without a native reader reviewing the cards or the app's words. **Driving mode is built** (2026-12-22, moved forward from v1.1 by the developer; design in `packages/designs/driving-mode`): a car button at the right end of the category strip opens `app/drive.tsx`, which reads the past day's headlines (or full stories) hands-free, also behind other apps and with the screen locked. It needs a new native build (background audio), migration 0014 on the server, and Google Play's foreground-service declaration; still to be tested in a car. **Hindi audio is built** (2026-12-26): driving mode has one small language button (it names the language it switches to) and Hindi cards have a speaker, in the Hindi Kore voice at 0.8 speed and +10 dB, with every number said in Hindi words; it needs migration 0017 and a new app version. **Local news is built** (2026-12-23): each card is tagged with its city/state and whether it matters only there; readers pick a place or tap "Use my location", which gives them its own tab after Top stories and moves its cards up in Top stories. City and state feeds were added to the seed. It needs a new native build (`expo-location`), migration 0015 and `pnpm db:seed` on the server, and a look at Google Play's Data safety answers (approximate location). In testing mode the article caps keep local news thin. **App update notices are built** (2026-12-28, design in `packages/designs/app-updates`): a version announced at `/admin/updates` shows as a dot on You, a panel in Account and a "What's new" sheet, or a full screen for versions below a minimum you set. It needs migration 0019 on the server and works only from the first app version that includes it. Play's in-app download flow is not built: it cannot be tested before the Play listing exists. **Store name and iPhone sign-in** (2026-12-29): both stores list the app as "FirstReport News" (`STORE_NAME`, also on `/privacy`, `/terms` and `/contact`); under the icon it stays "FirstReport". Sign-in is hidden on iPhone (`signInOffered` in `apps/mobile/src/auth/offered.ts`), because App Review guideline 4.8 wants Sign in with Apple, or a login like it, beside Google. Still to do on Account: the About perspectives entry, only when `/v1/config.perspectives` is true. The M5 gate (7 days unattended under $1.50/day) still has to be run.
- **Still open from M4:** the nightly `pg_dump` → R2 upload and the alert webhook are deferred to M7. Alerts are only logged (`ALERT:` lines) for now.
- **Faster, harder news (2026-11-26):** the tick runs every 5 minutes; a card is written once its Event has settled 10 minutes, or at once when 2 outlets cover it; a batched Gemini headline triage (step 1b) skips soft news (launches, reviews, lifestyle, gossip) before embedding; the article cap is testing-mode only and paced hourly; the cost page shows freshness (report → card minutes) and each outlet's feed lag. Gadgets 360 is retired. Dev data so far says nothing about real lag, because the dev worker ran about once a day; read the cost page after the M5 gate run.
- **News mix (2026-12-23):** more of what Indian readers follow (surveys, pageviews and searches agree most on cricket), less routine business. Sport, film and education feeds are in the default seed; the triage keeps match results, the day's gold and fuel prices, exams, weather alerts and major film news (at most about `FILM_DAILY_MAX` a day), and drops single-stock moves, stock tips, sport chatter and routine political remarks. The live feed before the change was 52% national, 22% business, 16% world, 5% technology, 4% sports and under 1% entertainment. Rough aims, not limits: sports 12%, business 15%, entertainment up to 6%. Live since 2026-12-23. Seen from the server: Indian Express answers 403 to every feed (last article 2026-11-19), and NDTV answers 403 to article pages, so NDTV cards have only the feed's short summary; film and exam news therefore comes from Hindustan Times and The Hindu.
- **Still yours:** the 13 `TODO` feed URLs in the seed, and hard-news section feeds (city, crime, politics) for the active outlets.
- **Perspectives are paused** (2026-11-25). Left/right perspectives and the "contested" call are behind `PERSPECTIVES_ENABLED` (off unless `"true"`). While it is off, Gemini is asked for facts only (card prompt v3), the API sends no `contested`/`left`/`right` and no perspective keys in `/v1/config`, the admin has no perspective controls, and the app shows plain text with no tabs or labels. Everything about perspectives in this brief applies only while the switch is on.
- **Testing and production mode** (2026-12-18, replaces `GEMINI_FREE_TIER`): `APP_MODE` is `testing` unless set to `"production"`. Before launch every server runs in testing mode, which caps Gemini at about ₹20–30 a day (the dev server cost ₹60–70 a day on a billed key): a hard daily spend stop, request caps, a small article cap, few cards per tick and no rewrites (`MODE_LIMITS` in config). Production removes the caps; only the budget brake remains. Switch it by editing `.env` and restarting the worker and API. See §6, "Testing mode".
- Where the code differs from the original brief, the brief below has been updated to match the code. The reasons are in the commit messages.

See `README.md` for setup, commands and the repo layout.

---

## 1\. What the product does

FirstReport shows news as full-screen cards:

- **Swipe up/down:** next or previous news card. Newest first, filterable by category.  
- **Swipe left/right on a card:** switch perspective. *(Paused: only while `PERSPECTIVES_ENABLED=true`, see §0.)*  
  - Center (default) \= **Neutral** fact-based summary (green badge)  
  - Swipe right \= **Left-wing** perspective (red badge)  
  - Swipe left \= **Right-wing** perspective (purple badge)  
  - If the story is **not contested** (accident, weather, sports result, obituary, science), only the Neutral card exists: show just the news text, with no perspective tabs or badge, and disable horizontal swipe.  
- **Every text is at most 60 words.**  
- **Action bar on each card:**  
  - **History** (clock): the timeline of earlier events in the same storyline. Tapping one opens that card.  
  - **Summary** (compress): a "story so far" overview, as of the date of the card being read.  
  - **Source / Share:** open the original article, or share the card text.  
  - Hide History and Summary when the storyline has only one event.  
- Category side menu (National & Politics, Business & Economy, Technology, Sports, Entertainment, World), dark mode.

- **Daily quiz** (2026-12-02): 5 multiple-choice questions on the day's most-covered cards, the same for everyone, with a spoiler-free shareable score. Reached from the top of Explore, the "all caught up" page and Account.
- **Notifications** (2026-12-19): breaking news (automatic, at most 10 a day, never 22:00–07:00 IST), the daily quiz at 07:00 and a streak reminder at 20:30, each switchable; no inbox.
- **Driving mode** (2026-12-22): the past 24 hours' headlines read one after another with no touch needed, in the category being read; "Tell me more" reads one card in full, and a Full stories switch reads them all. English or Hindi audio (Hindi plays only translated cards); no Android Auto/CarPlay, voice commands or landscape. Listening does not count for the streak.
- **All caught up + reading streak** (2026-12-02): a page after the last card of the past 24 h, and a daily streak (`STREAK_MIN_CARDS` cards or a finished quiz; one free freeze a week), kept on the phone.

**Deferred to v1.1. Do NOT build these now:** polls, PDF export, follow-story push notifications (breaking, quiz and streak pushes are built, 2026-12-19), milestones and leaderboards. Leave room for them in the design, but write no code for them.

---

## 2\. Settled decisions (do not change without asking)

| Area | Decision |
| :---- | :---- |
| Ingestion | **RSS first.** Fetch the article HTML page only when the RSS text is thin (\< \~60 words). No per-site HTML scrapers. |
| Scale | 15–25 English-language Indian sources, \~1–2k articles/day, giving \~150–300 Events/day |
| Freshness | Worker runs every **5 minutes** (changed 2026-11-26); breaking stories should appear within \~30 min of the outlet publishing, measured on the admin cost page |
| Coverage | **Hard news only** (changed 2026-11-26): politics, crime, accidents, courts, economy, world, big sports results; Technology and Entertainment keep their tabs but only for hard news (outages, breaches, deaths, arrests), plus, since 2026-12-23, major film news (big releases, awards, box-office earnings), at most about `FILM_DAILY_MAX` (30) a day; no gossip, trailers or TV shows. Soft news is dropped by URL/title rules, then by the step-1b Gemini triage |
| AI provider | **Google Gemini only** (embeddings \+ text generation). No other paid AI. Google Translate, inside its free allowance only, is the fallback for Hindi cards (2026-12-25). An hourly **Claude scheduled task** writes the remaining Hindi on the developer's Claude plan (2026-12-26, their choice); it is not called from our code. |
| Read aloud | **Google Cloud Text-to-Speech, Chirp 3 HD `en-IN`** (2026-12-18), and `hi-IN` for Hindi cards (2026-12-26), the one exception to "Gemini only" (it writes no text). Voiced on the first tap, by the API; MP3s stored in **Cloudflare R2** and never made twice for the same text and voice. Hard stop at `MODE_LIMITS.ttsChars` (900k production, 50k testing, together under the free 1M characters a month) over a rolling 31 days, all languages together (2026-12-25); whole cards stop `TTS_HEADLINE_RESERVE_SHARE` (a quarter) earlier, and the rest is kept for driving mode's headline clips (2026-12-22). |
| Perspectives | **Fully AI-generated** by Gemini from the Event's merged facts. Fact-locked: no facts, numbers or quotes beyond the sources. **Paused** behind `PERSPECTIVES_ENABLED` (default off). |
| AI label | **Not shown at launch**, behind config flag `SHOW_AI_LABEL` (default `false`) |
| Uncontested news | Neutral only, swipe disabled, no tabs or badge |
| Storylines | Automatic: embeddings \+ a Gemini yes/no for borderline cases. No human curation. |
| Card updates | Rewrite a published card only on a **material change** (new facts), **max 3 rewrites** per Event |
| Summary | Updated **incrementally** whenever a Story gets a new Event; **one stored version per Event** |
| Feed order | Newest first \+ category filter, small boost for multi-source Events |
| Images | Hotlink the source's `og:image` / RSS media URL with outlet credit; category placeholder as fallback. Never re-host images. The app asks each outlet's own servers for a smaller copy where one exists (2026-12-23); Hindustan Times' and Mint's come without their corner logo, the developer's choice. |
| Notifications | **Expo Push Service** (2026-12-19): FCM V1 for Android (`google-services.json`, the service-account key uploaded to EAS) and APNs via EAS; no Firebase SDK or Analytics in the app. Sent only by the worker, through `apps/worker/src/push/send.ts`, and only while `PUSH_ENABLED=true`. The streak reminder is a local notification, so reading habits never reach the server. |
| Users | **Optional Google sign-in** (changed 2026-11-25, M6b). Reading never requires an account. Signed-out readers get a dismissible sign-in popup after their 3rd, 5th and 7th card, then every 7th (`AUTH_PROMPT_AT`, `AUTH_PROMPT_EVERY`); it never opens mid-swipe, over another sheet, or on the first card of a visit (app opened, or back after a long absence): then it waits one card (2026-12-12). Google is the only provider for now, offered on Android only (2026-12-29): iPhone gets sign-in together with Sign in with Apple. |
| Local news | **State + major city** (2026-12-23), from the fixed list in `packages/shared/src/places.ts`; no districts, one place per reader. The place stays on the phone and goes only as `?place=` on feed requests; coordinates never reach the server. `local_only` cards show only to readers of that state, and are never pushed automatically or used in the quiz. No location-based pushes. |
| Language | **English and Hindi** (changed 2026-12-22). The English card is the only source of facts; the worker translates it once for everyone, capped at `TRANSLATION_DAILY_USD` ($0.10 a day, about $3 a month) let out evenly over the day; of the last 6 hours' cards, news for everyone goes before `local_only` news (2026-12-26), then the most covered first. When Gemini's share is used, Google Translate takes over up to `GOOGLE_TRANSLATE_DAILY_CHARS` (15,500 a day, a hard stop that keeps every month under the free 500,000); it must never cost money. The hourly Claude task then takes everything still untranslated from the last 24 hours, at no API cost (2026-12-26). Hindi cards aim for 60 words, at most `TRANSLATION_MAX_WORDS` (70). English only for now: quiz, notifications, search queries, house ads, legal pages. |
| RAG | **None.** No LangChain, no vector DB service, no retrieval framework. Embeddings live in Postgres (pgvector) and are used only for grouping. Story history is a plain SQL query. |
| Infra | One small VPS (2 vCPU / 4 GB) running Docker Compose: Postgres \+ worker \+ API (`docker compose --profile app up -d`). Cloudflare in front of the API. **No Redis, no Kubernetes, no queues besides pg-boss.** |
| Timeline | Play Store (Android) closed beta in \~8–10 weeks |
| Admin | One minimal password-protected web admin served by the API |
| House ads | **Taxila's own ads only** (2026-12-21), no ad networks or advertising IDs. A card in the Today feed after card `AD_FIRST_AFTER` (6), then every `AD_EVERY` (10); at most `AD_MAX_PER_VISIT` (3) a visit and `AD_MAX_PER_DAY` (6) a day; none on a reader's first day, next to the "all caught up" page, or under a prompt. Off unless `ADS_ENABLED=true`. Counts are daily totals per ad, never per device or user. |

---

## 3\. Tech stack

- **Monorepo:** pnpm workspaces, TypeScript strict mode everywhere.  
    
  apps/worker     \# the ingestion \+ AI pipeline (pg-boss jobs)  
    
  apps/api        \# Fastify REST API \+ server-rendered admin pages  
    
  apps/mobile     \# Expo (React Native) app  
    
  packages/db     \# drizzle schema, migrations, typed queries  
    
  packages/shared \# zod schemas, types, config constants shared by all apps  
    
- **Database:** PostgreSQL 16 \+ `pgvector`. ORM: **drizzle**. Migrations are checked in.  
- **Jobs:** `pg-boss` (Postgres-backed queue and cron). The 5-minute tick must never overlap itself: use a singleton job or a Postgres advisory lock.  
- **RSS:** `rss-parser`, with conditional GET (send `If-None-Match` / `If-Modified-Since`, honour 304).  
- **Article text:** `@mozilla/readability` \+ `jsdom`, only when the RSS text is thin.  
- **Gemini:** the official `@google/genai` SDK. Use structured JSON output (`responseJsonSchema`, temperature 0, thinking budget 0). Keep all model IDs in config; **check the current model names in Google's docs** before hard-coding. Current values: embeddings `gemini-embedding-2` (outputDimensionality 768; it takes no `taskType`, so the task goes in a text prefix, `EMBED_TASK_PREFIX` = `"task: sentence similarity | query: "`); text and cards `gemini-3.1-flash-lite` (`TEXT_MODEL`, `CARD_MODEL`). Prices for `cost_usd` are in `MODEL_PRICES`.  
- **Runtime:** Node ≥ 24, pnpm 12, scripts run with `tsx`. Each app loads the root `.env` with `--env-file-if-exists`.  
- **API:** Fastify \+ zod validation. Responses are cacheable (`Cache-Control: public, s-maxage=60`) so Cloudflare can absorb traffic.  
- **Mobile:** Expo, expo-router, TanStack Query, `react-native-pager-view` (vertical feed), `react-native-gesture-handler` \+ `react-native-reanimated` (horizontal perspective swipe), `expo-image` (cached hotlinked images with fallback).  
- **Testing:** Vitest. Saved RSS/HTML fixtures, so the pipeline can be replayed offline without network or Gemini cost (mock the Gemini client).  
- **Errors:** Sentry free tier (API \+ app), added in the hardening milestone.

---

## 4\. Core concepts (read carefully — this is where people get confused)

- **Article:** one URL from one outlet. Raw input. \~1,500/day.  
- **Event:** one real-world happening. A group of Articles from many outlets about the same thing. **One Event \= one card in the app.** \~250/day.  
- **Story:** a chain of Events over days or weeks (collapse → arrest → compensation). Powers History and Summary. A one-off news item is simply a Story with one Event.  
- **Embedding:** 768 numbers per Article, computed **once** by Gemini from `title + lede` and stored. Normalise to unit length before storing, because reduced-dimension Gemini embeddings are not pre-normalised.  
- **Cosine similarity:** plain math between two stored embeddings, done in Postgres with pgvector (`<=>` is cosine distance; similarity \= `1 - distance`). It never calls Gemini.  
- **Event centroid:** the normalised mean of its member Articles' embeddings, recomputed whenever an Article joins.

**What is compared with what (never "with all the data"):**

| Comparison | New item | Compared against | Window |
| :---- | :---- | :---- | :---- |
| Near-duplicate (same site re-post) | Article | Articles from the **same source** | 72 h |
| Event assignment | Article | **Event centroids** (status ≠ merged/hidden) | Events with `last_article_at` in the last 72 h |
| Story linking | Event | Centroids of the **last 3 Events** of each **active** Story | Stories with `last_event_at` in the last 30 days |

**Articles must be assigned to Events one at a time, in order, even within one batch**, so that article \#2 can match the Event article \#1 just created. Never run assignment in parallel.

---

## 5\. Data model (drizzle schema in `packages/db`)

All ids are `uuid` (`defaultRandom()`). Migrations live in `packages/db/migrations` (`0000_enable_pgvector.sql` … `0019_app_releases.sql`; `0004_search_doc_fn.sql` is a custom migration from `drizzle-kit generate --custom`, because drizzle cannot declare SQL functions); change the schema with `pnpm db:generate`, never by hand-editing applied migrations.

### `sources` — filled by the developer (seed script / admin); lightly updated by the worker

`name` is unique (the seed upserts on it). The seed (`packages/db/src/seed.ts`) has 12 active outlets with real feed URLs and 13 inactive candidates with `TODO` URLs. Some feeds are left out by default to keep dev spend low; `pnpm db:seed --all-feeds` adds them back. City and state feeds (`localRssUrls`) are read unless `--no-local-feeds` is given.

| Field | Type | Notes |
| :---- | :---- | :---- |
| id | pk |  |
| name | text | "Indian Express" |
| domain | text |  |
| rss\_urls | text\[\] | one or more section feeds |
| active | bool | default true |
| lean | text null | unused in v1, kept for future grounded perspectives |
| feed\_state | jsonb | `{ [feedUrl]: { etag, lastModified } }`, for conditional GET per feed URL |
| last\_fetched\_at | timestamptz | updated every tick |
| last\_new\_item\_at | timestamptz | updated when new items arrive; alert if \> 24 h old |

### `articles` — created in steps 1–3, completed in steps 4–6

| Field | Type | Set / changed |
| :---- | :---- | :---- |
| id | pk | step 1 |
| source\_id | fk | step 1 |
| url | text | original URL |
| canonical\_url | text | step 2 (normalised) |
| guid | text null | from feed |
| title | text | step 1; updated if the site edits it |
| lede | text | first \~2 paragraphs (step 1 or 3\) |
| body\_text | text null | step 3, only when fetched; **purged after 14 days** |
| content\_hash | text | sha256 of normalised title \+ body/lede |
| image\_url | text null | og:image or RSS media |
| published\_at, fetched\_at, updated\_at | timestamptz |  |
| embedding | vector(768) null | step 4 |
| event\_id | fk null | step 6; changed by nightly merge |
| status | enum | `new` → `assigned`; or `skipped` (dropped by the step-1b triage) |
| triaged\_at | timestamptz null | step 1b; only triaged, non-skipped articles are embedded |

Unique constraints: `(source_id, canonical_url)`, `(source_id, guid)` where guid not null, `(source_id, content_hash)`. Exact repeats are rejected by these constraints (use `ON CONFLICT DO NOTHING`), **never stored twice**. **Same-site re-post / edited article:** do NOT insert a new row. Update the existing row in place (title, lede, hash, embedding, updated\_at), and mark its Event `needs_recheck = true`.

### `events` — created in step 6, card filled in steps 8–9, updated on every join

| Field | Type | Set / changed |
| :---- | :---- | :---- |
| id | pk | step 6 |
| status | enum `collecting | published | hidden | failed | merged` | `collecting` at creation → `published` after a valid card |
| centroid | vector(768) | step 6; recomputed on every join |
| article\_count | int | every join |
| first\_seen\_at | timestamptz | step 6; **feed sort key**, never changes |
| last\_article\_at | timestamptz | every join (keeps it inside the 72 h window) |
| headline | text null | step 8 |
| neutral | text null | step 8 (≤ 60 words) |
| contested | bool null | step 8; admin can flip |
| contested\_reason | text null | step 8 |
| left\_text, right\_text | text null | step 8; must be null if not contested |
| category | enum | step 8 |
| entities | text\[\] | step 8 (people, places, orgs) |
| story\_label | text null | step 8 (hashtag-style, e.g. `KesarganjBridgeCollapse`) |
| places | text\[\] default {} | step 8: place ids (`places.ts`), each city with its state; empty for national and foreign news |
| local\_only | bool default false | step 8: matters mainly to people in those states |
| image\_url | text null | from the first member article with a real photo; an outlet's stand-in logo (`STAND_IN_IMAGE_PATTERN`, TOI's red "TOI") only until one has it |
| story\_id | fk null | step 10 |
| regen\_count | int default 0 | \+1 per step-12 rewrite, max 3 |
| needs\_recheck | bool default false | set when an article joins or is edited after publishing |
| gen\_version | int | prompt version used, so prompt fixes can be re-run |
| merged\_into\_id | fk null | set by the nightly merge on the losing twin |
| card\_generated\_at | timestamptz null |  |
| audio\_url, audio\_text\_hash, audio\_generated\_at | text / text / timestamptz, null | read aloud: the card's MP3 in R2 and the hash (spoken text \+ voice \+ rate \+ pronunciations) it was made from; served only while the hash matches the current card |
| headline\_audio\_url, headline\_audio\_hash | text / text, null | driving mode: the same pair for the clip that says only the headline |
| push\_blocked | bool default false | admin "Never push": never sent as breaking news |
| search\_doc | tsvector, generated | `events_search_doc(headline, neutral, entities)` (migration 0004), stored; GIN-indexed for Explore search |

### `stories` — created in step 10, updated when Events join

| Field | Type | Notes |
| :---- | :---- | :---- |
| id | pk |  |
| label | text | copied from the first Event's `story_label` |
| event\_count | int | the app hides History/Summary when this is 1 |
| first\_event\_at, last\_event\_at | timestamptz |  |
| status | enum `active | dormant` | dormant after 30 days with no new Event (nightly) |

### `story_summaries` — append-only, created in step 11

`id, story_id, as_of_event_id (unique), summary (~120 words), created_at`. One row each time an Event joins a Story that already had ≥ 1 Event. Never updated.

### `llm_calls` — append-only, one row per Gemini call

`id, purpose (embed | same_event | card | validate_retry | story_link | summary | material_change | triage | quiz), model, input_tokens, output_tokens, cost_usd, latency_ms, ok, error, created_at`. Compute `cost_usd` from a price table in config.

### `users` and `sessions` — optional sign-in (M6b)

`users`: `id, google_sub (unique), email, name, picture_url, display_name, picture_choice (google | custom | none), avatar_updated_at, created_at, last_login_at`. Upserted on `google_sub` at each sign-in, which refreshes only Google's email, `name` and `picture_url`; `display_name` and `picture_choice` are the reader's own edits (Edit profile) and win over Google's, so a later sign-in never undoes them.
`user_avatars`: `user_id (pk, fk, on delete cascade), image (bytea)`: an uploaded photo, a square JPEG of `AVATAR_PX` (320) made on the phone, at most `AVATAR_MAX_BYTES`. Switching to Google's photo or none deletes it.
`sessions`: `id, user_id (fk, on delete cascade), token_hash (unique), created_at, last_used_at`. The token is 32 random bytes handed to the app once; only its sha256 is stored. Deleting a user deletes its sessions.

### `saved_events` — saved stories of signed-in readers

`user_id (fk, on delete cascade), event_id (fk), saved_at`, primary key `(user_id, event_id)`, index `(user_id, saved_at)`. Signed-out readers' saves stay on the phone. A saved Event that is later merged is listed as its survivor; hidden ones drop out of the list but keep their row.

### `quizzes` — the daily quiz, one row per IST day

`id, quiz_date (date, unique), questions (jsonb: [{ eventId, question, options[4], answerIndex }]), gen_version, created_at`. Written once by the quiz job; never updated. Readers' answers and scores stay on the phone.

### `tts_calls` — append-only, one row per Text-to-Speech call

`id, event_id (fk, on delete set null), provider, voice (name@rate), chars, cost_usd (list price, for the log), latency_ms, ok, error, premade, created_at`, index on `created_at`. `premade` marks headline clips made ahead by the hourly task. Kept apart from `llm_calls` so the Gemini budget brake never counts it; the row is written before the call, and the cap sums `chars` of every row in the last 31 days.

### `push_devices`, `push_sends`, `push_tickets` — notifications (2026-12-19)

`push_devices`: `id, token (unique, ExponentPushToken[…]), platform (android | ios), user_id (fk null, on delete set null), breaking, quiz (bool, default true), app_version, created_at, last_seen_at`. One row per phone that allowed notifications, signed in or not; signing in only links `user_id`, and deleting the account unlinks it. A row goes when the reader turns everything off or a receipt says `DeviceNotRegistered`.
`push_sends` (append-only): `id, kind (breaking | quiz), event_id, story_id (fk null, on delete set null), quiz_date, manual, recipients, ok_count, error_count, created_at`; partial unique indexes on `(kind, event_id)` and `(kind, quiz_date)`. The row is claimed before sending, so a card or quiz day is never pushed twice.
`push_tickets`: `ticket_id (pk), device_id (fk cascade), created_at`: Expo tickets waiting for their receipt check, deleted once checked or after 24 h.

### `event_translations`, `summary_translations`, `story_translations`, `name_translations` — Hindi (2026-12-22)

`event_translations`: `(event_id, lang) pk, status (ok | failed), headline, neutral, source_hash, errors, prompt_version, created_at, audio_url, audio_hash, headline_audio_url, headline_audio_hash` (the Hindi MP3s, served only while their hash matches the text). `source_hash` is the md5 of the English headline and text (`cardTextHash`, computed in Postgres), so a rewrite makes the translation outdated.
`summary_translations`: `(summary_id, lang) pk, status, summary, errors, prompt_version, created_at`. `story_translations`: `(story_id, lang) pk, source_label, label`, used only while `source_label` is still the Story's label.
`name_translations`: `(lang, name_key) pk, name, edited`: one spelling per person, place or organisation, filled from translations that passed and corrected at `/admin/names`.
`google_translate_calls` (append-only): `id, event_id (fk, on delete set null), chars, ok, error, created_at`, one row per request, written before it is sent; the hard stop sums `chars` of every row today, failed ones too.

### `ads`, `ad_stats` — house ads (2026-12-21)

`ads`: `id, advertiser, headline (≤ AD_HEADLINE_MAX_WORDS), body null (≤ AD_BODY_MAX_WORDS), cta_label, cta_url (https), phone null, image_url, image_width, image_height, alt_text, active (default false), starts_at, ends_at (null = no limit), weight (1–10), created_at, updated_at`. The image is uploaded from the admin to R2 at `ads/<id>/<hash>.<ext>`; its size is read from the file header (`apps/api/src/ads/image.ts`).
`ad_stats`: `ad_id (fk cascade), day (IST date), views, taps`, primary key `(ad_id, day)`; upserted counters from the phone.

### `app_releases` — the newest app version per store (2026-12-28)

`id, platform (android | ios, unique), version, min_version (null = none), url (https), notes (jsonb: [{ kind: new | fix, text, hi? }], 1 to UPDATE_NOTES_MAX), active (default false), updated_at`. One row per store, overwritten by each release; `admin_actions` keeps the history.

### `admin_actions` — append-only

`id, action (hide | unhide | regen | flip_contested | merge_events | move_event | merge_stories | rename_story | toggle_source | push_breaking | block_push | ad_create | ad_update | ad_toggle | retranslate | edit_name | release_update), target_id, note, created_at`.

**Indexes:** `events(status, first_seen_at desc)`, `events(category, first_seen_at desc)`, `events(story_id, first_seen_at)`, `events(last_article_at)`, `articles(source_id, published_at)`, `articles(event_id)`, GIN on `events(search_doc)` (computing the tsvector per search took ~60 ms on 1.4k Events). No vector index needed at this scale (≤ \~5k rows per window). Revisit only if a query takes \> 50 ms.

---

## 6\. The worker pipeline (`apps/worker`)

One **tick** every 5 minutes (cron `*/5 * * * *` via pg-boss, non-overlapping). Each step logs counts. Every Gemini call goes through one wrapper that retries with exponential backoff on 429/5xx, writes an `llm_calls` row, and enforces the daily budget.

1. **Fetch.** For each active source and feed URL, make a conditional GET. Parse items. Skip items matching filter patterns (`FILTERED_URL_PATTERNS` / `FILTERED_TITLE_PATTERNS` in config: live blogs, opinion, editorials, blogs, reviews, lifestyle, web stories, photos, video, astrology, recipes, how-tos, sponsored, trends, gadget sections; titles like "Top 10", "Horoscope", "Review:", "Price in India", "Best … under"). New items older than `INGEST_MAX_AGE_HOURS` (24) are not stored (city feeds go back weeks). Dedupe items across a source's feeds first, so one headline wins when an outlet lists the same article in several section feeds. Insert as `articles` with status `new`. In testing mode only, stop once `articlesPerDay` (80) articles were inserted today (IST day) or `articlesPerHour` (6) in the last hour; triage-skipped articles do not count. Production has no article cap.  
1b. **Triage (hard news only).** One Flash-Lite call (`prompts/triage.ts`) takes up to `TRIAGE_BATCH` (50) untriaged headlines, newest first, each with its URL path, and answers keep/drop, plus a `film` flag for major film news. Once today's entertainment cards and the film headlines kept in this run reach `FILM_DAILY_MAX` (30), more film headlines are skipped; a film star's death or arrest is not flagged, so it is never capped. Dropped articles become `skipped` and are never embedded or carded; missing answers count as keep. On a Gemini error they wait for the next tick, and after `TRIAGE_MAX_WAIT_MINUTES` (20) they are kept unread. In testing mode it waits for `triageMinBatch` (20) headlines or for one to wait `triageFlushMinutes` (15, kept under `TRIAGE_MAX_WAIT_MINUTES`); in production it runs every tick.  
2. **Dedupe by address.** Normalise the URL: lowercase host, drop `utm_*`/`fbclid`/`gclid`/`ref` params, `/amp` suffixes, `amp.`/`m.` subdomains, trailing slash, fragment. Unique constraints drop repeats.  
3. **Extract \+ hash.** If the RSS text is \< 60 words, fetch the page (polite: ≤ 1 request every 3 s per domain, real User-Agent, respect robots.txt) and run Readability. Set `lede` (first \~2 paragraphs, max \~120 words) and `content_hash`. A duplicate hash for the same source is dropped.  
4. **Embed.** Batch-embed `title + "\n" + lede` for new articles (up to 100 per request). Normalise and store.  
5. **Same-site near-duplicate.** If cosine ≥ `NEAR_DUP_SAME_SOURCE` (0.97) with an article from the **same source** in the last 72 h, treat it as an edit of that article: update the old row in place, delete the new one, flag the Event `needs_recheck`.  
6. **Assign to Events — sequentially, ordered by `published_at`.** For each article, get the top 3 candidate Events by centroid cosine (72 h window, status in `collecting`/`published`; a `collecting` Event older than `CARD_MAX_AGE_HOURS` is excluded, because it will never be published). Thresholds were tuned for `gemini-embedding-2` from 242 labelled pairs (unrelated news scores 0.60–0.75 with this model):  
   - best ≥ `EVENT_JOIN` (0.94): join it  
   - `EVENT_BORDER_LOW` (0.86) ≤ best \< 0.94: ask Gemini Flash-Lite "same real-world event? yes/no" with both titles \+ ledes. Yes → join; no → new Event. If the Gemini call fails, the article stays `new` and is retried on a later tick; after `EVENT_ASK_MAX_WAIT_HOURS` (2 h) it becomes its own Event  
   - best \< 0.86: create a new Event (`collecting`, centroid \= this embedding)  
   - On join: recompute the centroid, bump `article_count` and `last_article_at`; if the Event is already `published`, set `needs_recheck = true`.  
7. **Settle.** A `collecting` Event moves on to step 8 once its `first_seen_at` is `CARD_SETTLE_MINUTES` (10) old, so sibling articles can arrive, or at once when articles from `CARD_FAST_SOURCES` (2) outlets already cover it (breaking news). Ready Events go most outlets first, then newest first, so a backlog delays old news. At most `CARDS_PER_TICK` (40) per tick (5 in testing mode); each tick logs `freshness:` p50/p90 minutes from the first report to the card; Events whose `first_seen_at` is older than `CARD_MAX_AGE_HOURS` (24 h) are never carded or served.  
8. **Write the card.** One Gemini call per Event. Input: ledes of up to 5 member articles, one per source first, each capped at `CARD_LEDE_MAX_CHARS`. A Gemini error or a testing-mode cap stops the step and leaves the rest `collecting` for the next tick. Output JSON:  
     
   {  
     
     "headline": "≤ 12 words",  
     
     "category": "national | business | technology | sports | entertainment | world | other",  
     
     "neutral": "≤ 60 words",  
     
     "contested": true,  
     
     "contested\_reason": "one line, or null",  
     
     "left": "≤ 60 words, or null",  
     
     "right": "≤ 60 words, or null",  
     
     "entities": \["..."\],  
     
     "story\_label": "PascalCaseHashtag",  
       
     "places": \["pune"\],  
       
     "local\_only": false  
     
   }  
     
   Prompt rules (keep the prompt in `apps/worker/src/prompts/card.ts`, versioned with `gen_version`):  
     
   1. Neutral states only facts present in the supplied articles; no loaded adjectives.  
   2. Left/right argue **from** those facts. They never add new facts, numbers, quotes or events.  
   3. Define left and right by **values**, not parties. Left: welfare, civil liberties, minority rights, labour, state accountability. Right: national security, markets, fiscal discipline, tradition, cultural nationalism.  
   4. Never attribute words to a named real person ("Critics argue…", not "X said…").  
   5. `contested = true` only if there is a genuine public policy or values debate. Accidents, weather, sports results, obituaries, science and market moves are `false` unless the coverage itself is about blame, negligence or policy.  
   6. Indian English, plain words, present tense for current events.  
   7. Copy every number exactly as the reports write it. Add no dates, years or totals the reports do not state.  

   The prompt is now **v2** (`CARD_PROMPT_VERSION = 2`): v1 marked 22 of 30 cards contested, so v2 makes `contested = false` the default, lists the kinds of news that are never contested, and tells each perspective to use only the values that fit the story and to make no claims the reports do not make. Bump the version on every prompt change. With `PERSPECTIVES_ENABLED` off, the prompt is the facts-only **v3** (`CARD_PROMPT_VERSION_FACTS`): rules 2–5 are left out and the JSON schema has only headline, category, neutral, entities and story_label, so step 9 skips the left/right checks and contested/left/right are stored as null. v2 (`CARD_PROMPT_VERSION_PERSPECTIVES`) is unchanged and returns when the switch is on.  
   Since 2026-12-23 the versions are **v6** (facts) and **v7** (perspectives): both also ask for `places` (at most `CARD_MAX_PLACES`, ids from the list; each report now carries its URL path, a strong hint) and `local_only`. The first version (v4/v5) said false when unsure, and routine state news filled everyone's Top stories; now everyday state government, court, police and civic news is local (true when unsure), and only news readers in other states would follow goes to everyone. Unknown places are dropped, never a reason to fail a card.  
9. **Validate in code.** Each text ≤ 60 words, headline ≤ 12 words. If `contested = false`, left and right must be null. Every number in `neutral` must appear in at least one source lede. On failure: retry once with a corrective instruction; if it fails again, mark the Event `failed` (it will show in admin). On success: set status `published`, `card_generated_at`, `gen_version`.  
10. **Link to a Story** (newly published Events only, one at a time, so a later Event can join a Story created in the same tick). Candidates: `active` Stories with `last_event_at` in the last 30 days. Score \= max cosine between this Event's centroid and the centroids of that Story's **last 3 Events**. Shared entity \= case-insensitive overlap of `entities`. With `gemini-embedding-2` almost every Event pair scores above 0.70, so the brief's 0.80/0.70 were raised; the current values are starting points to tune with `pnpm label:pairs --events`:  
   - score ≥ `STORY_JOIN` (0.90) **and** ≥ 1 shared entity: join  
   - score ≥ `STORY_BORDER_LOW` (0.85), or ≥ 0.90 without a shared entity: Gemini yes/no "is this a new development of the same storyline?" If the call fails, the Event is retried on a later tick; after `EVENT_ASK_MAX_WAIT_HOURS` it starts its own Story  
   - otherwise: new Story (label from `story_label`, `event_count = 1`)  
   - On join: bump `event_count`, set `last_event_at`.  
11. **Update the summary** (only when the Story now has ≥ 2 Events). Input: the previous summary (or, if none, the first Event's neutral text with its date) \+ the new Event's neutral text \+ date. Output: \~120-word chronological "story so far" (`SUMMARY_MAX_WORDS` 150; an over-long answer gets one retry). Insert a `story_summaries` row with `as_of_event_id` \= the new Event. A failure holds back the rest of that Story for the run; missing summaries are filled in order on later ticks.  
12. **Material-change check.** For published Events with `needs_recheck = true`, `regen_count < 3` and `first_seen_at` within 24 h: a Flash-Lite call with the current neutral card \+ the new/edited ledes → `{ "material": bool, "new_facts": [] }`. If material: re-run steps 8–9 with the current member articles, `regen_count += 1`. Always clear `needs_recheck`.
13. **Notify** (2026-12-19; only while `PUSH_ENABLED=true`, `apps/worker/src/push/`). Breaking news: at most one per tick, a published card (category ≠ other, not `push_blocked`, not `local_only`) whose member articles come from ≥ `BREAKING_MIN_OUTLETS` (2) outlets within `BREAKING_MAX_AGE_MINUTES` (180) of its `first_seen_at`, its Story not pushed in `BREAKING_STORY_COOLDOWN_HOURS` (6); at most `BREAKING_DAILY_MAX` (10) a day (IST), `BREAKING_MIN_GAP_MINUTES` (90) apart, or `BREAKING_MAJOR_GAP_MINUTES` (20) for a card with ≥ `BREAKING_MAJOR_OUTLETS` (4) outlets, none in quiet hours (`PUSH_QUIET_START_HOUR`–`PUSH_QUIET_END_HOUR`, 22–07 IST; held pushes are dropped). The message is the headline, "Breaking · {Category}" and the card's first sentence (≤ `PUSH_BODY_MAX_CHARS`), the photo as rich content, channel `breaking`, high priority, TTL 3 h, `data.url` = `/event/{id}`. Then receipts: tickets older than `PUSH_RECEIPT_DELAY_MINUTES` (15) are checked and `DeviceNotRegistered` phones deleted. No Gemini calls.

14. **Translate** (2026-12-22; only with `TRANSLATE_LANGUAGES` set; `pipeline/translate.ts`, `prompts/translate.ts`). Published cards from the last `TRANSLATION_WINDOW_HOURS` (6) with no current translation, `local_only` ones last, then most outlets first, then their summaries. Code checks (`validateTranslation.ts`: same numbers, Devanagari share, word limits, names) and a second Gemini call (`translate_check`, changed meaning); one corrective retry, then `failed` until the English or the prompt version changes. The day's money is let out evenly (`dayFraction`), because it used to be gone by 00:12 on yesterday's news. With `GOOGLE_TRANSLATE_API_KEY` set, once Gemini has used its share (all but `TRANSLATION_CHECK_RESERVE_USD`) Google Translate (`googleTranslate.ts`) takes further cards, never summaries, under the same code checks and Gemini meaning check; its characters are written to `google_translate_calls` before each request and never taken back. Stops at `TRANSLATION_DAILY_USD`, is skipped above `DAILY_BUDGET_SOFT`, and testing mode does at most `translationsPerDay` (20). `pnpm translate:report --n 30` writes a side-by-side review report.

    **The hourly Claude task** (2026-12-26, `apps/worker/src/agentTranslate.ts`): a cloud scheduled task (claude.ai/code/routines) that calls `/agent/*` (§7). The worker hands out cards of the last `AGENT_WINDOW_HOURS` (24) in the same order, failed Gemini ones too, `AGENT_BATCH` (10) at a time with `translatePrompt`, each with its story so far. Answers must pass `parseTranslation` and `validateTranslation`, and are refused if the card changed or was translated meanwhile; a rejected text is never stored. No Gemini meaning check: the task re-reads its own work, a weaker check.

The tick holds a Postgres advisory lock (`TICK_LOCK_ID`) as well as running as a pg-boss singleton job. A step that throws is logged and the tick moves on to the next step.

**Nightly job (02:30 IST,** `apps/worker/src/nightly.ts`**):** it waits for a running tick by taking the same advisory lock, so merges never race Event assignment.

- Merge twin Events: published/collecting Events from the last 48 h whose centroid cosine similarity is ≥ `EVENT_JOIN`. Keep the older one, **unless only one of the two is published: then the published one survives**. Move articles, recompute the centroid, set the loser to `merged` with `merged_into_id`, and recount the loser's Story. The survivor gets `needs_recheck`, so step 12 rewrites its card if the new articles matter. Best pairs go first, and each Event takes part in at most one merge per night.  
- Null out `articles.body_text` older than 14 days.  
- Mark Stories dormant after 30 days without an Event.  
- *(M7, not built yet)* Run `pg_dump` and upload to Cloudflare R2 (S3-compatible).  
- Alert for sources with `last_new_item_at` \> 24 h and for Events that failed in the last day. For now these are only logged as `ALERT:` lines; the email/Telegram webhook comes in M7.

**Daily quiz job (07:00 IST, `QUIZ_CRON`, `apps/worker/src/quiz.ts`):** under the tick lock, it skips if today's row exists. Pool: published cards from the last `QUIZ_WINDOW_HOURS` (24), one per Story, not `local_only`, most outlets first, at most `QUIZ_EVENT_POOL` (15); fewer than `QUIZ_QUESTIONS` (5) means no quiz. One Flash-Lite call (`prompts/quiz.ts`, `QUIZ_PROMPT_VERSION`) returns 5 questions, each tied to a card. Code checks (`pipeline/validateQuiz.ts`): 5 questions on distinct cards, 4 distinct options of ≤ `QUIZ_OPTION_MAX_WORDS`, question ≤ `QUIZ_QUESTION_MAX_WORDS`, a valid answer index, the correct option's numbers and ≥ `QUIZ_ANSWER_MIN_OVERLAP` of its words in that card (fact lock), and no answer given away in the question. One corrective retry, then no quiz that day (`ALERT:` line). `pnpm worker:quiz` runs it on demand. After the quiz is written (or already exists), it pushes "Today's quiz is ready" to phones with `quiz = true` (channel `daily`, `data.url` = `/quiz`), outside quiet hours, once per quiz day.

**Budget brake:** if today's (IST) `sum(llm_calls.cost_usd)` \> `DAILY_BUDGET_SOFT` (\$1.50), skip step 12\. If it is \> `DAILY_BUDGET_HARD` (\$3.00), also pause step 8 and alert. `cost_usd` is always an estimate at paid prices.

**Testing mode (`APP_MODE`, 2026-12-18):** these are in the code and are not in the original brief. `appMode()` is `testing` unless `APP_MODE="production"`; `modeLimits()` returns that mode's row of `MODE_LIMITS`. Production has no caps.

- The wrapper refuses every call (`DailySpendReached`) once today's `sum(llm_calls.cost_usd)` reaches `dailySpendStopUsd` ($0.25, about ₹22), and a model's call (`DailyQuotaReached`) once today's count reaches `dailyRequests` (Flash-Lite 200, embeddings 150). This covers the tick, the quiz and admin regens.  
- Ingestion is capped at `articlesPerDay` (80) and `articlesPerHour` (6); step 8 writes at most `cardsPerTick` (5) cards per tick.  
- Triage batches wait for 20 headlines or 15 minutes.  
- Step 12 never runs (`materialChecks: false`); in either mode it also stops once a capped model has used `materialStopShare` (80%) of its cap.  
- The worker logs the mode at start and on every tick; the admin cost page shows it.  
- The wrapper fails fast when Gemini's retry hint is longer than `GEMINI_MAX_DELAY_MS`, meaning the quota will not come back soon.

All thresholds, windows, limits and model IDs live in **`packages/shared/src/config.ts`**, never inline. They are starting values and will be tuned on real data.

---

## 7\. API (`apps/api`, Fastify)

Public, read-only, cacheable:

- `GET /v1/feed?category=&cursor=&limit=20`: published Events ordered by `first_seen_at` desc, with a small boost for multi-source Events (e.g. sort key \= `first_seen_at + least(article_count, 5) * 10 minutes`, configurable). Cursor-based pagination. Each page also carries `windowTotal`: the category's published Events from the last `FEED_PROGRESS_WINDOW_HOURS` (24), for the "all caught up" page.  
  `?place=<id>` adds `LOCAL_BOOST_CITY_HOURS` (4) to the sort key of cards from that city, `LOCAL_BOOST_STATE_HOURS` (2) for the rest of its state; `&scope=local` keeps only the state's cards. `?translated=1` with `lang` keeps only translated cards (driving mode in Hindi). Without a matching place `local_only` cards are left out, of `windowTotal` too. An unknown place, or `scope` without a place, is a 400.  
- `GET /v1/events/:id`: one card (published only). A merged Event answers 301 to its survivor.  
- `GET /v1/stories/:id/timeline`: the Story's published Events, oldest first (id, headline, first\_seen\_at).  
- `GET /v1/stories/:id/summary?asOf=:eventId`: the summary row for that Event; 404 if none.  
- `GET /v1/categories`  
- `?lang=hi` (or `en`) on feed, events, timeline, summary, explore, tour, search and saved: the translation when it is `ok` and current, else English. Cards and summaries then carry `lang`, the language actually served; without the parameter the answers are exactly as before. Hindi cards take their Story label from `story_translations` (empty if none). Explore topics gain a display `label`; a tap still searches the English name.  
- Legal pages (static HTML from `apps/api/src/legal/pages.ts`, cached for `LEGAL_CACHE_SECONDS`): `GET /privacy` (with a `#delete-account` section for the Play Store deletion link), `GET /terms` and `GET /contact` (the contact URL for Google Play's news-app declaration; the app links to it under Account → About). Contact email: `CONTACT_EMAIL` (`info@firstreport.news`). The app links to them through `LEGAL` in `apps/mobile/src/auth/copy.ts`. **They describe what the code collects today: update them before adding Sentry, analytics or any new personal data.**  
- `GET /v1/explore`: `{ developing, mostCovered, topics }` for the Explore tab. `developing`: active Stories with `event_count >= EXPLORE_DEVELOPING_MIN_EVENTS` (3) and `last_event_at` in the last 72 h, newest first, each with its newest published Event (id, headline, image). `mostCovered`: published Events from the last 24 h with ≥ 2 outlets, by distinct outlet count. `topics`: `entities` shared by ≥ 2 of today's published Events, grouped case-insensitively. Limits and windows are `EXPLORE_*` in config.  
- `GET /v1/tour`: `{ card, timeline, summary }` for the quick tour: the newest published Event of an active Story, with the Story's timeline and its `story_summaries` row as of that Event (only Events that have one qualify), so the app needs no other request. Tried in order: ≥ `TOUR_MIN_EVENTS` (3) Events within `TOUR_WINDOW_HOURS` (72); ≥ 2 Events within 72 h; ≥ 2 Events within `TOUR_FALLBACK_WINDOW_HOURS` (7 days). Within a pass, cards with an image first, then longer Stories, then newest. 404 if none.
- `GET /v1/quiz/today`: `{ date, questions }` for today's quiz, or yesterday's until today's is written; 404 if none. Cacheable; answers are included because scores stay on the phone.
- `GET /v1/search?q=&limit=20`: `websearch_to_tsquery('english', q)` against `events.search_doc`, published Events from the last `SEARCH_WINDOW_DAYS` (30), ranked by `ts_rank` then recency; 400 if `q` is under 2 characters.  
- Sign-in (per user, `Cache-Control: private, no-store`, in their own Fastify plugin `apps/api/src/auth/routes.ts` so the public cache header never reaches them): `POST /v1/auth/google { idToken }` → `{ token, user }` (the ID token is checked with `google-auth-library` against `GOOGLE_WEB_CLIENT_ID`; 401 if rejected, 503 while it is unset or `REPLACE_ME`), `GET /v1/me`, `POST /v1/auth/signout`, `DELETE /v1/account` (store policy: in-app deletion; takes the saved stories and uploaded photo with it), Edit profile: `PATCH /v1/me { name?, picture? }` (name 1–`PROFILE_NAME_MAX` characters, normalised by `normaliseProfileName`; `null` goes back to Google's; `picture`: `google | none`) and `PUT /v1/me/avatar { jpegBase64 }` (400 unless it starts like a JPEG, 413 over the size limit); both answer with the user, whose `pictureUrl` for an upload is the API path `/v1/avatars/:userId/:time.jpg`, served publicly (its own plugin, `nosniff`, `immutable` for `AVATAR_CACHE_SECONDS`; an old address answers 404), and saved stories: `GET /v1/saved`, `POST /v1/saved { items: [{ eventId, savedAt }] }` (adds, keeps the earliest time, caps `savedAt` at now, skips ids that are not a card, answers with the full list), `DELETE /v1/saved/:eventId`. All take `Authorization: Bearer <token>`.
- `GET /v1/events/:id/audio` (read aloud, its own plugin `apps/api/src/tts/routes.ts`): `{ url }` of the card's MP3 in R2 (`public, s-maxage=60`). If the stored `audio_text_hash` matches the card's current spoken text it answers at once; otherwise it takes its characters from the cap under a lock, before the call (only a call Google refused gives them back), calls Chirp (`input.markup`, text rewritten for an Indian newsreader in `apps/api/src/tts/speech.ts`), uploads to `audio/<eventId>/<hash>.mp3` (`immutable`), saves the URL and hash on the event and logs `tts_calls`. Two taps at once share one call. 503 `no-store` (`tts_off`, `tts_cap`, `tts_failed`) while it is off (no valid `GOOGLE_TTS_CREDENTIALS`/`R2_*`, or `TTS_ENABLED=false`), over the cap, or on an error; 404 unless published; a merged Event answers 301 to its survivor's audio. Chirp and R2 are injected into `buildServer` (`tts`), so tests pass fakes. `pnpm tts:sample` reads one card in several voices and rates to local files, to pick `TTS_VOICE`/`TTS_SPEAKING_RATE` by ear. `?part=headline` answers driving mode's clip, the headline alone, stored at `audio/<eventId>/headline-<hash>.mp3`. `?lang=hi` speaks the current translation (404 without one; files `hi-…`), in `TTS_HINDI_VOICE`, with numbers, amounts and times written out in Hindi words (`apps/api/src/tts/hindiNumbers.ts`). Every new clip ends in `TTS_END_GAP_MS` of silence, added as silent MP3 frames (`apps/api/src/tts/gap.ts`), because Chirp drops a pause tag at the end of the text.
- Hourly translation task (`apps/api/src/agent/routes.ts`, 2026-12-26): `POST /agent/translations/next { skip? }`, `POST /agent/translations { items }` (both answered by the worker through the `AGENT_QUEUE` job) and `POST /agent/audio` (voices up to `AGENT_AUDIO_PER_CALL` headlines of the most-covered national stories, Hindi and English, within `AGENT_AUDIO_DAILY_CHARS`, 10,000 a day let out evenly, and the monthly cap). `Authorization: Bearer TRANSLATE_AGENT_KEY`; 404 while the key is unset; `no-store`. The key opens nothing else.
- Push devices (`apps/api/src/push/routes.ts`, `private, no-store`, 2026-12-19): `PUT /v1/push/device { token, platform, appVersion?, breaking, quiz }` upserts on the token (400 unless it is an Expo push token); a valid `Bearer` links the user, none unlinks it. `DELETE /v1/push/device { token }` removes it. Both answer 204. The API never sends pushes.
- House ads (`apps/api/src/ads/routes.ts`): `GET /v1/ads` → `{ ads }` (active, with an image, inside the date window; empty while `ADS_ENABLED` is off; cacheable) and `POST /v1/ads/stats { items: [{ adId, views, taps }] }` (≤ `AD_STATS_MAX_ITEMS`, each ≤ `AD_STATS_MAX_COUNT`; added to today's `ad_stats`; 204 `no-store`).
- `GET /v1/config`: `{ showAiLabel, perspectives: true, minAppVersion, tts, ads }` with perspectives on (plus `languages: ["en","hi"]` while Hindi is on); `{ minAppVersion, tts, ads }` with them off (`tts`: read aloud is offered; `ads`: house ads are on; both answers also carry `local: true`, the feed takes a place, and `updates: { android?, ios? }` once a version is announced: `{ version, minVersion?, url, notes }`). Cards leave out `contested`/`left`/`right` entirely while perspectives are off, and the admin hides its perspective controls (`flip-contested` answers 404).

Card payload:

{

  id, headline, category, firstSeenAt, imageUrl,

  neutral, contested, left, right,          // left/right null when not contested

  imageCredit,                              // outlet the image comes from, for "Photo: {outlet}"

  sources: { name: string; url: string }\[\], // max 5, newest first

  story: { id: string; eventCount: number; label?: string } | null, // label: the Story's story_label

  audioUrl: string | null,                  // read aloud: the card's MP3, null until first voiced or after a rewrite

  headlineAudioUrl: string | null           // driving mode: the same for the headline alone

}

Admin (server-rendered HTML, HTTP basic auth via `ADMIN_USER`/`ADMIN_PASSWORD`, never cached; POSTs must come from the admin's own origin, because basic auth alone is open to cross-site posts):

- Recent Events list with status/category filters. Event detail page: member articles, card texts, and buttons for hide/unhide, regenerate, flip contested, move to Story, merge into another Event.  
- Stories: merge two Stories, rename the label.  
- Sources: toggle active, see `last_new_item_at`.  
- Cost page: daily `llm_calls` totals by purpose for the last 30 days, and freshness for the last `FRESHNESS_PAGE_DAYS` (7): daily p50/p90 minutes from the first outlet's publish time to our card (`packages/db/src/freshness.ts`), and per outlet the feed lag (fetched minus published).  
- Event page: push status (sent at, recipients, ok/errors) with **Send as breaking** (queues a `PUSH_QUEUE` job that the worker runs under the tick lock; it skips the outlet threshold, daily cap and gap but keeps quiet hours, blocks and dedupe) and **Never push / Allow pushes** (`push_blocked`). Cost page: pushes for the last 7 days, registered phones and how many want each kind, and cards a day that reached the breaking threshold, and how many of those were big stories.
- Hidden test pushes: `POST /admin/api/push-test` (JSON only, admin basic auth, linked from no page; its own plugin so the form Origin check does not apply: a cross-site page cannot post JSON without a CORS preflight). Body `{ kind: breaking | quiz | streak | custom, token | all: true, eventId?, title?, body?, url? }` (`pushTestSchema`). It queues a `PUSH_TEST_QUEUE` job, the worker sends it (ignoring `PUSH_ENABLED`, caps and quiet hours; no `push_sends` row; `all` stops at `PUSH_TEST_MAX_DEVICES`), and the API waits up to `PUSH_TEST_WAIT_MS` for Expo's ticket counts.
- Ads page (`apps/api/src/admin/ads.ts`): list with views/taps/tap rate for 7 and 30 days, create/edit with a live card preview (the image goes in the form as base64, so these posts have a larger body limit), Pause/Activate. Uploads need the `R2_*` settings (`storage`, injected into `buildServer`).
- App updates page (`apps/api/src/admin/updates.ts`): per store, the new version, what's new (one line each, "Fix:" for fixes, Hindi optional), the store page, the oldest version allowed and whether readers are told. Announce only once the store offers the version. A minimum above the new version is refused.
- Translations: the Event page shows each one with its status, errors and **Translate again** (drops the row; the next tick redoes it). `/admin/names` corrects a spelling and drops the last day's translations that use it.
- Every admin action writes `admin_actions`.
- Regenerate and "flip to contested" do not call Gemini from the API: they queue a pg-boss `regen` job (`REGEN_QUEUE`) that the worker runs under the tick lock. Flip to contested adds an editor note to the card prompt and rejects a facts-only answer (one retry); until a valid card comes back the old one stays. Flip to facts-only nulls left/right at once. Admin regens do not count toward `MAX_REGENS`.
- Event/Story writes shared by the worker and the admin (`refreshEvent`, `recountStory`, `mergeEventInto`) live in `packages/db/src/ops.ts`.

---

## 8\. Mobile app (`apps/mobile`, Expo)

The UI follows `packages/designs/home-redesign` (2026-12-12; it replaced the first artboard, `A2-Revealed-Light.dc.html`). Copy a mockup's values into `src/theme/tokens.ts`, not its markup. Colours: warm paper and ink (`canvas`, `card`, `ink`, `body`, `muted`), and one `accent`, the logo's red (`#C43D2F`; `#E8604F` in dark, where the first is too dim for small text; changed 2026-12-22), that only means "where you are" (the current timeline row) or breaking news; the exceptions are the FirstReport name and the story names under Developing stories on Explore and the latest update on the Story screen (2026-12-28). Every screen that goes back has the same left arrow (`BackIcon`) at the top left, never a cross. The accent now sits close to the Left red: look at both again before turning perspectives on; the Neutral/Left/Right colours are unchanged. Type: Newsreader for headlines and Story so far, the phone's own font (`sans` in tokens) for everything else.

- **Layout:** a category strip on top: the FirstReport name pinned at the left (a tap goes to Top stories, the first card, then the newest stories; the loaded cards stay if that fetch fails), then "Top stories" \= all categories, National, Business, Technology, Sports, Entertainment, World, scrolling under its edge, the active one underlined, and, while `/v1/config.tts` is true, driving mode's car button pinned at the right end; no progress line (removed 2026-12-22), the feed, and an icon-only bottom bar (compass · home · person: Explore, Today, You; each with a spoken label; grey `feedCanvas` on Today). The three tabs sit side by side in a native horizontal pager (expo-router's `TopTabs` with `tabBarPosition="bottom"`, over `react-native-tab-view` and `react-native-pager-view`; changed 2026-12-15 from a pan that only nudged the screen), so a sideways drag pulls the next tab in under the finger and settles page by page; the bar's grey fades with the drag. Horizontal rows (category strip, Trending, Developing stories) scroll themselves; a drag elsewhere moves the tabs. Swiping is off while a sheet or the keyboard is open; back from Explore or You goes to Today.  
- **Feed:** a vertical pager of rounded white cards (`card`, `cardRadius`) inset `cardInset` on the grey `feedCanvas`, so each card stands apart (restored 2026-12-14). Image on top with a small "Photo · {outlet}" caption over a soft shade, then a kicker in sentence case with no dot or accent ("**{Story label}** · Ongoing", the label in ink, for a Story with more than one Event and under 24 h old, else the category in muted; `src/lib/kicker.ts`; changed 2026-12-15), the headline, a byline with up to 3 overlapping outlet logos (a monogram when a logo fails to load), "{top outlet} +N · {age}" and the bookmark, then the perspective pane. Infinite scroll via cursor. Coming back after 10 minutes resets to the newest card. A tapped breaking-news notification puts its story first in Top stories, with the newest stories after it (`withLead` in `src/lib/layout.ts`), until the reader taps the FirstReport name, picks a category or comes back after 10 minutes. Text never overlaps: each card measures its text before it is drawn (`fitCard` in `src/lib/layout.ts`, 2026-12-25) and gives way in this order: the photo shrinks to `IMAGE_FLOOR`, the type steps down (`TEXT_STEPS`, body 17 → 15; the phone's own font size still applies), the photo shrinks on to `IMAGE_STRIP` and then goes, and only then the body is cut with "Read more", which opens the full text in a sheet.  
- **Perspective pane:** a tab row (Left-leaning · Neutral · Right-leaning) over a horizontal swipe, Left ← Neutral → Right. The underline follows the finger in the pane's colour (Neutral green from the design; Left red and Right purple as in §1). The inactive tabs pulse on the first 3 contested cards. If `contested = false`: no tab row at all, just the neutral text, and horizontal swipe is disabled. If `/v1/config.showAiLabel` is true, show a small "AI-generated viewpoint" tag on the left/right panes.  
- **Action bar:** a split pill closing the card (2026-12-15): Timeline is a segment one step darker than the soft grey pill (`actionBarOn` on `actionBar`; it was solid ink until 2026-12-28), with its label and count ("Timeline · 4"), the app's main call to action; Story so far, Source and Share are quiet icons beside it with thin dividers between; with a one-Event Story only the icons show; a tap on the card hides it, another tap shows it, and it shows again on the next card. Timeline and Story so far open one bottom sheet (`StorySheet`) on that tab, with tabs to switch: the timeline (time and day on a rail, the current card marked "You're reading"; tapping an item opens that Event as a modal card) and the story so far (Newsreader, fetched with `asOf` \= the current Event). Source (opens the top source URL) and Share (native share with headline \+ current pane text \+ app link). Timeline/Story so far hidden when `story.eventCount <= 1`.  
- **Sign-in prompt (M6b; not on iPhone, where Account also has no Log in / Sign up header, 2026-12-29):** a bottom sheet (the shared `Sheet`) over the dimmed feed for signed-out readers after cards 3, 5, 7, then every 7th (each card counted once, across app opens). It waits until the reader rests on a card and no other sheet, share flow or modal is open, and never opens on the first card of a visit: a prompt due there opens on the next card. Design and audit: `packages/designs/signin-redesign` (2026-12-12). With saved stories the headline counts them ("Keep your 5 saved stories") and the sheet lists the 3 newest headlines, since keeping saves is what an account does today; with none, two benefit lines (saved stories on every phone; news picked for you, marked "Soon"). Every version says reading stays free. One "Continue with Google" button drawn to Google's branding rules; "Not now", a drag down, the scrim and back close it, except while Google is answering. An error shows as a note above the button; success shows an ink check and "Your N saved stories are now on your account", then closes. Copy is in `apps/mobile/src/auth/copy.ts`.
- **Account:** laid out like a signed-in account page for everyone. Header: a placeholder avatar with **Log in** (outline) and **Sign up** (filled) while signed out, both running Google sign-in; once signed in, the photo (with a pencil badge), name and email, and an **Edit profile** button in the place of Log in / Sign up. Edit profile (`app/profile.tsx`, a modal; logic in `src/lib/profile.ts`, photo picking and resizing in `src/auth/avatar.ts`): Cancel · Edit profile · Save (Save is off until something has changed and is valid); the photo opens a sheet (Take photo, Choose from library with a square crop, Use Google photo, Remove photo) and previews at once, uploading only on Save; the name field shows errors only after you leave the field, a counter near the limit and "Use your Google name"; the email is read-only ("From your Google account"); leaving with changes asks first. Then grouped rows: Your reading (Saved stories, with the count; Reading streak, current and best; Daily quiz; Followed stories: "Soon"), Preferences (Appearance: System / Light / Dark, kept in AsyncStorage and applied with `Appearance.setColorScheme`), About (Replay the tour, Privacy policy, Terms of use and Contact us, opened in the in-app browser from the API's `/privacy`, `/terms` and `/contact`, version), and, signed in, Account (Sign out, Delete account with confirmation). An "About perspectives" entry is added only while perspectives are on. **Explore:** a search bar (results from `/v1/search`, recent searches kept on the phone), then Trending today (topic chips that run a search), Developing stories (a horizontal rail; a card opens the Story screen `app/story/[id].tsx` with the latest story-so-far and the full timeline) and Most covered today (a ranked list, "Covered by N outlets"). Rows open the Event modal. The daily quiz has its slot at the top (`src/components/explore/QuizEntry.tsx`), shown only when there is a quiz.  
- **Saved stories:** a bookmark at the right end of the card's byline (age · outlet logos · bookmark), always visible and outside the tap areas that toggle the action bar; it fills and pops when saved. Saves live on the phone for everyone (`src/saved.ts`, AsyncStorage) so saving works signed out and offline. Signed in, the phone uploads its saves at sign-in and keeps in step with the account; unsent changes wait in `toAdd`/`toRemove`. Signing out or deleting the account clears the phone's copy. The Saved screen (`app/saved.tsx`) lists them newest save first; press and hold to remove; signed out it notes that saves are on this phone only. At most `SAVED_MAX` (500).
- **Local news** (2026-12-23; store `src/place.ts`, rules in `src/lib/place.ts`, detection in `src/locate.ts`): a tab right after Top stories with the place's name, or a pin and "Near you" until one is chosen, which opens the picker (`app/place.tsx`, also Account → Preferences → News location). "Use my location" is the only thing that asks for the permission (approximate, while in use; `ACCESS_FINE_LOCATION` is blocked in `app.json`): the nearest listed city within `PLACE_CITY_RADIUS_KM` is found on the phone, else the phone's geocoder names the state, and the reader confirms it. Choosing a place opens its tab. The place is part of the feed's query key only for Top stories and the local tab; category tabs are the same for everyone. News from the place has it in the kicker ("Pune · National"). Hidden unless `/v1/config.local`.
- **Language** (2026-12-22; store `src/language.ts`, logic `src/lib/i18n.ts`, words `src/lib/hi.ts`): `t("English words", { n })` looks the Hindi up; a string missing from `hi.ts` is a type error. Call it while rendering, never in a module-level constant. Changing language restarts the screens (the root `Stack` is keyed by it), and `lang` is part of every query key. Use `Text` from `src/components/Text.tsx`, not React Native's: it gives Devanagari its serif (Noto Serif Devanagari), taller lines and no letter spacing, going by the words themselves. New readers get a full-screen choice once (`LanguageAsk`), before the first card and the tour, if `/v1/config.languages` arrives within 2 s; existing readers get one small sheet. A translated card has an "English" switch beside the bookmark, for that card only; its speaker reads the language on show. The first English card met in Hindi shows a one-time note.
- **Router workaround** (`src/keepRouter.ts`, 2026-12-26): keeps `router` working when Android rebuilds the screen of a running app (display or font size changed); without it the next `router.push` crashed. Delete it once expo-router is ≥ 58.1.2. Do not use `pnpm patch` for expo-router: the lockfile then fails `--frozen-lockfile` (Docker, EAS).
- **Launch** (`src/components/LaunchDash.tsx`): on a cold start the splash logo dashes off to the right (650 ms) with the news behind it. It waits for nothing, takes no touches, is a plain fade with Reduce Motion and is skipped when a notification opened the app; prompts and the tour wait for it.
- **All caught up:** the feed pager gets one extra page after the last card of the past `FEED_PROGRESS_WINDOW_HOURS` (`windowTotal`), placed only at or after the end of what is loaded so it never moves the card being read (`finishPosition` in `src/lib/layout.ts`). It shows the logo's F running in from the left once, the count, the streak badge and a button to the quiz; older cards continue below it.
- **Reading streak** (`src/streak.ts`, logic in `src/lib/streak.ts`): every card the reader rests on counts, signed in or not. An India-time day counts after `STREAK_MIN_CARDS` (5) distinct cards or a finished quiz; one missed day a week is covered by a free freeze; a longer gap starts again. Phone only, no notifications. Shown on the finish page, the quiz result and Account → Your reading.
- **Daily quiz** (`app/quiz.tsx`, answers in `src/quiz.ts`): one question at a time; the answer shows at once with "Read the story" (opens the Event modal); then the score, a review list and Share ("FirstReport Daily Quiz · 2 Dec / 4/5 🟩🟩🟥🟩🟩" + app link, no spoilers). A played quiz opens on its result. Finishing it counts for the streak.
- **Quick tour** (`app/tour.tsx`, `src/components/TourOverlay.tsx`, steps in `src/lib/tour.ts`): a full-screen modal over the `/v1/tour` card. One spotlight glides from Timeline to Story so far to the bookmark, then opens up to the whole card ("You're all set" · Start reading); one glass coach panel above the control cross-fades its title and line, with step dots and Next. Using the real control also moves it on (a sheet once it closes; the bookmark after its pop), and everything else is blocked. Skip sits in the header; Android back skips too. The app fetches the tour at launch, which also fills the timeline and summary caches and downloads the photo, so the sheets open instantly. A new reader gets it once, 600 ms after the first card shows, only if that data is already on the phone; otherwise it stays due for the next launch. It counts as seen once its card shows (`fr.tourDone`, `TOUR_VERSION`). Account → About → Replay the tour runs it again.
- **Read aloud** (`src/readAloud.ts`, `src/components/SpeakerButton.tsx`): a speaker in the byline, just before the bookmark, shown only when `/v1/config.tts` is true and not in the tour. Tap: spinner while the first voicing runs, then a pause icon while speaking; tap again pauses, then resumes. One `expo-audio` player for the whole app, so only one card speaks; it uses `card.audioUrl` or asks `/v1/events/:id/audio`. It stops when the card is no longer the one in front of the reader (swiped away, a sheet or share open, another tab or screen) and when the app goes to the background. It plays with the ringer on silent and ducks other apps. A card whose audio fails hides its speaker for the session; there is no device-voice fallback. It sets the app-wide audio mode on every play, because driving mode uses another one. The `expo-audio` plugin is set with no microphone or recording; background playback is on for driving mode only.
- **Driving mode** (`app/drive.tsx`, player in `src/listen.ts`, rules in `src/lib/listen.ts`): one `expo-audio` playlist with one track per story, so Next on the lock screen or a car's Bluetooth buttons is the next story. The queue is one feed page (`LISTEN_QUEUE_MAX`, past 24 h, one language: `fr.listenLang`, else the app's; changing it starts the day again, and Hindi with no translated story says so). Clips are downloaded `LISTEN_AHEAD` ahead, two at a time, and join the player in order; a refused one is skipped, a full story over the cap falls back to its headline, no signal is retried. **No timers in `src/listen.ts`:** Android freezes them in the background, and iOS suspends an app whose sound stops, so while it waits it plays a silent clip (`assets/silence.mp3`) whose events drive the retries, for at most `LISTEN_WAIT_MAX_MS`. "Tell me more" inserts the card's own MP3 after the current track. The screen is always dark, kept awake, and holds an overlay so no prompt or banner covers it; closing it stops the sound. The mode is kept on the phone (`fr.listenMode`).
- **Notifications** (2026-12-19, design `packages/designs/notifications`; store `src/notifications.ts`, rules in `src/lib/notifications.ts`): at launch the app makes two Android channels (`breaking` HIGH, `daily` DEFAULT), reads the permission and, if allowed, registers its Expo push token with `PUT /v1/push/device` (again on sign-in and sign-out, so `user_id` follows the session). It asks for nothing at launch. The soft ask (`NotifyPrompt`, the shared `Sheet`) shows a sample breaking alert built from the card being read and the quiz, with three promises (up to 10 a day, never 10 pm–7 am, choose in Account); it opens after `PUSH_ASK_AFTER_CARDS` (10) cards in a visit, on a later day than the first launch, never in a visit that showed the sign-in sheet, at most `PUSH_ASK_MAX` (2) times `PUSH_ASK_GAP_DAYS` (3) apart; the system dialog opens only after "Turn on". A quiet row (`NotifyRow`) on the quiz result and the "all caught up" page asks too. Account → Preferences → Notifications (`app/notifications.tsx`): a status card (on, off, or "Blocked in phone settings" with Open phone settings), switches for Breaking news, Daily quiz and Streak reminder with a preview each, Followed stories "Soon"; turning off breaking and quiz removes the token from the server. The streak reminder is a local notification at `STREAK_REMINDER_HOUR`:`STREAK_REMINDER_MINUTE` (20:30 IST), re-set whenever the streak changes, only with a streak of ≥ `STREAK_REMINDER_MIN_DAYS` (2) that today has not counted for. A breaking push while the app is open shows as `InAppBanner` (glass, photo, headline; a tap does the same as tapping the notification, swipe up or 6 s dismisses; not over a sheet or the tour). Taps (also from a killed app) follow only `/event/<uuid>`, `/quiz` or `/`. A story opens in the feed, not in the Event modal (2026-12-23, `src/feedLead.ts`): it closes whatever is on top, driving mode included, and goes to Today. The Event modal (`app/event/[id].tsx`) stays for timelines, Explore, Saved and the quiz.
- **House ads** (`src/components/AdCard.tsx`, rules in `src/lib/ads.ts`, store `src/ads.ts`): an extra pager page between cards, built like a news card: the creative edge to edge where the photo goes (its own aspect ratio, shown whole), "Sponsored · {advertiser}" as the kicker, our headline and one line of text, and the action pill with one filled CTA (in-app browser) and an optional Call. Only in the Today feed, only when `/v1/config.ads`. Slots are placed only beyond the mounted pages and never move; no ads on the first day (`fr.ads`); prompts never open on an ad; ad pages do not count for the streak. A view counts after `AD_VIEW_MIN_MS`; counts are sent in batches every 2 minutes and when the app goes to the background.
- **App updates** (2026-12-28; store `src/appUpdate.ts`, rules in `src/lib/appUpdate.ts`): compares `version` in `app.json` with `/v1/config.updates`, which is asked again after `APP_CONFIG_STALE_MS` when the app comes back to the front. **Raise `version` in `app.json` for every release, or nobody is told.** A newer version puts an ink dot on You (until opened) and an "Update available" panel at the top of Account; `UpdateSheet` opens after `UPDATE_PROMPT_AFTER_CARDS` (4) cards in a visit with no other sheet, at most `UPDATE_PROMPT_MAX` (2) times per version, `UPDATE_PROMPT_GAP_DAYS` (7) apart, and the notifications ask then waits for another visit. Below `minVersion`, `UpdateGate` covers the app, once the launch animation, driving mode, the quiz or any open sheet has closed; any failed or malformed check shows nothing. Update opens the store page.
- **Images:** expo-image with a per-category placeholder on error (the category's name over the logo's F, faint). News photos go through `NewsImage`, which loads the outlet's smaller copy (`sizedImage` in `src/lib/imageUrl.ts`, one rule per outlet, one size for cards and thumbnails so they share the cache), then the original if that fails, then the placeholder. Prefetch with `sizedImage` too, or the cache misses. The feed downloads the next `IMAGE_PREFETCH_AHEAD` (5) photos, nearest first.  
- The app makes **no AI calls** and holds **no secrets**. The push token is sent only to our API. The session token lives in `expo-secure-store`; the Google SDK is used only in `apps/mobile/src/auth/google.ts`.

---

## 9\. Environment variables

DATABASE\_URL=

GEMINI\_API\_KEY=

ADMIN\_USER=

ADMIN\_PASSWORD=

GOOGLE\_WEB\_CLIENT\_ID=       \# OAuth web client ID; REPLACE\_ME = sign-in off

GOOGLE\_TTS\_CREDENTIALS=     \# read aloud: base64 of a service account's JSON key (Chirp refuses API keys); unset or REPLACE\_ME = read aloud off

TTS\_ENABLED=                \# read aloud on unless "false"

R2\_ACCOUNT\_ID= R2\_ACCESS\_KEY\_ID= R2\_SECRET\_ACCESS\_KEY= R2\_BUCKET=

R2\_PUBLIC\_BASE\_URL=         \# custom domain on the bucket, serves the read-aloud MP3s

PUSH\_ENABLED=               \# worker: pushes are sent only when "true" (phones still register)

EXPO\_ACCESS\_TOKEN=          \# worker: expo.dev access token, enhanced push security on

TRANSLATE\_LANGUAGES=        \# "hi" = Hindi on (worker translates, /v1/config offers it); unset = English only

GOOGLE\_TRANSLATE\_API\_KEY= \# worker: Cloud Translation key for the Hindi fallback, on one server only; unset = Gemini only

TRANSLATE\_AGENT\_KEY=       \# API: opens /agent/* to the hourly Claude translation task; unset = those routes do not exist

ADS\_ENABLED=                \# house ads (Taxila) in the feed only when "true"; images need the R2\_\* values

ALERT\_WEBHOOK\_URL=          \# optional

SENTRY\_DSN=                 \# optional

EXPO\_PUBLIC\_API\_BASE\_URL=   \# mobile; Expo reads it from apps/mobile/.env

EXPO\_PUBLIC\_GOOGLE\_WEB\_CLIENT\_ID=  \# mobile; the same web client ID

EXPO\_PUBLIC\_GOOGLE\_IOS\_CLIENT\_ID=  \# mobile, iOS only; its reversed form is `iosUrlScheme` in app.json

Provide `.env.example`. Never commit secrets.

---

## 10\. Build order (milestones)

Work **one milestone at a time**. At the start of each, post a short plan (files, schema changes, tests) and wait for a go-ahead. At the end, give a summary and how to run it.

1. **M1 — Repo \+ ingest (week 1).** Monorepo scaffold, Docker Compose (Postgres 16 \+ pgvector), Drizzle schema for all tables, a seed script for sources (the developer supplies the final RSS URLs; put candidate outlet names in the seed with `TODO` URLs and **do not invent feed URLs**), steps 1–3 with conditional GET, URL normalisation and hashing. A CLI `pnpm worker:tick --dry-run`. Tests for URL normalisation and dedupe. *Done when:* a tick ingests real feeds and re-running it adds 0 duplicates. **✅ Done.**  
2. **M2 — Embeddings \+ Events (week 2).** The Gemini wrapper with `llm_calls` logging and backoff, steps 4–6, a labelling CLI (`pnpm label:pairs`) that shows 200 random article pairs from the 72 h window and records same/not-same to a CSV, and a script that reports precision/recall per threshold from that CSV. *Done when:* thresholds are chosen from labelled data. **✅ Done.**  
3. **M3 — Cards (week 3).** Steps 7–9, prompt v1, validators with unit tests, and a script that generates 30 Events into a Markdown report for review (`pnpm cards:report`; Flash-Lite only in dev, to stay inside the free tier; `--from <report.md>` re-runs the same Events to compare prompt versions). *Gate:* the developer would publish ≥ 27 of 30 as they stand. **✅ Done (prompt v2).**  
4. **M4 — Stories \+ summaries \+ nightly (week 4).** Steps 10–12, the nightly job, the budget brake. **✅ Done** (R2 backup and alert webhook moved to M7).  
5. **M5 — API \+ admin (week 5).** All endpoints, admin pages, cost page. *Gate:* the pipeline runs 7 days unattended at under \$1.50/day. **✅ Built; gate pending.**  
6. **M6 — Mobile app (weeks 6–7).** Every screen in §8.  
6b. **M6b — Optional Google sign-in.** Sign-in popup, Account page, Appearance, `/v1/auth/*`, `users`/`sessions`. **✅ Built** (Google client IDs set 2026-12-14).  
7. **M7 — Hardening (week 8).** Sentry, alerts, R2 backups, source-silence alerts, and a fuller web page for account deletion if Play asks for more than `/privacy#delete-account` (Google Play requires a deletion link outside the app). *(Privacy policy and terms are done: `/privacy` and `/terms`.)*  
8. **M8 — Closed beta (weeks 9–10).** Play Store internal testing build (EAS), fixes from testers.

---

## 11\. Rules for how you work

- Keep it simple. Prefer one plain function over an abstraction until a second use exists. This is a solo project and the developer must be able to read all of it.  
- **Do not add:** Redis, Kafka, Kubernetes, LangChain/LlamaIndex, a separate vector database, an ORM other than Drizzle, GraphQL, or microservices. Ask first if you believe one is needed.  
- Every Gemini call goes through the single wrapper (cost logging, retries, budget). No direct SDK calls elsewhere. Text-to-Speech calls go through `synthesizeLogged` in `apps/api/src/tts/generate.ts` (cap, `tts_calls`).  
- No magic numbers: thresholds, windows and model IDs come from `config.ts`.  
- Pipeline steps are idempotent and safe to re-run. A crashed tick must not leave half-written cards visible (only `published` Events are served).  
- Treat all fetched web content as untrusted data: never execute it, strip HTML before sending it to Gemini, and cap lengths.  
- Be polite to publishers: conditional GET, rate limits per domain, an identifying User-Agent, respect robots.txt. Show only our own 60-word text plus a link back.  
- Tests: unit tests for pure logic (normalisation, validators, threshold decisions, centroid math), and fixture-based replay tests for the pipeline with a mocked Gemini client. Do not call the real Gemini API in tests.  
- Write clear commit messages, one logical change per commit, and ask before pushing.  
- When anything in this brief is ambiguous, ask one short question rather than guessing on something hard to undo.
- Tests that touch Postgres use a separate `fr_test` database (`TEST_DATABASE_URL`, created by `docker/init-test-db.sql`) and truncate it, and they run serially (`fileParallelism: false`). Never point them at the dev database.
- When a milestone finishes or a settled value changes, update §0, the affected section here, and `README.md`.

The next milestone is **M6**: reply with your plan for it.