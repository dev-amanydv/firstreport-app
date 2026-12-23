import { t } from "./i18n";
import { CATEGORY_SHORT_LABELS, type CardPayload, type Place } from "@fr/shared";
import { storyTitle } from "./explore";
import { matchingPlace, placeName } from "./place";

// A Story card counts as "Developing" for this long after it first appeared; older cards (saved, opened
// from Explore) show only the Story's name.
export const DEVELOPING_HOURS = 24;

// The small line above the headline: "Constitution Day · Ongoing" for a Story with more than one
// Event, else the category ("National"),
// with the reader's place in front of news from there ("Pune · National"). null when there is nothing to say.
export function kicker(card: Pick<CardPayload, "category" | "firstSeenAt" | "story" | "places">, now = Date.now(), place: Place | null = null) {
  const category = card.category === "other" ? null : t(CATEGORY_SHORT_LABELS[card.category]);
  if (card.story && card.story.eventCount > 1) {
    const live = now - Date.parse(card.firstSeenAt) < DEVELOPING_HOURS * 3_600_000;
    const text = (card.story.label ? storyTitle(card.story.label) : "") || category;
    return { live, text };
  }
  const near = matchingPlace(card, place);
  const text = [near && placeName(near), category].filter(Boolean).join(" · ");
  return text ? { live: false, text } : null;
}
