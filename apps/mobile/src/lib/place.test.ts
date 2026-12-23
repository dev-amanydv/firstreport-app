import { describe, expect, it } from "vitest";
import { kicker } from "./kicker";
import { placeLabel, placeParams } from "./place";
import { nearestCity, PLACES, placeById, searchPlaces, stateFromRegion, STATES, withParentState } from "@fr/shared";

describe("places", () => {
  it("has 36 states, unique ids and a known state for every city", () => {
    expect(STATES).toHaveLength(36);
    expect(new Set(PLACES.map((place) => place.id)).size).toBe(PLACES.length);
    for (const place of PLACES) if (place.kind === "city") expect(placeById(place.state)?.kind).toBe("state");
  });

  it("adds each city's state once and drops unknown ids", () => {
    expect(withParentState(["pune", "mumbai", "atlantis"])).toEqual(["pune", "maharashtra", "mumbai"]);
    expect(withParentState(["delhi"])).toEqual(["delhi"]);
  });

  it("finds the nearest listed city, and none far from all of them", () => {
    expect(nearestCity(18.53, 73.85)?.id).toBe("pune");
    expect(nearestCity(28.61, 77.21)?.id).toBe("delhi");
    expect(nearestCity(28.47, 77.04)?.id).toBe("gurugram");
    expect(nearestCity(27.02, 71.92)).toBeNull(); // Pokhran, Rajasthan
    expect(nearestCity(51.5, -0.12)).toBeNull();
  });

  it("reads the state names geocoders use", () => {
    expect(stateFromRegion("Orissa")?.id).toBe("odisha");
    expect(stateFromRegion("Jammu & Kashmir")?.id).toBe("jammu-kashmir");
    expect(stateFromRegion("महाराष्ट्र")?.id).toBe("maharashtra");
    expect(stateFromRegion("Greater London")).toBeNull();
    expect(stateFromRegion("")).toBeNull();
  });

  it("searches both languages and old names", () => {
    expect(searchPlaces("")).toHaveLength(36);
    expect(searchPlaces("bangalore")).toMatchObject([{ state: { id: "karnataka" }, cities: [{ id: "bengaluru" }] }]);
    expect(searchPlaces("पुणे")).toMatchObject([{ state: { id: "maharashtra" }, cities: [{ id: "pune" }] }]);
    expect(searchPlaces("maharashtra")[0]!.cities.length).toBeGreaterThan(2);
    expect(searchPlaces("zzz")).toEqual([]);
  });
});

describe("the reader's place in the feed", () => {
  const pune = placeById("pune")!;
  const kerala = placeById("kerala")!;

  it("boosts Top stories, filters the local tab and leaves the categories alone", () => {
    expect(placeParams(null, pune)).toEqual({ place: "pune" });
    expect(placeParams("local", pune)).toEqual({ place: "pune", scope: "local" });
    expect(placeParams("sports", pune)).toEqual({});
    expect(placeParams(null, null)).toEqual({});
  });

  it("names the place, with its state for a city", () => {
    expect(placeLabel(pune)).toBe("Pune, Maharashtra");
    expect(placeLabel(kerala)).toBe("Kerala");
  });

  it("puts the place in front of the category only for news from there", () => {
    const card = { category: "national" as const, firstSeenAt: new Date().toISOString(), story: null, places: ["pune", "maharashtra"] };
    const text = (reader: string | null) => kicker(card, Date.now(), placeById(reader))?.text;
    expect(text("pune")).toBe("Pune · National");
    expect(text("nagpur")).toBe("Maharashtra · National");
    expect(text("kerala")).toBe("National");
    expect(text(null)).toBe("National");
    expect(kicker({ ...card, category: "other" }, Date.now(), pune)?.text).toBe("Pune");
  });
});
