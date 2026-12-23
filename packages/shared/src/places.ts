import { PLACE_CITY_RADIUS_KM } from "./config.js";

// Places a reader can choose for local news, and the ones a card can be tagged with: every state and union
// territory, and the big cities. Delhi and Chandigarh are cities, but stand at state level.
export type State = { id: string; kind: "state"; name: string; nameHi: string; aliases?: string[] };
export type City = { id: string; kind: "city"; name: string; nameHi: string; state: string; lat: number; lon: number; aliases?: string[] };
export type Place = State | City;

const state = (id: string, name: string, nameHi: string, aliases?: string[]): State => ({ id, kind: "state", name, nameHi, aliases });
const city = (id: string, name: string, nameHi: string, stateId: string, lat: number, lon: number, aliases?: string[]): City => ({
  id,
  kind: "city",
  name,
  nameHi,
  state: stateId,
  lat,
  lon,
  aliases,
});

export const STATES: State[] = [
  state("andaman-nicobar", "Andaman and Nicobar", "अंडमान और निकोबार", ["Andaman and Nicobar Islands", "Andaman & Nicobar Islands"]),
  state("andhra-pradesh", "Andhra Pradesh", "आंध्र प्रदेश"),
  state("arunachal-pradesh", "Arunachal Pradesh", "अरुणाचल प्रदेश"),
  state("assam", "Assam", "असम"),
  state("bihar", "Bihar", "बिहार"),
  state("chandigarh", "Chandigarh", "चंडीगढ़"),
  state("chhattisgarh", "Chhattisgarh", "छत्तीसगढ़", ["Chattisgarh"]),
  state("dadra-daman-diu", "Dadra, Daman and Diu", "दादरा, दमन और दीव", [
    "Dadra and Nagar Haveli and Daman and Diu",
    "Dadra and Nagar Haveli",
    "Daman and Diu",
  ]),
  state("delhi", "Delhi", "दिल्ली", ["New Delhi", "National Capital Territory of Delhi", "NCT of Delhi", "NCT"]),
  state("goa", "Goa", "गोवा"),
  state("gujarat", "Gujarat", "गुजरात"),
  state("haryana", "Haryana", "हरियाणा"),
  state("himachal-pradesh", "Himachal Pradesh", "हिमाचल प्रदेश"),
  state("jammu-kashmir", "Jammu and Kashmir", "जम्मू और कश्मीर", ["Jammu & Kashmir", "J&K"]),
  state("jharkhand", "Jharkhand", "झारखंड"),
  state("karnataka", "Karnataka", "कर्नाटक"),
  state("kerala", "Kerala", "केरल", ["Keralam"]),
  state("ladakh", "Ladakh", "लद्दाख"),
  state("lakshadweep", "Lakshadweep", "लक्षद्वीप"),
  state("madhya-pradesh", "Madhya Pradesh", "मध्य प्रदेश", ["MP"]),
  state("maharashtra", "Maharashtra", "महाराष्ट्र"),
  state("manipur", "Manipur", "मणिपुर"),
  state("meghalaya", "Meghalaya", "मेघालय"),
  state("mizoram", "Mizoram", "मिजोरम"),
  state("nagaland", "Nagaland", "नागालैंड"),
  state("odisha", "Odisha", "ओडिशा", ["Orissa"]),
  state("puducherry", "Puducherry", "पुडुचेरी", ["Pondicherry"]),
  state("punjab", "Punjab", "पंजाब"),
  state("rajasthan", "Rajasthan", "राजस्थान"),
  state("sikkim", "Sikkim", "सिक्किम"),
  state("tamil-nadu", "Tamil Nadu", "तमिलनाडु", ["Tamilnadu"]),
  state("telangana", "Telangana", "तेलंगाना"),
  state("tripura", "Tripura", "त्रिपुरा"),
  state("uttar-pradesh", "Uttar Pradesh", "उत्तर प्रदेश", ["UP"]),
  state("uttarakhand", "Uttarakhand", "उत्तराखंड", ["Uttaranchal"]),
  state("west-bengal", "West Bengal", "पश्चिम बंगाल"),
];

export const CITIES: City[] = [
  city("agra", "Agra", "आगरा", "uttar-pradesh", 27.18, 78.01),
  city("ahmedabad", "Ahmedabad", "अहमदाबाद", "gujarat", 23.02, 72.57),
  city("amritsar", "Amritsar", "अमृतसर", "punjab", 31.63, 74.87),
  city("bengaluru", "Bengaluru", "बेंगलुरु", "karnataka", 12.97, 77.59, ["Bangalore"]),
  city("bhopal", "Bhopal", "भोपाल", "madhya-pradesh", 23.26, 77.41),
  city("bhubaneswar", "Bhubaneswar", "भुवनेश्वर", "odisha", 20.3, 85.82),
  city("chennai", "Chennai", "चेन्नई", "tamil-nadu", 13.08, 80.27, ["Madras"]),
  city("coimbatore", "Coimbatore", "कोयंबटूर", "tamil-nadu", 11.02, 76.96),
  city("dehradun", "Dehradun", "देहरादून", "uttarakhand", 30.32, 78.03),
  city("faridabad", "Faridabad", "फरीदाबाद", "haryana", 28.41, 77.32),
  city("ghaziabad", "Ghaziabad", "गाजियाबाद", "uttar-pradesh", 28.67, 77.45),
  city("gurugram", "Gurugram", "गुरुग्राम", "haryana", 28.46, 77.03, ["Gurgaon"]),
  city("guwahati", "Guwahati", "गुवाहाटी", "assam", 26.14, 91.74),
  city("hyderabad", "Hyderabad", "हैदराबाद", "telangana", 17.39, 78.49),
  city("indore", "Indore", "इंदौर", "madhya-pradesh", 22.72, 75.86),
  city("jaipur", "Jaipur", "जयपुर", "rajasthan", 26.91, 75.79),
  city("jammu", "Jammu", "जम्मू", "jammu-kashmir", 32.73, 74.86),
  city("jodhpur", "Jodhpur", "जोधपुर", "rajasthan", 26.24, 73.02),
  city("kanpur", "Kanpur", "कानपुर", "uttar-pradesh", 26.45, 80.33),
  city("kochi", "Kochi", "कोच्चि", "kerala", 9.93, 76.27, ["Cochin"]),
  city("kolkata", "Kolkata", "कोलकाता", "west-bengal", 22.57, 88.36, ["Calcutta"]),
  city("lucknow", "Lucknow", "लखनऊ", "uttar-pradesh", 26.85, 80.95),
  city("ludhiana", "Ludhiana", "लुधियाना", "punjab", 30.9, 75.86),
  city("madurai", "Madurai", "मदुरै", "tamil-nadu", 9.93, 78.12),
  city("mangaluru", "Mangaluru", "मंगलुरु", "karnataka", 12.91, 74.86, ["Mangalore"]),
  city("mumbai", "Mumbai", "मुंबई", "maharashtra", 19.08, 72.88, ["Bombay", "Navi Mumbai", "Thane"]),
  city("mysuru", "Mysuru", "मैसूरु", "karnataka", 12.3, 76.64, ["Mysore"]),
  city("nagpur", "Nagpur", "नागपुर", "maharashtra", 21.15, 79.09),
  city("nashik", "Nashik", "नासिक", "maharashtra", 20.0, 73.79),
  city("noida", "Noida", "नोएडा", "uttar-pradesh", 28.54, 77.39, ["Greater Noida"]),
  city("patna", "Patna", "पटना", "bihar", 25.59, 85.14),
  city("prayagraj", "Prayagraj", "प्रयागराज", "uttar-pradesh", 25.44, 81.85, ["Allahabad"]),
  city("pune", "Pune", "पुणे", "maharashtra", 18.52, 73.86, ["Pimpri", "Pimpri-Chinchwad"]),
  city("raipur", "Raipur", "रायपुर", "chhattisgarh", 21.25, 81.63),
  city("rajkot", "Rajkot", "राजकोट", "gujarat", 22.3, 70.8),
  city("ranchi", "Ranchi", "रांची", "jharkhand", 23.34, 85.31),
  city("srinagar", "Srinagar", "श्रीनगर", "jammu-kashmir", 34.08, 74.8),
  city("surat", "Surat", "सूरत", "gujarat", 21.17, 72.83),
  city("thiruvananthapuram", "Thiruvananthapuram", "तिरुवनंतपुरम", "kerala", 8.52, 76.94, ["Trivandrum"]),
  city("vadodara", "Vadodara", "वडोदरा", "gujarat", 22.31, 73.18, ["Baroda"]),
  city("varanasi", "Varanasi", "वाराणसी", "uttar-pradesh", 25.32, 82.97, ["Banaras", "Benares"]),
  city("vijayawada", "Vijayawada", "विजयवाड़ा", "andhra-pradesh", 16.51, 80.65),
  city("visakhapatnam", "Visakhapatnam", "विशाखापत्तनम", "andhra-pradesh", 17.69, 83.22, ["Vizag"]),
];

export const PLACES: Place[] = [...STATES, ...CITIES];
export const PLACE_IDS = PLACES.map((place) => place.id);

const byId = new Map(PLACES.map((place) => [place.id, place]));
export const placeById = (id: string | null | undefined) => (id ? (byId.get(id) ?? null) : null);

// The state a place belongs to; a state is its own.
export const stateIdOf = (place: Place) => (place.kind === "city" ? place.state : place.id);

// Known ids only, each city followed by its state, no repeats: a card tagged "pune" is Maharashtra news too.
export function withParentState(ids: string[]) {
  return [
    ...new Set(
      ids.flatMap((id) => {
        const place = placeById(id);
        return place ? [place.id, stateIdOf(place)] : [];
      }),
    ),
  ];
}

const key = (name: string) =>
  name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{M}]+/gu, " ")
    .trim();

// The state a phone's geocoder names ("Orissa", "Jammu & Kashmir"); null when it is not one of ours.
export function stateFromRegion(region: string) {
  const wanted = key(region);
  if (!wanted) return null;
  return STATES.find((entry) => [entry.name, entry.nameHi, ...(entry.aliases ?? [])].some((name) => key(name) === wanted)) ?? null;
}

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

// Delhi and Chandigarh are state-level but city-sized, so a phone there is found the same way.
const POINTS: { id: string; lat: number; lon: number }[] = [
  ...CITIES,
  { id: "delhi", lat: 28.64, lon: 77.2 },
  { id: "chandigarh", lat: 30.74, lon: 76.78 },
];

// The listed city a phone is in or near; null when none is within PLACE_CITY_RADIUS_KM.
export function nearestCity(lat: number, lon: number): Place | null {
  let best: { id: string; km: number } | null = null;
  for (const point of POINTS) {
    const km = distanceKm({ lat, lon }, point);
    if (km <= PLACE_CITY_RADIUS_KM && (!best || km < best.km)) best = { id: point.id, km };
  }
  return placeById(best?.id);
}

// The picker's list: each state with its cities. A search matches names in either language and old names; a match on
// the state keeps all its cities.
export function searchPlaces(query: string) {
  const wanted = key(query);
  const matches = (place: Place) => [place.name, place.nameHi, ...(place.aliases ?? [])].some((name) => key(name).includes(wanted));
  return STATES.flatMap((entry) => {
    const cities = CITIES.filter((candidate) => candidate.state === entry.id);
    if (!wanted || matches(entry)) return [{ state: entry, cities }];
    const found = cities.filter(matches);
    return found.length ? [{ state: entry, cities: found }] : [];
  });
}
