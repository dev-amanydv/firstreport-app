import * as Location from "expo-location";
import { nearestCity, stateFromRegion, type Place } from "@fr/shared";

export type Located = { status: "found"; place: Place } | { status: "denied"; canAskAgain: boolean } | { status: "failed" };

// A recent position is plenty for naming a city, and comes at once.
const LAST_KNOWN_MAX_AGE_MS = 60 * 60_000;
const POSITION_TIMEOUT_MS = 12_000;

async function position() {
  const last = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS }).catch(() => null);
  if (last) return last;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), POSITION_TIMEOUT_MS);
  });
  try {
    return await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Asks for the approximate location (called only from "Use my location") and names the place. The coordinates stay on
// the phone: a listed city is found here, and otherwise the phone's own geocoder says which state it is.
export async function locate(): Promise<Located> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { status: "denied", canAskAgain: permission.canAskAgain };
    const found = await position();
    if (!found) return { status: "failed" };
    const { latitude, longitude } = found.coords;
    const city = nearestCity(latitude, longitude);
    if (city) return { status: "found", place: city };
    const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
    const state = address?.isoCountryCode === "IN" && address.region ? stateFromRegion(address.region) : null;
    return state ? { status: "found", place: state } : { status: "failed" };
  } catch {
    return { status: "failed" };
  }
}
