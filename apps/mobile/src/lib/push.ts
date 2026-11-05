import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import type { TruveliqClient } from "@truvexa/shared";
import { secureStorage } from "./storage";

const TOKEN_KEY = "truvexa.push_token";
export const EAS_PROJECT_ID = process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? "";

export type PushResult =
  | { ok: true; token: string }
  | { ok: false; reason: "web" | "simulator" | "denied" | "no_project_id" | "error"; message: string };

export function configureNotificationHandler() {
  if (Platform.OS === "web") return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Only call from an explicit user action: this triggers the OS permission prompt. */
export async function enablePush(api: TruveliqClient): Promise<PushResult> {
  if (Platform.OS === "web") return { ok: false, reason: "web", message: "Push notifications are only available in the iOS and Android apps." };
  if (!Device.isDevice) return { ok: false, reason: "simulator", message: "Push notifications need a physical device. Simulators and emulators can't receive them." };
  if (!EAS_PROJECT_ID) return { ok: false, reason: "no_project_id", message: "Push needs EAS credentials configured for this build (EXPO_PUBLIC_EAS_PROJECT_ID, plus APNs/FCM keys). It isn't set up here, so push is unavailable." };
  try {
    if (Platform.OS === "android") {
      // eslint-disable-next-line import/namespace -- exported at runtime; lint resolver misses re-export
      await Notifications.setNotificationChannelAsync("default", { name: "Truveliq", importance: Notifications.AndroidImportance.DEFAULT });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return { ok: false, reason: "denied", message: "Notification permission was denied. You can allow it in your device settings, then try again." };
    const token = (await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID })).data;
    await api.registerPushToken({ token, platform: Platform.OS === "ios" ? "ios" : "android" });
    await secureStorage.setItem(TOKEN_KEY, token);
    return { ok: true, token };
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message : "Could not enable push notifications." };
  }
}

export async function hasRegisteredPushToken(): Promise<boolean> {
  return !!(await secureStorage.getItem(TOKEN_KEY));
}

/** Best-effort: unregister this device's token (used on sign-out and when push is switched off). */
export async function disablePush(api: TruveliqClient): Promise<void> {
  const token = await secureStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try { await api.removePushToken(token); } catch { /* server may be unreachable; token is dropped locally either way */ }
  await secureStorage.removeItem(TOKEN_KEY);
}
