import { t } from "./i18n";
import { CATEGORY_SHORT_LABELS, type CardPayload } from "@fr/shared";
import { storyTitle } from "./explore";

// A Story card counts as "Developing" for this long after it first appeared; older cards (saved, opened
// from Explore) show only the Story's name.
export const DEVELOPING_HOURS = 24;

// The small line above the headline: "Constitution Day · Ongoing" for a Story with more than one
// Event, else the category ("National"). null when there is nothing to say.
export function kicker(card: Pick<CardPayload, "category" | "firstSeenAt" | "story">, now = Date.now()) {
  const category = card.category === "other" ? null : t(CATEGORY_SHORT_LABELS[card.category]);
  if (card.story && card.story.eventCount > 1) {
    const live = now - Date.parse(card.firstSeenAt) < DEVELOPING_HOURS * 3_600_000;
    const text = (card.story.label ? storyTitle(card.story.label) : "") || category;
    return { live, text };
  }
  return category ? { live: false, text: category } : null;
}
