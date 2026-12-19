import { Expo } from "expo-server-sdk";
import { pushEnabled } from "@fr/shared";

// The parts of the Expo client the worker uses, so tests can pass a fake. The SDK itself retries 429s with
// backoff and limits concurrent requests.
export type PushClient = Pick<
  Expo,
  "sendPushNotificationsAsync" | "getPushNotificationReceiptsAsync" | "chunkPushNotifications" | "chunkPushNotificationReceiptIds"
>;

// null while pushes are off (PUSH_ENABLED is not "true"). EXPO_ACCESS_TOKEN is required once "Enhanced security
// for push notifications" is on in the Expo account, which it should be.
export function pushClientFromEnv(): PushClient | null {
  if (!pushEnabled()) return null;
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
  if (!accessToken) console.warn("EXPO_ACCESS_TOKEN is not set: Expo will refuse pushes if enhanced security is on");
  return new Expo(accessToken ? { accessToken } : {});
}
