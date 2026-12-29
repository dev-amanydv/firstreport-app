# App Store listing images

Made 2026-12-29, the App Store counterpart of the [Google Play set](../play-store/README.md): the same eight ideas, headlines, colours and light, rebuilt for Apple's size and rules with screens from the iPhone app.

Upload in App Store Connect → the app → the iOS version → Previews and Screenshots → iPhone 6.9-inch display, in number order. The first one to three show in search results. App Store Connect scales this size down for smaller iPhones. App Store screenshots have no alt text field.

| File | Shows |
| :---- | :---- |
| `screenshots/1-news-in-60-words.png` | A news card with its picture, headline, sources and summary |
| `screenshots/2-timeline.png` | One story's Timeline, five dated updates |
| `screenshots/3-story-so-far.png` | The Story so far sheet |
| `screenshots/4-local-news.png` | The Mumbai tab |
| `screenshots/5-english-hindi.png` | A card in Hindi |
| `screenshots/6-driving-mode.png` | Driving mode reading a headline |
| `screenshots/7-daily-quiz.png` | A quiz question, answered |
| `screenshots/8-explore.png` | Explore, with a developing story and the day's most covered |

## The design

Studied first: the App Store listings of Claude, Spotify, Airbnb, Headspace, CRED, Zomato, LinkedIn, Duolingo, Notion, Inshorts, Particle and SmartNews. Claude, Spotify, Airbnb and Headspace mostly leave the phone out and show the app's screen itself, large, on one strong colour, with a short headline and one piece lifted off it.

This set does the same, and Apple's rules point the same way: an Android phone may not appear, and Apple's own phones may be shown only with its official frames, flat and unaltered, never drawn or tilted. So the screen floats as a sheet with real light and shadow, with no phone, buttons or camera around it. The Timeline and Story so far stay whole on the screen, as in the Play set (the developer's choice).

## Rules they follow

Read on 2026-12-29: [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), [review guidelines 2.3](https://developer.apple.com/app-store/review/guidelines/), [marketing guidelines](https://developer.apple.com/app-store/marketing/guidelines/) and [product page advice](https://developer.apple.com/app-store/product-page/).

- 1320 × 2868, PNG without transparency, up to ten.
- 2.3.3: the app in use, not only a title or splash screen. Text and overlays are allowed.
- 2.3.7: no prices or unrelated terms. 2.3.9: only material we have the rights to, and no real person's account details.
- 2.3.10: no names, icons or pictures of other phone platforms. Never reuse the Play images here.
- **Never use outlets' photos or logos.** The pictures are our own renders and outlets show as initials.
- From April 2027 Apple also asks for iPhone Duo screenshots from apps built with the iOS 27.1 SDK or later.

## What is real in the screens

Captured on 2026-12-29 from a Release build in the iPhone 18 Pro simulator, against a read-only stand-in for the live API: real published cards, timelines, summary and translation. Changed: our pictures in place of the photos, some cards' "minutes ago" made recent, the quiz question is the one from 28 December, and the status bar is the simulator's clean one at 9:41 (its captures leave the camera cut-out empty). Text is cleared where a lifted piece came from or would half cover it, and a line cut in half at the end of the Story so far screen is removed.

## Rebuild

```bash
node packages/designs/play-store/source/build.mjs --app-store
```

Uses the Play set's renderer, fonts and pictures. For one panel, quickly: add `--draft 3`. `source/scenes.js` holds the headlines, colours and layout, `source/screens` the captures (1206 × 2622), and `node packages/designs/app-store/source/check.mjs` checks the results.
