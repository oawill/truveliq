import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Truveliq",
  // slug, bundle identifier and Android package intentionally keep the original "truvexa" name (see README: EAS/Expo project linkage, installed builds, push config).
  slug: "truvexa",
  // "truveliq" is primary; "truvexa" stays so existing truvexa://check?url= links keep working.
  scheme: ["truveliq", "truvexa"],
  icon: "./assets/icon.png",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "com.cicerah.truvexa",
    supportsTablet: true,
    infoPlist: {
      NSPhotoLibraryUsageDescription: "Truveliq uses a photo you choose to read a supplement label. It is optional.",
      NSCameraUsageDescription: "Truveliq can photograph a supplement label so the ingredients can be read. It is optional.",
    },
  },
  android: {
    package: "com.cicerah.truvexa",
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-foreground.png",
      monochromeImage: "./assets/adaptive-monochrome.png",
      backgroundColor: "#0B1F3B",
    },
  },
  web: { bundler: "metro", output: "single", favicon: "./assets/favicon.png" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-sharing",
    "expo-font",
    ["expo-splash-screen", { image: "./assets/splash-icon.png", backgroundColor: "#FFFFFF", imageWidth: 200, resizeMode: "contain" }],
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
