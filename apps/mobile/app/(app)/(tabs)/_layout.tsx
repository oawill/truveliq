import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../../src/theme";
import { NotificationBell } from "../../../src/ui/Watch";

const tab = (title: string, icon: keyof typeof Ionicons.glyphMap, iconOff: keyof typeof Ionicons.glyphMap) => ({
  title,
  tabBarAccessibilityLabel: `${title} tab`,
  tabBarIcon: ({ color, focused, size }: { color: unknown; focused: boolean; size: number }) => <Ionicons name={focused ? icon : iconOff} size={size} color={color as string} />,
});

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: colors.tealDark, tabBarInactiveTintColor: colors.textMuted,
      tabBarLabelStyle: { fontSize: 12, fontWeight: "600" }, tabBarStyle: { minHeight: 56 },
      headerShadowVisible: false, headerRight: () => <NotificationBell />, headerTitleStyle: { color: colors.navy }, sceneStyle: { backgroundColor: colors.bg },
    }}>
      <Tabs.Screen name="index" options={tab("Home", "home", "home-outline")} />
      <Tabs.Screen name="watch" options={tab("Watch", "eye", "eye-outline")} />
      <Tabs.Screen name="community" options={tab("Community", "people", "people-outline")} />
      <Tabs.Screen name="tools" options={tab("Tools", "construct", "construct-outline")} />
      <Tabs.Screen name="profile" options={tab("Profile", "person", "person-outline")} />
      {/* History and Saved stay routable; reached from Home. */}
      <Tabs.Screen name="history" options={{ href: null, title: "History" }} />
      <Tabs.Screen name="saved" options={{ href: null, title: "Saved" }} />
    </Tabs>
  );
}
