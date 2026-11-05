import { Platform } from "react-native";
import { Stack, useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { SubscriptionsProvider } from "../../src/lib/subscriptions";
import { configureNotificationHandler } from "../../src/lib/push";
import { hrefForDeepLink } from "../../src/lib/watch";
import { useEffect, useRef } from "react";
import { colors } from "../../src/theme";

configureNotificationHandler();

/** Routes taps on push notifications (also when the app was killed: the hook returns the last response). */
function PushTapRouter() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const data = response.notification.request.content.data as { deep_link?: { kind?: string; ref?: string }; kind?: string; ref?: string } | undefined;
    const kind = data?.deep_link?.kind ?? data?.kind;
    const ref = data?.deep_link?.ref ?? data?.ref;
    if (kind && ref) {
      const href = hrefForDeepLink(kind, ref);
      if (href) router.push(href as never);
    }
  }, [response, router]);
  return null;
}

export default function AppLayout() {
  return (
    <SubscriptionsProvider>
    {Platform.OS !== "web" && <PushTapRouter />}
    <Stack screenOptions={{ headerShadowVisible: false, headerTintColor: colors.navy, headerTitleStyle: { color: colors.navy }, headerBackTitle: "Back", contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="submit" options={{ title: "Check a claim" }} />
      <Stack.Screen name="analysis/[id]" options={{ title: "Analysis" }} />
      <Stack.Screen name="report/[id]" options={{ title: "Report" }} />
      <Stack.Screen name="correction/[id]" options={{ title: "Report a correction", presentation: "modal" }} />
      <Stack.Screen name="credential" options={{ title: "Credential checker" }} />
      <Stack.Screen name="supplement" options={{ title: "Supplement checker" }} />
      <Stack.Screen name="supplements/index" options={{ title: "Explore supplements" }} />
      <Stack.Screen name="supplements/[slug]" options={{ title: "Supplement" }} />
      <Stack.Screen name="feed" options={{ title: "Community experiences" }} />
      <Stack.Screen name="share" options={{ title: "Share your experience" }} />
      <Stack.Screen name="my-submissions" options={{ title: "My submissions" }} />
      <Stack.Screen name="safety" options={{ title: "Safety and research" }} />
      <Stack.Screen name="following" options={{ title: "Following" }} />
      <Stack.Screen name="updates" options={{ title: "Research updates" }} />
      <Stack.Screen name="alerts/index" options={{ title: "Safety alerts" }} />
      <Stack.Screen name="alerts/[id]" options={{ title: "Safety alert" }} />
      <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      <Stack.Screen name="data-request" options={{ title: "Correction or removal request" }} />
    </Stack>
    </SubscriptionsProvider>
  );
}
