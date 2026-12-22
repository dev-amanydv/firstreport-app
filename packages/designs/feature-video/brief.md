# FirstReport — Feature video brief: Timeline & Story so far

A 20–30 second motion graphic introducing the Timeline and Story so far features. Everything here comes from the app as it's built today (18 December 2026). The screenshots are from the real iOS app reading the production server. Hand this file and the `assets/` folder to whoever makes the video.

---

## 1. Product

| | |
|---|---|
| **Name** | FirstReport |
| **Line for this video** | The whole story, not just the headline. |
| **What it is** | A mobile news app for India. Each news event is one full-screen card: a photo, a headline of at most 12 words and a summary of at most 60 words. Swipe up for the next story. |
| **How the cards are made** | Every 5 minutes the app reads 15–25 Indian English-language outlets, groups reports of the same event into one card, and writes a short, facts-only summary. Each card names its outlets and links to the original articles. |
| **Coverage** | Hard news only: politics, courts, crime, economy, world, major sports results. No gossip, reviews or lifestyle. |
| **Categories** | Top stories, National, Business, Technology, Sports, Entertainment, World |
| **Other features** (not the focus) | Explore (search, trending topics, developing stories), saved stories, read aloud, a daily 5-question quiz, a reading streak, light and dark mode |
| **Price / account** | Free. Reading never needs an account; Google sign-in is optional. |
| **Language** | English (Indian English) |

## 2. Target audience

- Indian readers aged roughly 18–40 who read news on their phone in short bursts: commutes, breaks, before bed.
- People who see a headline mid-way through a story and don't know what came before it.
- Students preparing for competitive exams and interviews, who need to know how a story developed.
- People tired of long articles and clickbait who want the facts in under a minute.

## 3. The problem

News arrives in pieces. A trade deal takes weeks: talks, a duty concession, a target date, then the deal itself. A reader who sees only today's card is lost:
- **"What happened before this?"** Short-news apps show one update at a time, with no way back to earlier ones.
- **"I don't have time to read 10 articles to catch up."** Catching up means searching and reading several long articles from different days.

## 4. The feature: Timeline & Story so far

FirstReport links related cards into one **story** automatically. When a story has more than one update, every card in it gets two extra tools.

### Timeline
- A dark (ink) button at the bottom of the card reads **"Timeline · 4"**. The number is how many updates the story has. It's the app's main button.
- Tapping it opens a sheet with every update in order, oldest first, along a thin vertical line, each with its time, day and headline.
- The card you're on is highlighted with a vermilion dot and a small label: **"YOU'RE READING"**.
- Tap any earlier update to open that card.

### Story so far
- The second tab of the same sheet (and the list icon next to the Timeline button).
- A short summary of everything that has happened in the story, in date order, **up to the card you're reading**, headed "As of 17 Dec, 11:20 pm". Opening an older card gives the summary as it stood then, so nothing later is given away.
- Set in the serif reading font (Newsreader) for a calm, editorial feel.
- It updates by itself whenever the story gets a new development.

### Supporting details
- Above the headline, a small line names the story: **"India Canada Trade Deal · Ongoing"** ("Ongoing" for the first 24 hours of an update).
- Explore has a **Developing stories** rail ("3 updates · 17 h ago"); a tap opens a Story screen with the story so far and the full timeline.
- Timeline and Story so far appear only when a story has 2 or more updates.
- The in-app tour's own copy (use it or adapt it):
  - **"See how it unfolded"**: "Tap Timeline for every update on this story, in order."
  - **"Catch up in seconds"**: "Story so far sums up everything that has happened."

### Benefits, one line each
- **Never start a story in the middle.**
- **Every update, in order, one tap away.**
- **Catch up in seconds, not 10 articles.**

## 5. Assets (`assets/`)

All screenshots are 1206 × 2622 (iPhone, native resolution), with the status bar set to 9:41, full battery and Wi-Fi.

| Folder | What's in it |
|---|---|
| `brand/` | Logo lockups **without a tagline** (transparent, light and dark), the mark alone, 4K logo end cards on paper and ink, and the app icons |
| `screenshots/light/` | 13 shots, in story order (list below) |
| `screenshots/dark/` | Bullet-train card, timeline and story so far, in dark mode |
| `framed/` | The same 16 screenshots inside a plain phone outline, transparent background, ready to drop in |
| `cutouts/` | Transparent pieces to animate one by one: the Timeline button (·3, ·4), the full action pill, two cards, three timeline sheets, two Story so far sheets, and the "You're reading" row |
| `fonts/` | Newsreader (free, OFL) as used in the app; see the README there |
| `recordings-reference-low-fps/` | Screen recordings of each flow. **Timing reference only**: the headless simulator captured just a few frames, so the motion is choppy (see §9) |

### Screenshot list (light)

| File | Shows |
|---|---|
| `01-card-bullet-train` | Card: "Mumbai Ahmedabad Bullet Train · Ongoing", Timeline · 3 (Hindustan Times photo) |
| `02-timeline-bullet-train` | Timeline sheet: 31 Oct → 20 Nov → yesterday, "YOU'RE READING" |
| `03-story-so-far-bullet-train` | Story so far, "As of 17 Dec, 11:20 pm" |
| `04-earlier-update-opened` | The 31 Oct update opened from the timeline |
| `05-card-india-canada` | Card: "India Canada Trade Deal · Ongoing", Timeline · 4, **no outlet photo** (the app's "Business" placeholder) |
| `06-timeline-india-canada` | Timeline: 4 updates, 13 Dec → yesterday |
| `07-story-so-far-india-canada` | Story so far for the trade deal |
| `08-card-tata-sons` | Card: "Tata Sons Listing · Ongoing", Timeline · 10 (**reference only**: real people and the Tata logo) |
| `09-timeline-tata-sons-top` | A 10-update timeline, top |
| `10-timeline-tata-sons-you-are-reading` | The same, scrolled to "YOU'RE READING" |
| `11-explore-developing-stories` | Explore with the Developing stories rail |
| `12-story-screen-bullet-train` | Story screen: story so far at the top |
| `13-story-screen-timeline` | Story screen: the timeline below it |

**Recommended hero story: India–Canada trade deal** (`05`–`07`). It has 4 clear steps, no politicians in the headlines, and no outlet photo, so there's nothing to clear. The bullet train (`01`–`04`) looks better with its photo, but that photo belongs to Hindustan Times (see §10).

## 6. Suggested video (25 seconds, vertical 9:16, 1080 × 1920)

| Time | Visual | On-screen text | Assets |
|---|---|---|---|
| 0–3 s | Paper background. The India–Canada card floats in, slightly tilted; a small "?" pulses beside the headline. | "Joined the story late?" | `cutouts/card-india-canada.png` |
| 3–6 s | Three earlier headlines drift past as loose paper strips, out of order. | "News comes in pieces." | Headline text from `06` |
| 6–8 s | Zoom to the ink **Timeline · 4** button; it gives a small press. | "Introducing Timeline" | `cutouts/timeline-button-4.png` |
| 8–14 s | The timeline sheet slides up. The four rows land one by one on the rail; the last one's vermilion dot pops and "YOU'RE READING" appears. | "Every update, in order." | `cutouts/sheet-timeline-india-canada.png` (mask each row in turn) |
| 14–20 s | The tab slides to **Story so far**; the serif paragraph wipes in line by line. | "Story so far: catch up in seconds." | `cutouts/sheet-story-so-far-india-canada.png` |
| 20–22 s | Optional: three phones side by side: card, timeline, story so far (light, or mix one dark). | — | `framed/light-05…`, `light-06…`, `dark-03…` |
| 22–25 s | Logo end card. | "The whole story, not just the headline." + CTA (§8) | `brand/logo-lockup-light-on-paper-3840x2160.png` |

Alternative for scene 8–14 s: the 10-update Tata Sons timeline scrolling down to "YOU'RE READING" (`cutouts/sheet-timeline-tata-sons-10-updates.png`, `row-youre-reading-tata-sons.png`) shows how much the feature saves you. Its headlines name real politicians, so blur or crop them for ads if needed.

**Motion style:** calm and editorial, not flashy. Ease-out curves of about 250–350 ms, sheets sliding up from the bottom, rows staggered about 120 ms apart, gentle fades. Use vermilion only on the "You're reading" dot and label. An optional soft paper texture works well on the background.

**Sound:** light, modern instrumental (soft piano or pluck with a gentle beat), with a soft tick as each timeline row lands. An optional voiceover in Indian English; the app's own read-aloud voice is Google Chirp 3 HD "Kore", en-IN, at 0.95 speed.

**Voiceover (about 50 words, 25 s):**
> Joined the story late? News comes in pieces. With FirstReport, tap Timeline and see every update, in order. Or open Story so far and catch up in seconds. The whole story, not just the headline. FirstReport. Free on Google Play and the App Store.

## 7. Brand guidelines

### Logo
- **Mark:** two leaning panels, like an open book or a folded newspaper: the left one ink, the right one red.
- **Wordmark:** "First" in ink, "Report" in red. Use the lockups in `assets/brand/`, which have no tagline under them. Don't use the older lockups in `apps/mobile/assets`, which still carry one.
- Don't recolour, stretch or add effects. Leave clear space around the logo of at least the height of the "F".

### Colours

| Role | Light | Dark |
|---|---|---|
| Paper (background) | `#FAF8F4` | `#100F0E` |
| Card / sheet surface | `#FFFFFF` | `#1E1C1A` |
| Ink (headlines, Timeline button) | `#17140F` | `#F2EEE8` |
| Body text | `#3D3832` | `#CFC9BF` |
| Muted text (times, captions) | `#7A7268` | `#8C857B` |
| **Accent (the logo's red)**: "where you are" only | `#C43D2F` | `#E8604F` |
| Grey page behind the feed card | `#E6E6E6` | `#0B0B0B` |
| Logo red (the same as the accent) | `#C43D2F` | `#E8604F` |
| Logo ink (from the icon) | `#1A1C20` | |

The rule is one accent colour: mostly paper and ink, with the red used sparingly.

### Type
- **Headlines and Story so far:** Newsreader (`assets/fonts/`): the Headline 600 cut for titles, Regular 400 for reading text.
- **Everything else:** the phone's system font (SF Pro on iOS, Roboto on Android). For the video, Inter is the closest free match.
- Small labels are semibold, tracked capitals (e.g. "YOU'RE READING", letter-spacing about 0.06 em).

### Shapes
- Cards and sheets have a 20 px corner radius (at 390 px phone width); the Timeline button is a full pill.

### Voice
- Plain, factual and calm, in Indian English. No hype words, no exclamation marks, no clickbait.
- Sentence case for buttons and labels ("Story so far", not "Story So Far").

## 8. Publishing and call to action

| | Google Play | Apple App Store |
|---|---|---|
| App ID | `in.firstreport.app` | `in.firstreport.app` |
| Status today | Closed beta (internal testing) planned in the coming weeks | iOS build exists; no App Store listing yet |
| Video use | Promo video (a YouTube link; landscape works best, vertical is accepted) | App Preview: 15–30 s, **screen capture from the device only**, no device frames, limited overlay text; portrait 886 × 1920 |

Also usable on Instagram Reels, YouTube Shorts, X and LinkedIn (9:16, with captions burned in, since most people watch muted).

- **Make two cuts:** this motion graphic for Play and social media, and a plain screen recording for the App Store (§9).
- **CTA after launch:** "Download FirstReport, free on Google Play and the App Store."
- **CTA before launch:** "Coming soon to Google Play and the App Store."
- Show the official store badges only once the app is live in that store.
- **Link:** `firstreport.in` (the link the app puts in shared cards). The contact email is on `firstreport.news`; decide which domain the video shows.

## 9. Real screen recordings (still to do)

The simulator here runs without a window, so its recordings capture only a few frames each (e.g. 14 frames in 24 s). The files in `recordings-reference-low-fps/` show the flow and the timing, not smooth motion. For smooth footage, and for the App Store's App Preview, record on a real iPhone (Control Centre → Screen Recording):

1. Open the India–Canada card (Business feed, or the link `firstreport://event/093fb9d4-1c9d-40bc-826c-387c959601e9`). Hold 2 s.
2. Tap **Timeline · 4**. Hold 3 s.
3. Tap **Story so far**. Hold 4 s.
4. Back to Timeline; tap the 13 Dec update. Hold 2 s.
5. Repeat in dark mode (Account → Appearance → Dark).

The story only shows "Ongoing" for 24 hours after its newest update, and new updates change the count. Record soon, or pick whatever story is on top of Explore → Developing stories that day.

## 10. Do / Don't

- **Do** make the ink Timeline button and the "You're reading" dot the heroes.
- **Do** keep it calm and readable, with at most about 3 words a second on screen.
- **Don't** use outlet photos (Hindustan Times, Times of India, Indian Express) in paid ads without permission. The app shows them with credit, but they aren't ours. Prefer the India–Canada card (no photo), or swap the photo for stock.
- **Don't** feature real people's faces (the Tata Sons card) or other companies' logos in ads.
- **Don't** claim "AI-written" or "unbiased". Say "facts from many outlets".
- **Don't** promise features that aren't built (followed stories and personalised news are marked "Soon" in the app).
