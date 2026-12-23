import { useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { BREAKING_DAILY_MAX, PUSH_CHANNEL_BREAKING, PUSH_CHANNEL_DAILY, type PushData } from "@fr/shared";
import { apiRequest } from "./api/client";
import { sessionToken, subscribeSession } from "./auth/session";
import { showBanner } from "./banner";
import {
  DEFAULT_PREFS,
  NO_ASKS,
  parseAsk,
  parsePrefs,
  permissionState,
  recordAsk,
  recordFirstDay,
  streakReminder,
  tapTarget,
  type AskState,
  type NotifyPrefs,
  type PermissionState,
} from "./lib/notifications";
import { anyOverlayOpen } from "./overlays";
import { getStreak, loadStreak, subscribeStreak } from "./streak";

// Push notifications on this phone: Android channels, the permission, the Expo push token, what the reader chose,
// and the streak reminder the phone schedules itself. The server only ever learns the token and the breaking/quiz
// choices (PUT /v1/push/device); the streak stays here.

const PREFS_KEY = "fr.notifyPrefs";
const ASK_KEY = "fr.notifyAsk";
// The token last registered with the server, so it can be removed there after the reader turns everything off.
const REGISTERED_KEY = "fr.pushToken";
const STREAK_REMINDER_ID = "fr.streak-reminder";

type State = { permission: PermissionState; prefs: NotifyPrefs; ask: AskState; token: string | null };
let state: State = { permission: "unknown", prefs: DEFAULT_PREFS, ask: NO_ASKS, token: null };
const listeners = new Set<() => void>();
function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
const appVersion = Constants.expoConfig?.version;

// A breaking push while the app is open shows as our own banner (unless a sheet is up, when the system banner is
// less in the way); everything else shows as usual. The answer must come within 3 seconds.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const content = notification.request.content;
    const data = content.data as Partial<PushData> | undefined;
    const target = tapTarget(data);
    if (data?.kind === "breaking" && target && content.title && !anyOverlayOpen()) {
      showBanner({ headline: content.title, image: typeof data.image === "string" ? data.image : null, url: target });
      return { shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
    }
    return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: data?.kind === "breaking", shouldSetBadge: false };
  },
});

// Channels must exist before a token is asked for: on Android 13+ the permission dialog needs one.
async function createChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_BREAKING, {
    name: "Breaking news",
    description: `Up to ${BREAKING_DAILY_MAX} a day, never between 10 pm and 7 am`,
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: "#C43D2F",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(PUSH_CHANNEL_DAILY, {
    name: "Daily quiz and streak",
    description: "The 7 am quiz and the evening streak reminder",
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: "#C43D2F",
  });
}

async function readPermission() {
  try {
    const result = await Notifications.getPermissionsAsync();
    update({ permission: permissionState(result.status, result.canAskAgain) });
  } catch {
    update({ permission: "blocked" });
  }
}

// One retry: the call makes a network request and can fail on a flaky connection.
async function fetchToken() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    } catch (error) {
      if (attempt === 1) console.warn("push token:", error instanceof Error ? error.message : error);
    }
  }
  return null;
}

// Tells the server what this phone wants. Off (permission gone, or neither breaking nor quiz) removes the token there.
let syncing: Promise<void> = Promise.resolve();
function syncServer() {
  syncing = syncing.then(async () => {
    // Until the session is read, wait: the session listener calls again, with the right account.
    if (sessionToken() === undefined) return;
    const registered = await AsyncStorage.getItem(REGISTERED_KEY).catch(() => null);
    const { permission, prefs, token } = state;
    const wanted = permission === "granted" && token && (prefs.breaking || prefs.quiz);
    try {
      if (wanted) {
        await apiRequest("PUT", "/v1/push/device", {
          token: sessionToken() ?? undefined,
          body: { token, platform: Platform.OS === "ios" ? "ios" : "android", appVersion, breaking: prefs.breaking, quiz: prefs.quiz },
        });
        if (registered && registered !== token) await apiRequest("DELETE", "/v1/push/device", { body: { token: registered } }).catch(() => {});
        await AsyncStorage.setItem(REGISTERED_KEY, token);
      } else if (registered) {
        await apiRequest("DELETE", "/v1/push/device", { body: { token: registered } });
        await AsyncStorage.removeItem(REGISTERED_KEY);
      }
    } catch {
      // Offline: the next launch or change tries again.
    }
  });
  return syncing;
}

async function registerToken() {
  if (state.permission !== "granted") return;
  const token = state.token ?? (await fetchToken());
  if (token) update({ token });
  await syncServer();
}

// The streak reminder: one scheduled local notification for this evening, re-set whenever the streak, the choice
// or the permission changes. Inexact timing is fine, so no exact-alarm permission is needed.
let reminding: Promise<void> = Promise.resolve();
function syncStreakReminder() {
  reminding = reminding.then(async () => {
    try {
      await Notifications.cancelScheduledNotificationAsync(STREAK_REMINDER_ID);
      if (state.permission !== "granted" || !state.prefs.streak) return;
      const reminder = streakReminder(getStreak(), new Date());
      if (!reminder) return;
      const data: PushData = { kind: "streak", url: "/" };
      await Notifications.scheduleNotificationAsync({
        identifier: STREAK_REMINDER_ID,
        content: { title: reminder.title, body: reminder.body, data },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.at, channelId: PUSH_CHANNEL_DAILY },
      });
    } catch (error) {
      console.warn("streak reminder:", error instanceof Error ? error.message : error);
    }
  });
  return reminding;
}

let started: Promise<void> | null = null;

// Called once at launch. Asks for nothing: the permission is only requested after the reader says yes.
export function setupNotifications() {
  started ??= (async () => {
    const [prefs, ask] = await Promise.all([
      AsyncStorage.getItem(PREFS_KEY).catch(() => null),
      AsyncStorage.getItem(ASK_KEY).catch(() => null),
    ]);
    const firstSeen = recordFirstDay(parseAsk(ask), new Date());
    update({ prefs: parsePrefs(prefs), ask: firstSeen });
    void AsyncStorage.setItem(ASK_KEY, JSON.stringify(firstSeen)).catch(() => {});
    await createChannels().catch(() => {});
    await readPermission();
    await registerToken();
    await loadStreak();
    void syncStreakReminder();

    // A new token (rare) or a change of session re-registers, so user_id follows sign-in and sign-out.
    Notifications.addPushTokenListener(() => {
      update({ token: null });
      void registerToken();
    });
    subscribeSession(() => void syncServer());
    subscribeStreak(() => void syncStreakReminder());
    // The reader may have changed the permission in the phone's settings while away.
    AppState.addEventListener("change", (appState) => {
      if (appState !== "active") return;
      void readPermission().then(async () => {
        await registerToken();
        if (state.permission !== "granted") await syncServer();
        await syncStreakReminder();
      });
    });
  })();
  return started;
}

// The system dialog, after the reader chose "Turn on". Resolves to the new state.
export async function requestPermission(): Promise<PermissionState> {
  await setupNotifications();
  try {
    const result = await Notifications.requestPermissionsAsync();
    update({ permission: permissionState(result.status, result.canAskAgain) });
  } catch {
    await readPermission();
  }
  await registerToken();
  await syncStreakReminder();
  return state.permission;
}

export function setPref(key: keyof NotifyPrefs, value: boolean) {
  const prefs = { ...state.prefs, [key]: value };
  update({ prefs });
  void AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => {});
  if (key === "streak") void syncStreakReminder();
  else void syncServer();
}

// The soft-ask sheet was shown.
export function markAsked() {
  const ask = recordAsk(state.ask, new Date());
  update({ ask });
  void AsyncStorage.setItem(ASK_KEY, JSON.stringify(ask)).catch(() => {});
}

export const getNotifyState = () => state;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNotifications() {
  return useSyncExternalStore(subscribe, () => state);
}

// Opens what a tapped notification points at: on a cold start (the tap that launched the app) and while running.
// Returns the unsubscribe. Only card, quiz and Today links are followed (tapTarget).
// Whether a tapped notification started the app (read before handleNotificationTaps clears it).
// With none, the native side may answer undefined rather than null.
export const openedFromNotification = () => Notifications.getLastNotificationResponse() != null;

export function handleNotificationTaps(open: (target: "/" | "/quiz" | `/event/${string}`) => void) {
  const follow = (response: Notifications.NotificationResponse | null) => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const target = tapTarget(response.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
    if (target) open(target);
  };
  follow(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(follow);
  return () => subscription.remove();
}
