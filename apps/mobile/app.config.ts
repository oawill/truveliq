import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "TRUVEXA",
  slug: "truvexa",
  scheme: "truvexa",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "com.cicerah.truvexa",
    supportsTablet: true,
    infoPlist: {
      NSPhotoLibraryUsageDescription: "TRUVEXA uses a photo you choose to read a supplement label. It is optional.",
      NSCameraUsageDescription: "TRUVEXA can photograph a supplement label so the ingredients can be read. It is optional.",
    },
  },
  android: {
    package: "com.cicerah.truvexa",
  },
  web: { bundler: "metro", output: "single" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-sharing",
    "expo-font",
    "expo-image-picker",
    ["expo-notifications", { color: "#0F8F7E" }],
  ],
  experiments: { typedRoutes: false },
  extra: {
    // Public (EXPO_PUBLIC_*) values are inlined at build time; listed here for visibility only.
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    // Required for Expo push tokens (create with `eas init`).
    eas: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ? { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID } : undefined,
  },
};

export default config;
