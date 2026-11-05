import { Stack } from "expo-router";
import { colors } from "../../src/theme";

export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerTintColor: colors.navy, headerTitleStyle: { color: colors.navy }, headerBackTitle: "Back", contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="submit" options={{ title: "Check a claim" }} />
      <Stack.Screen name="analysis/[id]" options={{ title: "Analysis" }} />
      <Stack.Screen name="report/[id]" options={{ title: "Report" }} />
      <Stack.Screen name="correction/[id]" options={{ title: "Report a correction", presentation: "modal" }} />
      <Stack.Screen name="credential" options={{ title: "Credential checker" }} />
      <Stack.Screen name="supplement" options={{ title: "Supplement checker" }} />
      <Stack.Screen name="data-request" options={{ title: "Correction or removal request" }} />
    </Stack>
  );
}
