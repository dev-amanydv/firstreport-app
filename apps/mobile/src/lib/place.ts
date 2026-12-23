import { placeById, stateIdOf, type CardPayload, type Place } from "@fr/shared";
import { getLang } from "./i18n";

// No React Native here, so it stays testable in Node; storage and hooks are in src/place.ts.
export const placeName = (place: Place) => (getLang() === "hi" ? place.nameHi : place.name);

// "Pune, Maharashtra", or just the state.
export function placeLabel(place: Place) {
  const state = placeById(stateIdOf(place));
  return state && state.id !== place.id ? `${placeName(place)}, ${placeName(state)}` : placeName(place);
}

// The reader's city if the card is from there, else their state if it is from there, else null.
export function matchingPlace(card: Pick<CardPayload, "places">, place: Place | null) {
  if (!place) return null;
  return placeById([place.id, stateIdOf(place)].find((id) => card.places?.includes(id)));
}

// The feed's place parameters. Top stories moves the place's news up, the local tab shows nothing else, and the
// category tabs are the same for everyone.
export function placeParams(tab: string | null, place: Place | null): { place?: string; scope?: "local" } {
  if (!place || (tab !== null && tab !== "local")) return {};
  return tab === "local" ? { place: place.id, scope: "local" } : { place: place.id };
}
