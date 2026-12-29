# FirstReport

A mobile-first Indian news aggregator in the style of Inshorts. RSS articles from Indian outlets are grouped into **Events** (one card each), and Events are chained into **Stories**. Gemini writes each card: a factual summary of up to 60 words. Left and right perspectives for contested stories are built but paused behind `PERSPECTIVES_ENABLED` (see "Perspectives (paused)" below).

The full product and engineering brief is in [`CLAUDE.md`](CLAUDE.md).

## Status

| Milestone                                        | State                                                                                |
| :----------------------------------------------- | :----------------------------------------------------------------------------------- |
| M1 Repo + ingest                                 | ✅                                                                                   |
| M2 Embeddings + Events                           | ✅ thresholds tuned from labelled pairs                                              |
| M3 Cards                                         | ✅ prompt v2 (perspectives); v3 facts-only while they are paused                       |
| M4 Stories, summaries, nightly job, budget brake | ✅ (R2 backup and alert webhook moved to M7)                                         |
| M5 API + admin                                   | ✅ built; gate pending (7 days unattended under $1.50/day)                           |
| M6 Mobile app                                    | in progress: home screen, Timeline / Story so far, Explore, optional Google sign-in (M6b), Account page and Edit profile, Appearance, saved stories, quick tour, daily quiz, reading streak, tab swipe, read aloud, notifications, Taxila house ads and app update notices built |
| M7 Hardening, M8 Closed beta                     | not started                                                                          |

## Repo layout

```
apps/worker          ingestion + AI pipeline, run by pg-boss
  src/tick.ts          one 5-minute tick (steps 1–12)
  src/nightly.ts       02:30 IST job: twin merge, body purge, dormant Stories, alerts
  src/quiz.ts          07:00 IST job: five learning-focused questions with source explanations
  src/start.ts         long-running worker: schedules tick, nightly and quiz with pg-boss
  src/ingest/          feed fetch (conditional GET), page extraction, URL normalisation, filters
  src/pipeline/        embed, near-duplicate, assign Events, cards, Stories, summaries, material change, budget
  src/prompts/         Gemini prompts and JSON schemas (card.ts is versioned)
  src/gemini/          the single Gemini wrapper: retries, llm_calls logging, cost, testing-mode caps
  src/labels/          pair sampling and precision/recall for threshold tuning
  src/cli/             command-line entry points (see below)
  src/pipeline/regenCard.ts  admin regenerate / flip to contested (pg-boss `regen` jobs from the API)
  test/                Vitest unit + fixture replay tests (Gemini is mocked)
apps/api             Fastify: public /v1 API + server-rendered admin
  src/public/          feed, event, timeline, summary, categories, config
  src/admin/           basic auth + same-origin check, pages, actions (each writes admin_actions)
  test/                Fastify inject tests against fr_test
apps/mobile          Expo (SDK 58) + expo-router app; the UI follows packages/designs/home-redesign
  app/(tabs)/          Explore (search, trending topics, developing stories, most covered) · Home · Account
  app/story/[id].tsx   a storyline opened from Explore: latest story-so-far + timeline
  app/quiz.tsx         the daily quiz: a cover, one question at a time with a short explanation, then the score, a review and a shareable result
  src/components/      card, perspective swipe, action bar, category strip, feed pager, bottom bar; explore/ for the Explore tab
  src/lib/             pure helpers (relative time, image height, progress, share text), unit-tested
  src/theme/tokens.ts  colours, fonts and sizes taken from the design mockups
packages/designs     design mockups (reference, not code); home-redesign is the current one, daily-quiz the quiz screens
packages/db          Drizzle schema, migrations, client, sources seed, Event/Story ops shared by worker and admin
packages/shared      config.ts (every threshold, window, limit and model ID) and api.ts (zod schemas of the public API)
docker/              Postgres init (creates the fr_test database)
data/                labels, card reports (git-ignored)
```

## Run it locally

This walks through the whole stack on one Mac: Postgres in Docker, then the worker, the API and the mobile app running from source. All commands run from the repo root unless a step says otherwise. Once everything is set up you will have four terminals open:

| Terminal | Command                                           | Purpose                                                                   |
| :------- | :------------------------------------------------ | :------------------------------------------------------------------------ |
| 1        | `docker compose up -d` (runs in the background) | Postgres 16 + pgvector on `localhost:5432`                              |
| 2        | `pnpm worker:start`                             | Pipeline: a tick every 5 min, nightly job at 02:30 IST, admin regen jobs   |
| 3        | `pnpm api:start`                                | Public `/v1` API and `/admin` on `localhost:3000`                   |
| 4        | `pnpm mobile`                                   | Expo / Metro bundler for the app                                          |

### 1. Install the prerequisites

| Tool           | Version                                            | Check                      | Notes                                                                                                                                                                                 |
| :------------- | :------------------------------------------------- | :------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node.js        | ≥ 24                                              | `node -v`                | `nvm install 24` or `brew install node@24`                                                                                                                                        |
| pnpm           | 12 (pinned to `pnpm@12.8.1` in `package.json`) | `pnpm -v`                | `corepack enable`. Corepack then uses the pinned version automatically                                                                                                              |
| Docker         | Docker Desktop (or OrbStack / Colima)              | `docker compose version` | Must be running before step 3                                                                                                                                                         |
| Gemini API key | free key is fine                                   |                            | Create one at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Without it the worker only ingests (no Events beyond step 6, no cards), so the app has nothing to show |

For the mobile app you also need one of these:

- **Android (main target):** Android Studio with an Android SDK and platform tools, and JDK 17 (Android Studio's bundled JDK works). Put the SDK on your path, in `~/.zshrc`:

  ```sh
  export ANDROID_HOME="$HOME/Library/Android/sdk"
  export PATH="$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator"
  export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  ```

  Then either create an emulator (Android Studio → Device Manager) or connect a phone with Developer options and USB / wireless debugging on. `adb devices` should list it.
- **iOS simulator (optional):** Xcode with a simulator runtime installed, and CocoaPods (`brew install cocoapods`).

Expo Go is not enough: the app uses native modules (gesture handler, Reanimated, pager-view, Google sign-in, image picker), so it runs as a development build that you compile once (step 7).

### 2. Clone, install and configure

```sh
git clone <repo-url> fr-app && cd fr-app
pnpm install                  # installs every workspace (apps/*, packages/*)
cp .env.example .env
```

Edit the root `.env`. Every app (worker, API, db scripts) loads it with `--env-file-if-exists`:

| Variable                                        | Local value                                               | Why                                                                     |
| :---------------------------------------------- | :-------------------------------------------------------- | :---------------------------------------------------------------------- |
| `DATABASE_URL`                                | `postgres://fr:fr@localhost:5432/fr` (already set)      | Dev database created by compose                                         |
| `TEST_DATABASE_URL`                           | `postgres://fr:fr@localhost:5432/fr_test` (already set) | Used only by `pnpm test`, which truncates it                          |
| `GEMINI_API_KEY`                              | your key                                                  | Embeddings, cards, Stories, summaries                                   |
| `APP_MODE`                                    | `testing`                                               | Caps Gemini spend; `production` removes the caps (see "Testing and production mode" below) |
| `PERSPECTIVES_ENABLED`                        | `false`                                                 | Left/right perspectives; paused (see "Perspectives (paused)" below)    |
| `ADMIN_USER`, `ADMIN_PASSWORD`              | anything, e.g. `admin` / `admin`                      | The admin at `/admin` is turned off while either is empty             |
| `GOOGLE_WEB_CLIENT_ID`                        | the Web OAuth client ID (see Sign-in)                   | Google sign-in; the API answers 503 to sign-in while it is a placeholder |
| `GOOGLE_TTS_CREDENTIALS`, `R2_*`              | leave as they are, or set them (see Read aloud)           | Read aloud; the speaker stays hidden until all of them are set          |
| `ADS_ENABLED`                                 | leave empty, or `true` (see House ads)                    | Taxila's ads in the feed; images need the `R2_*` settings               |
| `TRANSLATE_LANGUAGES` | leave empty, or `hi` (see Hindi) | Hindi cards and the language choice in the app |
| `ALERT_WEBHOOK_URL`, `SENTRY_DSN`         | leave empty                                               | Not used until M7                                                       |
| `EXPO_PUBLIC_API_BASE_URL`                    | leave empty here                                          | The app reads its own `apps/mobile/.env` instead (step 7)             |

`.env` is git-ignored. Never commit it.

### 3. Start Postgres

```sh
docker compose up -d postgres # starts only the postgres service if running worker & api on the host
docker compose ps             # wait until postgres shows "healthy"
docker compose exec postgres psql -U fr -c '\l'   # should list both fr and fr_test
```

The container is `pgvector/pgvector:pg16`, bound to `127.0.0.1:5432`, with user, password and database all `fr`. Data lives in the `pgdata` Docker volume, so it survives restarts. `docker/init-test-db.sql` creates `fr_test`, but only the first time the volume is created. If `fr_test` is missing, create it by hand:

```sh
docker compose exec postgres psql -U fr -c 'CREATE DATABASE fr_test'
```

If the port is taken (`address already in use`), another Postgres is running on 5432. Stop it (`brew services stop postgresql@16`, for example) or change the left side of the port mapping in `docker-compose.yml` and both URLs in `.env`.

### 4. Create the schema and seed the sources

```sh
pnpm db:migrate               # applies packages/db/migrations (pgvector extension, tables, enums); prints "migrations applied"
pnpm db:seed                  # upserts 12 active outlets with real feeds + 13 inactive TODO candidates
```

Both are safe to re-run. `pnpm db:seed --all-feeds` adds the extra section feeds that are left out by default to keep Gemini spend low (sport, film and education feeds are in the default set), and `--no-local-feeds` leaves out the city and state feeds. pg-boss creates its own `pgboss` schema the first time the worker or API starts.

Check the result in Drizzle Studio (`pnpm db:studio`, then open https://local.drizzle.studio) or with psql:

```sh
docker compose exec postgres psql -U fr -c 'select name, active from sources order by active desc, name'
```

### 5. Run the worker

First check that feeds can be fetched, without writing anything or calling Gemini:

```sh
pnpm worker:tick --dry-run    # logs per-step counts, then "dry run: nothing written, later steps skipped"
```

Then fill the database by hand with two real ticks:

```sh
pnpm worker:tick              # 1st: ingest → triage → embed → assign; Events covered by 2+ outlets get cards at once
pnpm worker:tick              # 10+ minutes later: single-outlet Events have settled and get cards too
```

Cards wait up to 10 minutes on purpose (pipeline step 7) so sibling articles can arrive; Events that 2 outlets already cover skip the wait. In testing mode the headline triage waits for 20 headlines or 15 minutes, so a first tick may embed nothing. Each tick also logs `triage: {kept, dropped, …}` and `freshness: … p50 … p90`. Each step logs a line like `cards: {...} in 4.2s`, and the tick ends with `tick finished in …s`. The first tick on an empty database takes a few minutes: it fetches every feed and, for thin RSS items, the article page (at most one request every 3 s per domain). Check what came out:

```sh
docker compose exec postgres psql -U fr -c 'select status, count(*) from events group by 1'
```

You want some `published` rows. Then leave the long-running worker going in its own terminal:

```sh
pnpm worker:start             # "worker started, tick schedule: */15 * * * *, nightly: 30 2 * * * Asia/Kolkata"
```

It ticks on every quarter hour, runs the nightly job at 02:30 IST, and runs admin regenerate jobs from the API. A manual `pnpm worker:tick` while it runs is safe: the advisory lock makes one of them log `tick already running, skipping`. Stop it with Ctrl-C.

In testing mode the day's allowance runs out. Look for `daily spend stop` or `DailyQuotaReached` in the log, or check the cost page in the admin. Testing mode also stops ingestion after 80 new articles per IST day and 6 per hour, so some ticks add nothing. Events older than 24 h are never carded or served, so a database left alone for a few days shows an empty feed until the worker runs again.

### 6. Run the API

```sh
pnpm api:start           # Fastify on 0.0.0.0:3000 (logs JSON lines)
PORT=3077 pnpm api:start      # if something else already uses 3000
```

Check it from another terminal:

```sh
curl -s localhost:3000/v1/config                      # {"showAiLabel":false,"minAppVersion":"1.0.0"}
curl -s 'localhost:3000/v1/feed?limit=2' | head -c 600 # published cards; "items": [] means no published Events yet (go back to step 5)
curl -s localhost:3000/v1/categories
```

Open the admin at http://localhost:3000/admin and ign in with `ADMIN_USER` / `ADMIN_PASSWORD`. It lists Events, Stories and Sources and has a 30-day cost page with freshness (minutes from an outlet publishing to our card, and each outlet's feed lag). Regenerate and "make contested" only queue a job, so the worker from step 5 must be running for them to take effect.

### 7. Run the mobile app

**a. Point the app at the API.** The app reads `apps/mobile/.env`, not the root `.env`. `EXPO_PUBLIC_*` values are inlined into the bundle when Metro builds it. Pick the URL for where the app runs:

| App runs on                            | `EXPO_PUBLIC_API_BASE_URL` | Extra step                                                                                             |
| :------------------------------------- | :--------------------------- | :----------------------------------------------------------------------------------------------------- |
| iOS simulator                          | `http://localhost:3000`    | none: the simulator shares the Mac's network                                                           |
| Android emulator                       | `http://10.0.2.2:3000`     | none: `10.0.2.2` is the emulator's alias for the Mac                                                 |
| Android phone over USB or wireless adb | `http://localhost:3000`    | `adb reverse tcp:3000 tcp:3000` (and `tcp:8081` for Metro), see below                              |
| Any phone on the same Wi‑Fi, no adb   | `http://<Mac LAN IP>:3000` | find the IP with `ipconfig getifaddr en0`; allow incoming connections for Node in the macOS firewall |

```sh
echo "EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000" > apps/mobile/.env
```

Use the port the API actually listens on (3077 if you started it with `PORT=3077`). Without the variable the app falls back to `http://localhost:3000`.

**b. Build and install the development build (once, and again after native changes).** Start an emulator or connect the phone first, then:

```sh
pnpm --filter @fr/mobile android     # expo run:android: generates apps/mobile/android (git-ignored), builds with Gradle, installs, starts Metro
pnpm --filter @fr/mobile ios         # same for the iOS simulator (generates apps/mobile/ios, runs pod install)
```

The first Android build takes 5–15 minutes while Gradle downloads its dependencies; later builds are incremental. Rebuild after adding a native package, changing `app.json`, or changing icons or splash images (`pnpm exec expo prebuild -p android --clean` from `apps/mobile` regenerates the native project).

**c. Day to day, just start Metro** and open the already installed FirstReport app (or press `a` / `i` in the Metro terminal):

```sh
pnpm mobile                          # expo start
pnpm mobile --clear                  # after editing apps/mobile/.env, so the new URL is inlined
```

**Physical Android phone.** For USB, plug it in and accept the debugging prompt. For Wi‑Fi, pair once (Developer options → Wireless debugging → Pair device with pairing code, then `adb pair <ip:port>`); adb reconnects by itself after that. Each session, route the phone's `localhost` to the Mac:

```sh
adb devices                          # one line per device; if the phone shows twice, add -s <serial> to the commands below
adb reverse tcp:3000 tcp:3000        # API (use 3077 if the API runs on 3077)
adb reverse tcp:8081 tcp:8081        # Metro
```

The reverse rules disappear whenever the connection drops. "Couldn't load the news." on the phone usually means they need re-running.

A debug build runs JavaScript unoptimised, so judge scrolling smoothness on a release build: `pnpm exec expo run:android --variant release --device` from `apps/mobile`.

### 8. Run the tests and type checks

```sh
pnpm test                     # Vitest in every package, one at a time; DB tests use fr_test and truncate it; Gemini is mocked
pnpm typecheck                # tsc across all packages
```

Postgres must be up for `pnpm test`. The tests never touch the `fr` database or call the real Gemini API.

### Alternative: worker and API in Docker

To run the backend the way the VPS does, instead of steps 4–6:

```sh
docker compose up -d --build                           # postgres → migrate (one-off) → worker + api on :3000
docker compose run --rm migrate pnpm db:seed           # seed once
docker compose logs -f worker api
```

The containers read the same root `.env`, but compose points `DATABASE_URL` at the `postgres` service. Don't also run `pnpm worker:start` / `pnpm api:start` on the host at the same time (port 3000 clashes). The mobile app still runs from source as in step 7. Stop the services with `docker compose down`.

### Stopping and resetting

| Goal                                   | Command                                                                                    |
| :------------------------------------- | :----------------------------------------------------------------------------------------- |
| Stop worker, API, Metro                | Ctrl-C in their terminals                                                                  |
| Stop Postgres, keep data               | `docker compose down`                                                                    |
| Wipe the database completely           | `docker compose down -v`, then steps 3–5 again                                          |
| Keep articles, redo grouping and cards | `pnpm events:reset` (clears Events, Stories, summaries), then `pnpm worker:tick` twice |

### Troubleshooting

| Symptom                                                         | Cause and fix                                                                                                                                              |
| :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL is not set`                                     | No root `.env`. Run `cp .env.example .env`                                                                                                             |
| `ECONNREFUSED 127.0.0.1:5432`                                 | Postgres is not running. `docker compose up -d`, wait for healthy                                                                                        |
| `type "vector" does not exist`                                | Migrations not applied. `pnpm db:migrate`                                                                                                                |
| `GEMINI_API_KEY is not set: Gemini steps skipped`             | Add the key to the root `.env`                                                                                                                           |
| Ticks run but no Events get published                           | The first tick never publishes; run a second. Otherwise look for `DailyQuotaReached` or Gemini errors in the log, and for `failed` Events in the admin |
| Feed in the app is empty                                        | `curl localhost:3000/v1/feed` returns no items: published Events are older than 24 h. Run `pnpm worker:tick` twice                                     |
| "Couldn't load the news."                                       | Wrong `EXPO_PUBLIC_API_BASE_URL` for the device, missing `adb reverse`, or the API is down. Fix it, then `pnpm mobile --clear`                       |
| Changed `apps/mobile/.env` but the app still uses the old URL | The value is inlined at bundle time: restart Metro with `--clear`                                                                                        |
| `/admin` returns 404                                          | `ADMIN_USER` or `ADMIN_PASSWORD` is empty; set both and restart the API                                                                                |
| `EADDRINUSE :3000`                                            | Another process (or the Docker `api` service) is on 3000. Stop it or use `PORT=3077 pnpm api:start` and match the app's URL                            |
| `pnpm test` fails with `database "fr_test" does not exist`  | Create it (see step 3)                                                                                                                                     |
| Android build: `SDK location not found` / wrong Java          | Set `ANDROID_HOME` and `JAVA_HOME` (step 1) and open a new terminal                                                                                    |

## Running

| Command                                             | What it does                                                                                      |
| :-------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| `pnpm worker:tick --dry-run`                      | Fetch and parse feeds, write nothing, skip the Gemini steps                                       |
| `pnpm worker:tick`                                | Run one full tick now                                                                             |
| `pnpm worker:start`                               | Long-running worker: tick every 5 min, nightly at 02:30 IST, quiz at 07:00 IST                    |
| `pnpm api:start`                                  | API on port 3000: `/v1/*` and the admin at `/admin` (needs `ADMIN_USER`/`ADMIN_PASSWORD`) |
| `pnpm mobile`                                     | Expo dev server for the app (see "Mobile app" below)                                              |
| `pnpm worker:nightly`                             | Run the nightly job now (waits for a running tick)                                                |
| `pnpm worker:quiz`                                | Write today's quiz now if there is none (needs 5 qualifying stories across 3+ subjects from the last 24 h)                       |
| `pnpm label:pairs`                                | Label article pairs (same event?) → `data/labels.csv`                                          |
| `pnpm label:pairs --events`                       | Label Event pairs (same storyline?) → `data/story-labels.csv`                                  |
| `pnpm label:report [--events]`                    | Precision/recall per threshold, with suggested `EVENT_*` / `STORY_*` values                   |
| `pnpm cards:report [--n 30] [--from <report.md>]` | Generate cards for recent Events without saving them → `data/cards-<date>-v<prompt>.md`        |
| `pnpm tts:sample [--event <id>] [--voices a,b] [--rates 0.95,1] [--headline] [--lang hi --text file] [--gain 6]` | Read one card in several Chirp voices and speeds → `apps/api/tts-samples/` (to pick `TTS_VOICE` by ear) |
| `pnpm push:test '<ExponentPushToken[…]>' [breaking\|quiz]` | Send one sample push to one phone (ignores `PUSH_ENABLED`, writes no rows); take the token from `push_devices` after the phone allows notifications |
| `pnpm events:reset`                               | Dev only: clear Events, Stories and summaries so articles are reassigned                          |
| `pnpm test`                                       | Vitest for every package, one package at a time (they share the `fr_test` database)             |
| `pnpm typecheck`                                  | `tsc` across all packages                                                                       |
| `pnpm db:generate`                                | Generate a migration after editing `packages/db/src/schema.ts`                                  |
| `pnpm db:studio`                                  | Browse and edit the dev database in Drizzle Studio (https://local.drizzle.studio)                 |

Without `GEMINI_API_KEY`, a tick only ingests and skips every Gemini step.

## API and admin

Public, read-only, `Cache-Control: public, s-maxage=60`:

| Endpoint                                      | Returns                                                                                                                                                                                |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/feed?category=&cursor=&limit=20`   | Published cards, newest first with a small multi-source boost; `nextCursor` for the next page; `windowTotal` (the category's cards from the last 24 h, for the "all caught up" page) |
| `GET /v1/events/:id`                        | One card. A merged Event answers 301 to the Event it was merged into                                                                                                                   |
| `GET /v1/stories/:id/timeline`              | The Story's published Events, oldest first                                                                                                                                             |
| `GET /v1/stories/:id/summary?asOf=:eventId` | The story-so-far as of that Event, or 404                                                                                                                                              |
| `GET /v1/categories`, `GET /v1/config`    | Category labels; `{ showAiLabel, minAppVersion, tts, ads, updates }` (`tts`: whether read aloud is offered; `ads`: whether house ads are on; `updates`: the newest app version per store, once announced)                                                  |
| `GET /v1/ads`                               | House ads: `{ ads: [...] }`, active ads inside their date window with their image size; empty while `ADS_ENABLED` is off |
| `POST /v1/ads/stats`                        | `{ items: [{ adId, views, taps }] }` from the phone, added to today's totals; 204, `no-store`; no device or user id |
| `GET /v1/events/:id/audio`                  | Read aloud: `{ url }` of the card's MP3 in R2, voicing it first if no one has yet; 503 `no-store` when off, over the month's cap or on an error. Cards carry `audioUrl` once voiced. `?part=headline`: the headline alone, for driving mode |
| `GET /privacy`, `GET /terms`, `GET /contact` | Privacy policy (with `#delete-account`), terms of use and contact page, static HTML; contact `info@firstreport.news` |
| `GET /v1/explore`                           | Explore tab: `developing` (active Stories with 3+ Events updated in the last 72 h), `mostCovered` (today's Events by number of outlets, 2+), `topics` (entities in 2+ of today's Events) |
| `GET /v1/tour`                              | Quick tour: `{ card, timeline, summary }` for the newest Event of an active Story that has a story-so-far as of it (3+ Events in 72 h, else 2+ in 72 h, else 2+ in 7 days); 404 if none |
| `GET /v1/quiz/today`                        | Latest edition from today or yesterday (IST): `{ date, questions: [{ eventId, question, options, answerIndex, topic?, reviewTitle?, explanation? }] }`; 404 if none |
| `GET /v1/search?q=&limit=20`                | Full-text search (`events.search_doc`, GIN-indexed) over published cards from the last 30 days, best match first; 400 if `q` is under 2 characters |

Per user, `Cache-Control: private, no-store` (a separate Fastify plugin, so the public cache header never reaches them):

| Endpoint                     | Does                                                                                         |
| :--------------------------- | :------------------------------------------------------------------------------------------- |
| `POST /v1/auth/google`     | `{ idToken }` → `{ token, user }`; 401 for a token Google rejects, 503 while not configured |
| `GET /v1/me`               | The signed-in user (`Authorization: Bearer <token>`), or 401                                  |
| `POST /v1/auth/signout`    | Ends that session                                                                            |
| `DELETE /v1/account`       | Deletes the user, all its sessions, its saved stories and any uploaded photo                |
| `PATCH /v1/me`             | Edit profile: `{ name?, picture? }`; `name: null` goes back to the Google name, `picture` is `google` or `none` |
| `PUT /v1/me/avatar`        | `{ jpegBase64 }`: a square JPEG resized on the phone; 400 if not a JPEG, 413 if too large  |
| `GET /v1/avatars/:userId/:time.jpg` | An uploaded photo; public, `immutable` (the address changes with each upload)      |
| `GET /v1/saved`            | The user's saved stories, newest save first (a merged Event shows as its survivor)          |
| `POST /v1/saved`           | `{ items: [{ eventId, savedAt }] }` adds saves (one tap, or the phone's list at sign-in); answers with the full list |
| `DELETE /v1/saved/:eventId` | Unsaves                                                                                     |

The admin at `/admin` uses HTTP basic auth (`ADMIN_USER`/`ADMIN_PASSWORD`; it is off when they are unset). It has Events (hide, unhide, regenerate, flip contested, merge, move to Story), Stories (rename, merge), Sources (toggle) and a 30-day cost page with freshness tables. Regenerate and "make contested" queue a pg-boss `regen` job that the worker runs between ticks, so the API never calls Gemini. Forms are only accepted from the admin's own origin.

## Sign-in (optional)

Reading never needs an account. Signed-out readers see a sign-in sheet (it shows their saved stories, the one thing an account keeps today) after their 3rd, 5th and 7th card, then every 7th (`AUTH_PROMPT_AT`, `AUTH_PROMPT_EVERY` in `config.ts`). Each card counts once, across app opens, and the sheet only opens once the reader rests on a card and no other sheet is open, never on the first card after opening the app (it waits one card). The Account tab always offers Log in and Sign up (both run Google sign-in), and once signed in shows the profile, Edit profile (name and photo; the email stays Google's), Sign out and Delete account. A name or photo the reader sets is kept across sign-ins; Google's are only used until then.

**Not on iPhone yet** (2026-12-29): App Review guideline 4.8 asks for Sign in with Apple, or a login like it, beside Google, so `signInOffered` (`apps/mobile/src/auth/offered.ts`) hides the sheet, the Account header and the Saved screen's Log in there. Saved stories stay on the phone. Turn it on with Sign in with Apple, and update `/privacy`, which says sign-in is Android only.

Only Google is offered, through `@react-native-google-signin/google-signin` (wrapped in `apps/mobile/src/auth/google.ts`). The phone gets a Google ID token, `POST /v1/auth/google` checks it with `google-auth-library` and returns an opaque session token (only its sha256 is stored, in `sessions`). The app keeps the token in `expo-secure-store`.

To turn it on:

1. In the Google Cloud console (Google Auth Platform → Clients), create three OAuth clients:
   - **Web application**: the ID token's audience. Its ID goes in `GOOGLE_WEB_CLIENT_ID` (root `.env`, the API) and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`apps/mobile/.env` and `eas.json`). Its secret is not used.
   - **Android**: package `in.firstreport.app` plus a signing-key SHA-1. The app uses no Android ID; Google matches package + signature, so add **one Android client per key**: the local debug key (`cd apps/mobile/android && ./gradlew signingReport`), the EAS build key (`eas credentials -p android`) and Play's app-signing keys (Play Console → Protected with Play → App signing). Play has **three**, because quantum-ready signing is on: the previous key (Android 16 and older), the current classical key and the post-quantum key (Android 17 and newer). All three were added on 2026-12-29; add new ones if the signing key is ever changed. A missing one fails with `DEVELOPER_ERROR`.
   - **iOS**: bundle ID `in.firstreport.app`. Its ID goes in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`; its reversed ID (`com.googleusercontent.apps.…`) is the `iosUrlScheme` in `apps/mobile/app.json`.
2. The client IDs are public and already set (2026-12-14). While the consent screen is in "Testing", only its listed test users can sign in; publish it before the beta.
3. Rebuild the development build (step 7b, `npx expo prebuild --clean` first so the URL scheme reaches `Info.plist`) and restart Metro with `--clear`.

The terms and privacy links in the popup's fine print and the Privacy policy, Terms and Contact us rows on the Account page open the API's `/terms`, `/privacy` and `/contact` pages in the in-app browser (`LEGAL` in `apps/mobile/src/auth/copy.ts`). The popup's and Account page's words are in `COPY` in the same file.

## Quick tour

New readers get a three-step tour once, a moment after the first card shows: a spotlight on a real developing card points out Timeline, Story so far and the bookmark (`apps/mobile/app/tour.tsx`, `src/components/TourOverlay.tsx`, steps and words in `src/lib/tour.ts`). The reader can use the real control or press Next, and Skip is always in the header. The app fetches `/v1/tour` at launch, which also fills the timeline and summary caches and downloads the photo, and only opens the tour when all of that is already on the phone; otherwise it waits for the next launch. Account → About → Replay the tour runs it again. Bump `TOUR_VERSION` to show a changed tour to everyone once more.

## Saved stories

Every card has a bookmark at the end of its byline (age · outlet logos · bookmark), outside the tap areas that toggle the action bar. Saves are kept on the phone for everyone (`apps/mobile/src/saved.ts`, AsyncStorage), so saving works signed out and offline. Once signed in, the phone uploads what it has (`POST /v1/saved`) and from then on keeps in step with the account (`saved_events` table): changes not yet sent wait in `toAdd`/`toRemove` and go on the next tap, app start, sign-in or visit to the Saved screen. Signing out or deleting the account clears the phone's copy. At most `SAVED_MAX` (500); past it the oldest go. The list is under Account → Saved stories; press and hold a row to remove it.

## Read aloud

Each card has a speaker beside its bookmark. A tap reads the headline and the card text in an Indian-English voice: Google Cloud Text-to-Speech, **Chirp 3 HD** `en-IN` (the one service outside Gemini; it makes no text). The first tap anyone makes on a card voices it (`GET /v1/events/:id/audio`, about 1–2 s): the API writes the MP3 to Cloudflare R2 at `audio/<eventId>/<hash>.mp3` (cached for a year) and remembers its URL on the event, so every later play streams that file and no card is paid for twice. The hash covers the spoken text, voice, rate and pronunciations, so a rewritten card or a new voice gets a new file on its next tap and nothing needs purging. Hindi cards are read in the `hi-IN` Kore voice, slower and louder (`TTS_HINDI_*`), with every number in Hindi words (`apps/api/src/tts/hindiNumbers.ts`), under `?lang=hi`; both languages share one cap.

- **Sounding natural** (`apps/api/src/tts/speech.ts`): the text is rewritten the way an Indian newsreader says it: "₹500 crore" → "500 crore rupees", "%" → "per cent", "km" → "kilometres", "vs" → "versus", "Dec 3" → "December 3", and acronyms in `TTS_SPELLED_ACRONYMS` letter by letter ("C B I"); a pause follows the headline. `TTS_PRONUNCIATIONS` takes IPA fixes for words the voice gets wrong.
- **Choosing the voice:** `pnpm tts:sample` reads one real card in six en-IN voices at three speeds; listen and set `TTS_VOICE` and `TTS_SPEAKING_RATE` in `config.ts`.
- **Cost:** calls are logged in `tts_calls` (not `llm_calls`, so the Gemini budget brake never counts them) and stop at `MODE_LIMITS.ttsChars` over any 31 days: 900k characters in production and 50k in testing mode, together under Chirp's free 1M a month. Characters are taken before each call, so nothing can slip past. At the cap new cards answer 503 and hide their speaker until older days drop out of the window. The admin cost page shows the usage. Whole cards stop a quarter (`TTS_HEADLINE_RESERVE_SHARE`) below the cap; the rest is kept for driving mode's headline clips.
- **Switches:** read aloud is off while `GOOGLE_TTS_CREDENTIALS` or any `R2_*` value is unset (or the key is not a valid service account, which the API logs as `read aloud off:`); `TTS_ENABLED=false` turns it off with the keys in place. `/v1/config.tts` tells the app.
- **In the app** (`src/readAloud.ts`, `src/components/SpeakerButton.tsx`): one player for the whole app; reading stops when the card is swiped away, under a sheet, on another tab or screen, or when the app goes to the background. It plays with the ringer on silent and lowers other apps' sound. Hidden in the tour. `expo-audio` is a native module: rebuild the development build after pulling this.
- **Driving mode** (`app/drive.tsx`, `src/listen.ts`): the car button on the home screen reads the past day's headlines, or the full stories, one after another, also behind other apps and with the screen locked. It uses headline clips (`?part=headline`) and downloads a few ahead. Background audio is a native setting, so it needs a new build, not just a new bundle; on Google Play, declare the media-playback foreground service when uploading it.

To turn it on:

1. Google Cloud: in the project that bills Gemini, enable the **Cloud Text-to-Speech API**, create a service account (no roles needed) with a **JSON key**, and put the key in `.env` as `GOOGLE_TTS_CREDENTIALS=$(base64 -i tts-key.json | tr -d '\n')`. Chirp refuses API keys, the Gemini key included. Add a budget alert (e.g. $5). If key creation is blocked by the organisation policy `iam.disableServiceAccountKeyCreation` (on by default for organisations made since May 2024), exempt this project.
2. Cloudflare R2: create a bucket (`R2_BUCKET`), attach a custom domain to it (`R2_PUBLIC_BASE_URL`, e.g. `https://audio.firstreport.news`; `r2.dev` is rate-limited), and create an R2 API token with Object Read & Write on that bucket (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`; the account ID is `R2_ACCOUNT_ID`).
3. Add a Cloudflare rate-limit rule on `/v1/events/*/audio`, so a scraper can't spend the month's characters.

## Notifications

Three kinds, all off-able in the app (Account → Preferences → Notifications):

| Kind | Sent by | When |
| :-- | :-- | :-- |
| Breaking news | the worker, tick step 13 | a card reaches `BREAKING_MIN_OUTLETS` (2) outlets within 3 hours of its first report; at most 10 a day, 90 min apart (20 min for a big story, `BREAKING_MAJOR_OUTLETS` (4)+ outlets), one per Story in 6 h, never 22:00–07:00 IST |
| Daily quiz | the worker's quiz job | right after the 07:00 IST quiz is written |
| Streak reminder | **the phone** (local notification) | 20:30 IST, only with a streak of 2+ that today has not counted for yet |

Delivery goes through the **Expo Push Service** (`expo-server-sdk` in the worker), which hands Android pushes to Firebase Cloud Messaging (FCM V1) and iOS pushes to Apple (APNs). The app has no Firebase SDK: only `google-services.json`, which is public config. The server stores a push token per phone and its breaking/quiz choices (`push_devices`, linked to the account while signed in); the streak never leaves the phone. Every push is logged once in `push_sends` (so the same card or quiz day is never sent twice), and receipts are checked 15 min later, deleting phones that uninstalled the app. Admin: **Send as breaking** and **Never push** on the event page; push totals and device counts on the cost page.

In the app: the permission is asked only after a soft ask (a sheet after 10 cards in a visit, on a later day than the first launch, never in a visit that showed the sign-in sheet, at most twice, 3 days apart), or from a quiet row on the quiz result and the "all caught up" page. A breaking push that arrives while the app is open shows as an in-app banner. Design: [`packages/designs/notifications`](packages/designs/notifications).

To set it up (one time):

1. **Expo:** `cd apps/mobile && eas init` (already done: `extra.eas.projectId` and `owner` in `app.json`). On expo.dev → Account settings → Access tokens, create a token, turn on **Enhanced security for push notifications**, and put it in the server `.env` as `EXPO_ACCESS_TOKEN`.
2. **Firebase (Android):** a Firebase project with the Android app `in.firstreport.app` (Analytics off); `apps/mobile/google-services.json` comes from it. Project settings → Service accounts → Generate new private key, then upload it with `eas credentials -p android` → Google Service Account → FCM V1. Keep that key out of the repo (`*firebase-adminsdk*.json` is git-ignored); EAS keeps its copy. Do not upload a keystore to EAS: the Google sign-in Android client is tied to the signing key's SHA-1.
3. **Apple (iOS):** `eas credentials -p ios` → Push Notifications → set up or reuse an APNs key. Register test iPhones with `eas device:create`.
4. **Rebuild** (expo-notifications is a native module): `npx expo prebuild --clean`, then `npx expo run:android` or a new EAS build. For a local release APK, delete the old bundle first (`rm -rf android/app/build/generated/assets/react/release android/app/build/intermediates/assets/release`). Test opening from a killed app on a release build. Remote push does not work in Expo Go on Android.
5. **Server:** `PUSH_ENABLED=true` and `EXPO_ACCESS_TOKEN=…` in `.env`, `pnpm db:migrate`, restart the worker and API. Without `PUSH_ENABLED=true` nothing is pushed (phones still register), so a dev server never pushes testers by accident.
6. **Test pushes from a terminal** (hidden admin endpoint; the worker must be running, `PUSH_ENABLED` is not needed):

   ```sh
   # one phone; kind: breaking (a real card), quiz, streak or custom
   curl -u "$ADMIN_USER:$ADMIN_PASSWORD" -H 'content-type: application/json' \
     -d '{"kind":"breaking","token":"ExponentPushToken[…]"}' https://<api-host>/admin/api/push-test
   # every registered phone, your own text, opening the quiz
   curl -u "$ADMIN_USER:$ADMIN_PASSWORD" -H 'content-type: application/json' \
     -d '{"kind":"custom","all":true,"title":"Hello","body":"Test push","url":"/quiz"}' https://<api-host>/admin/api/push-test
   ```

   It answers with how many pushes Expo accepted and any errors (`DeviceNotRegistered`, `InvalidCredentials`, …). Accepted means Expo took it, not that the phone showed it.
7. **Check:** allow notifications in the app, copy its token from `push_devices` (newest `last_seen_at`), and run `pnpm push:test '<token>'`.

Later: images in iOS notifications (needs a Notification Service Extension), followed-story pushes (v1.1).

## Local news

Every card is tagged with the city or state it happens in, in the same Gemini call that writes it. Readers pick a place (or tap "Use my location") and get a tab for it, with its cards moved up in Top stories. The list of places is `packages/shared/src/places.ts`; the city and state feeds are `localRssUrls` in `packages/db/src/seed.ts`.

- To turn it on for a server: `pnpm db:migrate`, `pnpm db:seed` (with the flags you normally use), then restart the worker and API. The first tick in production mode is long, because it reads a day of articles from every new feed. The app needs a new native build.
- Cards marked "local only" show just to readers of that state, and are never pushed automatically. The admin's Event page shows the mark, and Regenerate redoes it. `pnpm cards:report` lists places for review.

## Hindi

Set `TRANSLATE_LANGUAGES=hi` and restart the worker and API. The worker then translates each new card once (checked by code and by a second Gemini call, at most $0.10 a day, let out evenly over the day), the API serves it with `?lang=hi`, and the app offers the choice at first launch and under Account → Language. Cards without a good translation are shown in English. Unset it to turn everything off. Review quality with `pnpm translate:report --n 30`; correct a name's spelling at `/admin/names`.

The rest is written by an hourly Claude scheduled task (claude.ai/code/routines), which calls `POST /agent/*` with `TRANSLATE_AGENT_KEY`. It uses the Claude plan's limits, not API money, and also has the top headlines voiced ahead, at most 10,000 characters a day. Pause it there, or unset the key and restart the API, to turn it off.

Optional free fallback: enable the Cloud Translation API in Google Cloud, create an API key restricted to it, and set `GOOGLE_TRANSLATE_API_KEY` for the worker on one server only. Google Translate then takes over cards when Gemini's share of the day is used, and stops at 15,500 characters a day, so it stays inside the free 500,000 a month (shared with anything else on the same billing account that uses the API). As a second guard, set the API's characters-per-day quota to 15,500 in Google Cloud. The cost page shows the characters used.

## House ads

Taxila's own ads, shown as cards in the Today feed (off unless `ADS_ENABLED=true`). An ad follows card 6, then one every 10 cards, at most 3 a visit and 6 a day (IST); never on a reader's first day, never next to the "all caught up" page, and never over a sign-in or notifications sheet. Slots are placed only beyond the pages already mounted, so nothing moves under the reader (`apps/mobile/src/lib/ads.ts`). The card (`AdCard`) is built like a news card: the creative edge to edge where the photo goes, kept at its own shape, then "Sponsored · Taxila Business School", our own headline (≤ 8 words) and one line of text (≤ 20 words), and the action pill with one filled button (opens the link in the in-app browser) and an optional Call. Square or 4:5 portrait (1080×1350) creatives look best.

Manage them at `/admin/ads`: upload the image (JPEG, PNG or WebP up to 1.5 MB, stored in R2 at `ads/<id>/<hash>.<ext>`), write the text with a live preview, set a date window (India time) and a weight (with several ads, weight 2 shows twice as often), pause or activate. The list shows views, taps and tap rate for 7 and 30 days. The phone counts a view after 1 s on the ad and sends plain daily totals (`ad_stats`), nothing per device or user. To turn it on: `pnpm db:migrate`, `ADS_ENABLED=true`, restart the API, add an ad and tick Active. In the Play Console, answer **Contains ads: Yes**.

## App updates

Readers on an older version are told about a new one: a dot on You, a panel in Account, and a "What's new" sheet at most twice per version (design in `packages/designs/app-updates`). For each release:

1. Raise `version` in `apps/mobile/app.json` (three numbers, like `1.1.0`) and build. The app compares this number, so a release that keeps the old one is never announced to anyone.
2. Wait until the store offers it to everyone.
3. At `/admin/updates`, enter the version and up to 5 lines on what is new ("Fix:" at the start lists a line under Fixed; Hindi is optional), tick "Tell readers about it" and save.

"Oldest version allowed" stops anyone below it from reading until they update. Leave it empty unless an old version is broken or unsafe. For testers who have no store listing yet, put the build's download link in "Store page".

## Mobile app

The app reads the public `/v1` API, plus the sign-in routes above, and holds no secrets. How to point it at the API, build it and run it on an emulator or phone is in [Run it locally](#run-it-locally), step 7.

App icons and splash logos live in `apps/mobile/assets/images`. `scripts/build-icons.py` makes the icons from `assets/first-icon-red.png` (the white "First" on red, 2026-12-28): iOS light, dark and tinted, the Android adaptive icon with a monochrome layer for themed icons, and the 512 px Play Store icon (`assets/store/play-icon.png`). `scripts/build-logos.py` makes, from the same artwork, the light and dark splash logos with the "News in 60 words" tagline, the logo without it for the share picture and quiz cover, the FirstReport name for the home screen, and the notification icon (the F alone); "Report" and the tagline are set in Figtree (`scripts/fonts`). The command is in each script's header. Android 12+ shows the splash logo inside a 192dp circle, so it is 184dp wide there and 260dp on iOS; `src/components/LaunchDash.tsx` redraws it at the same widths, so change both together. After changing them, regenerate the native project: `npx expo prebuild -p android --clean`.

The UI follows the home redesign in [`packages/designs/home-redesign`](packages/designs/home-redesign) (open `index.html`: the audit of the old screen, the principles, and dark and light mockups). Its colours, type sizes and spacing are copied into `src/theme/tokens.ts`. The headline font is a static cut of Newsreader at optical size 26 (`assets/fonts`), because the Google Fonts package only ships optical size 16; Story so far uses Newsreader 400 from `@expo-google-fonts/newsreader`, and everything else uses the phone's own font. The daily quiz follows [`packages/designs/daily-quiz`](packages/designs/daily-quiz) (cover, question with explanation, review and share). The splash colours in `app.json` match the page colours; they take effect after `npx expo prebuild --clean`.

## Deploy (VPS)

The `Dockerfile` builds one image for every app; `docker-compose.yml` picks the command. Running `docker compose up -d` starts Postgres, runs database migrations, and launches both worker and API services.

```sh
cp .env.example .env          # GEMINI_API_KEY, APP_MODE, ADMIN_USER/ADMIN_PASSWORD
docker compose up -d --build   # postgres → migrate (one-off) → worker + api (:3000)
docker compose run --rm migrate pnpm db:seed --all-feeds
docker compose logs -f worker api
```

Postgres listens on `127.0.0.1:5432` only. Compose overrides `DATABASE_URL` to point at the `postgres` service.

On the company server, root's cron runs `~/backups/firstreport-backup.sh` at 22:30 UTC (04:00 IST): a `pg_dump` checked with `pg_restore --list`, one file per weekday (`~/backups/fr-Mon.dump` …), results in `~/backups/backup.log`. To restore into an empty database: `docker compose exec -T postgres pg_restore -U fr -d fr --no-owner --exit-on-error < ~/backups/fr-Mon.dump`. The copies are on the same server; the off-site copy to R2 is still M7.

## How a tick works

The worker ticks every 5 minutes.

1. **Ingest:** conditional GET on every active feed, filtering, URL normalisation, Readability extraction when the RSS text is under 60 words, and a content hash. Unique constraints drop repeats. A batched Gemini headline triage then drops soft news before anything is embedded, and keeps major film news only up to `FILM_DAILY_MAX` a day.
2. **Embed:** `title + lede` with `gemini-embedding-2` (768 dimensions, normalised), then fold same-source near-duplicates (≥ 0.97) into the older article.
3. **Assign:** one article at a time, against Event centroids from the last 72 h. ≥ 0.94 joins, 0.86–0.94 asks Gemini, anything lower starts a new Event.
4. **Cards:** Events get a card once they have settled 10 minutes, or at once when 2 outlets cover them, from `gemini-3.1-flash-lite`, which is validated in code. Valid cards are published; one failed retry marks the Event `failed`.
5. **Stories → summaries → material-change rewrites:** at most 3 rewrites per Event, only within 24 h.

The budget brake skips rewrites above $1.50/day and pauses card writing above $3.00/day. Every Gemini call is logged to `llm_calls` with its cost at paid prices.

## Testing and production mode

`APP_MODE` decides how much Gemini may spend. Anything but `production` is **testing**, the mode for every server before launch (about ₹20–30 a day). The limits are in `MODE_LIMITS` in `packages/shared/src/config.ts`:

- Every Gemini call is refused once today's (IST) estimated spend reaches $0.25 (`dailySpendStopUsd`); the tick picks up again after midnight IST.
- Flash-Lite stops at 200 requests a day, embeddings at 150.
- Ingestion is capped at 80 new articles a day and 6 an hour; at most 5 cards per tick.
- The headline triage batches 20 headlines or waits 15 minutes.
- No material-change rewrites.

`APP_MODE=production` removes all of these; only the budget brake ($1.50 soft, $3.00 hard) remains. To switch on the VPS, edit `APP_MODE` in `.env`, then `docker compose --profile app up -d worker api`. The worker logs the mode when it starts and on every tick, and the admin cost page shows it.

`cost_usd` is an estimate (embedding tokens are guessed from text length). After a day in testing mode, compare the cost page's total with the Google Cloud bill for the same day, and lower `dailySpendStopUsd` if the bill is higher.

## Perspectives (paused)

Left/right perspectives are off unless `PERSPECTIVES_ENABLED=true`, read by the worker and the API. While it is off:

- The card prompt is the facts-only v3: Gemini's schema has no `contested`, `contested_reason`, `left` or `right`, so it writes none. New cards store those columns as null.
- The API leaves `contested`/`left`/`right` out of every card (even cards stored with them) and `showAiLabel`/`perspectives` out of `/v1/config`.
- The admin shows no perspective texts or flip button, and `flip-contested` answers 404. A queued flip job is dropped.
- The app needs no change: a card without `contested: true` is plain text with no tabs, labels or swipe.

Turning it on brings back prompt v2 and everything above, with no app release. Old cards keep their stored perspectives; cards written while it was off have none until they are regenerated.

## Configuration

All tunables are in [`packages/shared/src/config.ts`](packages/shared/src/config.ts). Environment variables are listed in [`.env.example`](.env.example). `R2_*`, `ALERT_WEBHOOK_URL` and `SENTRY_DSN` are not used yet. They arrive with M7. `EXPO_PUBLIC_API_BASE_URL` belongs in `apps/mobile/.env`.
