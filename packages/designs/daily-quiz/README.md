# FirstReport daily quiz · design proposal

Five stories in about two minutes. The reader should be able to explain one development to a friend tomorrow, even if they score zero.

[Screen study](study.png) · [Share image](share.png) · [Editable static mockups](index.html)

The screens use fictional news and a sample score. This is a review document. Production behaviour is unchanged.

## Editorial decisions

The worker currently starts with the 15 most covered distinct stories in 24 hours. The prompt encourages names and numbers. Validation checks format and answer overlap, so a precisely reported timestamp can pass. Popularity helps find candidates but says little about what a reader will learn.

**Write the takeaway before the question.** Complete “After this, the reader can explain…” in one concrete sentence. Reject a sentence that amounts to remembering an isolated detail. Would this help someone interpret a follow-up story, understand a public decision or make a practical choice next week?

1. Start from published, neutral cards. Keep the existing 24-hour window and one event per story. Trial 24 candidates, reserving up to nine places beyond the current 15 for underrepresented sections. Use coverage as a tie-breaker. Check token cost on replay.
2. Require an identifiable change, an explicit supporting passage and one unambiguous answer. Reject unsupported causes, guesses, disputed claims presented as settled, promotional material, gossip and tragedy trivia. Preserve distinctions like proposed vs enacted and temporary vs permanent.
3. Rate each surviving idea 0–2 on reader impact, lasting usefulness and explanatory value. A zero means absent, one means specific but narrow, two means clear and substantial. Require at least 5/6 and no zero. These are proposed editorial anchors to calibrate against human review.
4. Prefer five different developments spanning at least three subjects, with at most two per subject. Include a useful everyday question when available. Avoid repeating the same lesson across editions unless the rule or outcome changes. Allow sports, science or culture when they explain a change readers can use.
5. Ask about what changes, who is affected, how something works or what a decision actually permits. Use four parallel, plausible choices. Avoid obvious throwaways, double negatives and clues from option length. Keep the current 25-word stem and eight-word option limits. Explain the answer in one or two sentences, ideally under 30 words. Give the reader one new connection.

**Numbers earn their place when they change the conclusion.** A qualifying age can determine eligibility. An outage timestamp usually says nothing about recovery. Prefer testing the effect of a threshold using a simple scenario over memorising its digits.

| Illustrative source | Reject | Publish only if supported |
| --- | --- | --- |
| Meta service disruption | At what time did reports peak? | If the card only lists times and affected apps, skip it. If a postmortem identifies a shared dependency, ask what explains the simultaneous disruption. |
| A court pauses enforcement pending review | Which day did the hearing start? | What can the authority enforce while the case is pending? Distinguish a pause from a final ruling. |
| A satellite maps inundated areas through cloud cover | At what minute did it launch? | What obstacle does the mapping system overcome during floods? |
| A tournament changes its tie-break rule | What was last night's score? | Which side advances under the new rule? Supply the facts needed to apply it. |

### Worked example for the screen study

Fictional source copy — “The city will allow one bus transfer within an hour on a single ticket. Riders previously paid for each bus. Metro trips, evening returns and next-day rides require separate tickets.”

The takeaway is that a two-bus commute can cost one fare. Ask “What does the city’s new single bus ticket include?” Offer an evening return, a metro connection, a bus transfer within an hour, or a ride the next morning. After the choice, explain why changing buses used to cost more. The review can contrast the bus transfer with a metro connection because this source explicitly addresses both. In production reuse the same grounded explanation across screens unless a second sentence is separately supported.

## Reading flow

- **Explore and end of feed** — Keep both entry points. Show the actual edition date and “5 questions · about 2 min”. Resume with the number left. Completed editions reopen review. Never call yesterday's edition today's quiz.
- **Play** — Start directly. Show position once as text plus a quiet progress line. Use Newsreader for the question and system type for the four full-width choices. Avoid topic labels that give away an answer. No timer, points ticker or automatic advance.
- **Reveal** — Lock the first tap. Retain option positions. Mark the selection and correct answer with icons, words for assistive technology and semantic colours. Explain the idea on both correct and missed answers. Keep “Read the story” secondary. Return to the same explanation after reading. Use “Next question” and finally “See result”. Allow scrolling when text grows.
- **Result** — Give the score one clear reading, followed by the city illustration and “Share result”. Put missed topics first in a single list, with the first expanded. Each row reveals the correct answer, explanation and story link. Keep the other rows easy to scan. At 5/5 open the strongest takeaway. At 0/5 use the same calm layout. Keep streak tracking, with its display on the existing finish screen. No judgement, extra badges or leaderboard.
- **Access** — Target at least 48 dp touch areas, 4.5:1 body contrast, large text, dark appearance and screen-reader announcements. The illustration is decorative. Preserve focus after reveal. No essential movement. Test a small phone with long options and 200% text.

## An illustrated morning edition

Use FirstReport's Newsreader, paper, ink and vermilion. A train crossing an arched bridge in front of the rising sun connects the two surfaces. The drawing is original SVG in the study. The sun is part of the artwork, separate from correctness colours. The score is real text in the app.

Share a dedicated 1080 × 1350 PNG with the masthead, edition date, score, illustration and firstreport.in. Use the same light artwork in either theme. Exclude answers, profile details, streak, navigation and controls. The graphic works offline and reveals no news photo that could spoil a question. Reuse the existing ShareCard capture and native sharing approach. Render at 360 × 450 logical units, explicitly request target pixels, wait for local fonts and assets, then open the system sheet. On capture failure offer retry or text sharing. Dismissal should leave the result untouched. Check the image in a chat thumbnail and on both mobile platforms.

## Delivery sequence and release checks

1. **Prove the editorial rule first.** Build a replay set from seven available days of published cards, including quiet days. Compare old and proposed questions blind. Mark each for utility, source support, ambiguity and repetition. Include timestamp-only, eligibility, negation, proposals, contradictory options and unsupported-cause fixtures. Require every published item to have one defensible answer and no incidental trivia. Record how often five survive and how much generation costs.
2. **Worker and contract.** In apps/worker/src/quiz.ts and prompts/quiz.ts request up to eight ranked candidates in the existing single batch, with a short topic, takeaway, exact evidence span, question, options, answer and explanation. Treat scores as ranking hints. In pipeline/validateQuiz.ts keep existing option and answer checks, verify evidence against the numbered card, reject unsupported numbers and obvious trivia patterns, deduplicate and select five. A matching quote alone cannot establish causality or rule out a second correct answer. Review these explicitly in replay. Retain one bounded retry if short, then skip publication and log rejection reasons. Keep the 07:00 IST job and the dated previous-edition fallback. Hide both entries if neither exists.
3. **Compatibility and play.** Bump the generation version. Extend the database question JSON type and packages/shared/src/api.ts with optional topic and explanation. Keep evidence and ratings internal. Verify API round trips and legacy rows. Preserve date-keyed progress, edition order and completion on the last answer. Pin the active edition during play across a morning refresh. Test leaving for a story, returning, cold resume, double taps and streak updates.
4. **Result and export.** Build the result in apps/mobile/app/quiz.tsx and a separate share composition using the existing react-native-view-shot and expo-sharing dependencies. Check all six scores, old questions with no explanation, longest date, offline export, cancellation and capture failure. Confirm the exported score and date match the app.
5. **Pilot.** Time full runs including explanations. Aim for a median near two minutes. Ask readers a day later to explain a development or apply the rule to a new case. Compare with the old quiz. Track completion, review opens and share-sheet opens separately. Opening a share sheet does not confirm a send. Revisit difficulty if a higher score coincides with weaker recall.

The first decision after review is whether the sample questions meet the learning standard. Resolve that before changing the live generator or mobile screens.
