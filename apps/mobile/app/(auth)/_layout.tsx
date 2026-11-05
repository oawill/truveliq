import { Stack } from "expo-router";
import { colors } from "../../src/theme";

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerTintColor: colors.navy, headerTitleStyle: { color: colors.navy }, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ title: "Sign in" }} />
      <Stack.Screen name="register" options={{ title: "Create account" }} />
      <Stack.Screen name="forgot" options={{ title: "Reset password" }} />
    </Stack>
  );
}
