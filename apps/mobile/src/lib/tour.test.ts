import { describe, expect, it } from "vitest";
import { finishes, nextStep, panelTop, tourSteps } from "./tour";

describe("tourSteps", () => {
  it("shows History and Story so far only on a Story with several Events", () => {
    expect(tourSteps(4)).toEqual(["history", "summary", "save", "done"]);
    expect(tourSteps(1)).toEqual(["save", "done"]);
  });
});

describe("nextStep", () => {
  it("walks the steps and stays on the last", () => {
    const steps = tourSteps(3);
    expect(nextStep(steps, "history")).toBe("summary");
    expect(nextStep(steps, "summary")).toBe("save");
    expect(nextStep(steps, "save")).toBe("done");
    expect(nextStep(steps, "done")).toBe("done");
  });
});

describe("finishes", () => {
  it("only moves on for the current step's control", () => {
    expect(finishes("historyClosed", "history")).toBe(true);
    expect(finishes("historyClosed", "summary")).toBe(false);
    expect(finishes("saveToggled", "save")).toBe(true);
    expect(finishes("summaryClosed", "done")).toBe(false);
  });
});

describe("panelTop", () => {
  const area = 800;
  it("goes above the control when it fits", () => {
    expect(panelTop({ x: 0, y: 700, width: 60, height: 52 }, area, 140, 16, 12)).toBe(544);
  });
  it("goes below when there is no room above", () => {
    expect(panelTop({ x: 0, y: 100, width: 60, height: 40 }, area, 140, 16, 12)).toBe(156);
  });
  it("falls back to the bottom when neither fits", () => {
    expect(panelTop({ x: 0, y: 100, width: 60, height: 600 }, area, 140, 16, 12)).toBe(648);
  });
});
