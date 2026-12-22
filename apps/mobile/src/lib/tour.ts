import type { Words } from "./i18n";


// The onboarding tour, step by step: pure logic, unit-tested. Device state and React glue are in src/tour.ts.

// Bump when the tour changes enough that everyone should see it again.
export const TOUR_VERSION = 2;

// The controls the tour points at; each step but the last has one.
export type TourTarget = "history" | "summary" | "save";
export type TourStep = TourTarget | "done";
export type TourEvent = "historyClosed" | "summaryClosed" | "saveToggled";

// History and Story so far exist only on a Story with more than one Event.
export function tourSteps(eventCount: number): TourStep[] {
  return eventCount > 1 ? ["history", "summary", "save", "done"] : ["save", "done"];
}

// Using the real control finishes its step: a sheet once it closes again, so the reader sees it first.
const FINISHED_BY: Record<TourEvent, TourStep> = { historyClosed: "history", summaryClosed: "summary", saveToggled: "save" };

export function finishes(event: TourEvent, step: TourStep) {
  return FINISHED_BY[event] === step;
}

export function nextStep(steps: TourStep[], step: TourStep): TourStep {
  const i = steps.indexOf(step);
  return steps[Math.min(i + 1, steps.length - 1)] ?? "done";
}

export const TOUR_COPY: Record<TourStep, { title: Words; text: Words }> = {
  history: { title: "See how it unfolded", text: "Tap Timeline for every update on this story, in order." },
  summary: { title: "Catch up in seconds", text: "Story so far sums up everything that has happened." },
  save: { title: "Keep it for later", text: "Tap the bookmark to save. Find your saved stories under You." },
  done: { title: "You're all set", text: "Swipe up on Today for the next story." },
};

export type Box = { x: number; y: number; width: number; height: number };

// Where the coach panel goes: above the highlighted control when it fits, else below it, else at the bottom.
export function panelTop(hole: Box, areaHeight: number, panelHeight: number, gap: number, margin: number): number {
  const above = hole.y - gap - panelHeight;
  if (above >= margin) return above;
  const below = hole.y + hole.height + gap;
  if (below + panelHeight <= areaHeight - margin) return below;
  return Math.max(margin, areaHeight - margin - panelHeight);
}
