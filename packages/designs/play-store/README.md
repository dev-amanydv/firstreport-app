# Google Play listing images

Redesigned 2026-12-29 around rendered phones and real app screens. Upload these in Play Console → Grow users → Store presence → Main store listing → Graphics.

| File | Play slot | Alt text (Play's limit is 140 characters) |
| :---- | :---- | :---- |
| `../../../apps/mobile/assets/store/play-icon.png` | App icon, 512 × 512 | |
| `feature-graphic.png` | Feature graphic, 1024 × 500 | News cards about a rocket launch, a bullet train and a metro, beside the words "The whole story, not just the headline". |
| `screenshots/1-news-in-60-words.png` | Phone screenshot 1 | A news card with a picture, a headline, its sources and a summary of up to 60 words. |
| `screenshots/2-timeline.png` | Phone screenshot 2 | A phone showing one story's Timeline: four dated updates, the current one marked in red, beside a clock. |
| `screenshots/3-story-so-far.png` | Phone screenshot 3 | A phone whose Story so far sheet sums up a railway project in date order, beside a page icon. |
| `screenshots/4-local-news.png` | Phone screenshot 4 | The Mumbai tab with a local story about a metro train and a large red map pin. |
| `screenshots/5-english-hindi.png` | Phone screenshot 5 | The letters A and अ above a phone showing a news card in Hindi about renewable energy. |
| `screenshots/6-driving-mode.png` | Phone screenshot 6 | Driving mode reading a headline aloud, with large pause, previous and next buttons. |
| `screenshots/7-daily-quiz.png` | Phone screenshot 7 | A daily quiz question with the correct answer marked and explained. |
| `screenshots/8-explore.png` | Phone screenshot 8 | The Explore screen with news cards about a train, a metro and a rocket launch floating in front. |

## The design

Studied first: the Play listings of Zomato, Claude, LinkedIn, Spotify, CRED, Revolut, Headspace, Notion, Airbnb, Duolingo, Blinkit and Inshorts. They share four things: one strong colour per panel, a large realistic phone cut by the edge, one piece of the interface lifted out and enlarged, and one object that carries the idea.

So each panel here is one set: one colour, one phone, one object (speed lines from the logo, a clock, a page, a map pin, A and अ, light trails, a tick), and on most a piece of the app lifted off the screen. The Timeline and Story so far stay whole inside the phone (the developer's choice, 2026-12-29). Headlines are Newsreader, left-aligned, the same size throughout.

## Rules they follow

From Google's [preview asset guidelines](https://support.google.com/googleplay/android-developer/answer/9866151), [metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842) and [intellectual property policy](https://support.google.com/googleplay/android-developer/answer/9888072), read on 2026-12-28.

- Feature graphic: no phone, no logo (it appears beside the icon), no outlet names, words and main card clear of the edges, no pure white, black or dark grey background.
- Screenshots: 1080 × 1920 (9:16) and at least four, which Play needs before it can recommend the app; the app's own screens; taglines well under 20% of the picture; a clean status bar.
- No ranking, price, award or "download now" wording. Avoid "New", "Top", "Best" and "Free" in any new tagline.
- **Never use outlets' photos or logos here.** Showing them in the app with credit does not cover advertising. The pictures are our own renders (`source/art.js`), and outlets show as initials.
- **The phone is a neutral Android phone** (2026-12-29, the developer's choice; it was an iPhone first), our own model with no brand or logo, shaped to the captures' own 1080 × 2408 screen. Google advises against showing devices but does not forbid it.

## What is real in the screens

The screens were captured on 2026-12-28 from the Android app on a Samsung phone, against a read-only stand-in for the live API: real published cards, timelines, summaries and quiz. Changed since: our pictures in place of the photos, some cards' "minutes ago" made recent, a redrawn status bar and camera, and the part of the screen a lifted piece came from cleared so nothing appears twice.

## Rebuild

```bash
node packages/designs/play-store/source/build.mjs
```

About 12 minutes on an M1. For one panel, quickly: `build.mjs --draft 3`. Needs Google Chrome and ffmpeg.

- `source/scenes.js`: taglines, colours, layout and lighting of each image.
- `source/tracer.js`: the path tracer (WebGL2) that renders them: real light, shadows and reflections, no 3D software needed.
- `source/art.js`: the four news pictures; `build.mjs --art rocket` re-renders one into `source/art`.
- `source/screens`: the captures (1080 × 2408, top 68 px plain). `node source/check.mjs` checks the results against the rules above.
- `build.mjs --app-store` builds the [App Store set](../app-store/README.md) with the same renderer.
- Fonts: Newsreader and Noto Serif Devanagari, both under the SIL Open Font Licence.
