# Google Play listing images

Made 2026-12-28 from the real Android app. Upload these in Play Console → Grow users → Store presence → Main store listing → Graphics.

| File | Play slot | Alt text (Play's limit is 140 characters) |
| :---- | :---- | :---- |
| `../../../apps/mobile/assets/store/play-icon.png` | App icon, 512 × 512 | |
| `feature-graphic.png` | Feature graphic, 1024 × 500 | News cards about a rocket launch, a bullet train and a metro, beside the words "The whole story, not just the headline". |
| `screenshots/1-news-in-60-words.png` | Phone screenshot 1 | A news card with a picture, a headline, its sources and a summary of up to 60 words. |
| `screenshots/2-timeline.png` | Phone screenshot 2 | The Timeline sheet listing four dated updates on one story, with the current one marked. |
| `screenshots/3-story-so-far.png` | Phone screenshot 3 | The Story so far sheet summing up a railway project in date order. |
| `screenshots/4-local-news.png` | Phone screenshot 4 | The Mumbai tab showing a local news card about a metro train. |
| `screenshots/5-english-hindi.png` | Phone screenshot 5 | A news card in Hindi about renewable energy, with a button to read it in English. |
| `screenshots/6-driving-mode.png` | Phone screenshot 6 | Driving mode reading a headline aloud, with large pause, previous and next buttons. |
| `screenshots/7-daily-quiz.png` | Phone screenshot 7 | A daily quiz question with the correct answer marked and explained. |
| `screenshots/8-explore.png` | Phone screenshot 8 | The Explore screen with search, the daily quiz, trending topics and developing stories. |

## Rules they follow

From Google's [preview asset guidelines](https://support.google.com/googleplay/android-developer/answer/9866151), [metadata policy](https://support.google.com/googleplay/android-developer/answer/9898842) and [intellectual property policy](https://support.google.com/googleplay/android-developer/answer/9888072), read on 2026-12-28.

- Feature graphic: no phone, no logo (it appears beside the icon), no outlet names, words and main card clear of the edges, no pure white, black or dark grey background.
- Screenshots: 1080 × 1920 (9:16) and at least four, which Play needs before it can recommend the app; captured from the app; taglines well under 20% of the picture; a clean status bar.
- No ranking, price, award or "download now" wording. Avoid "New", "Top", "Best" and "Free" in any new tagline.
- **Never use outlets' photos or logos here.** Showing them in the app with credit does not cover advertising. The pictures are our own drawings (`source/art`), and outlets show as initials, the app's own fallback when a logo does not load.

## How the screens were captured

A second copy of the app (its own package id) ran on a Samsung phone against a read-only stand-in for the live API: real published cards, timelines, summaries and quiz, with our drawings in place of the photos and no logos. Some cards' "minutes ago" were made recent. The status bar was redrawn and Samsung's edge handle removed. Nothing else in the screens was edited.

## Rebuild

```bash
node packages/designs/play-store/source/build.mjs
```

It needs Google Chrome and ffmpeg. Taglines and colours are in `PANELS`; replace a file in `source/screens` to change a screen (1080 × 2408, top 68 px plain). `source/art/draw.mjs` writes the drawings as HTML pages into the current folder. Fonts: Newsreader and Noto Serif Devanagari, both under the SIL Open Font Licence.
