export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL ?? "https://truvexa-web.vercel.app").replace(/\/$/, "");
export const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
/**
 * Dev sign-in is possible ONLY in dev bundles (__DEV__ is false in release builds, so this constant is
 * statically false there), only when explicitly enabled, and only when Supabase is not configured.
 */
export const DEV_AUTH_ENABLED: boolean =
  __DEV__ && process.env.EXPO_PUBLIC_DEV_AUTH === "true" && !HAS_SUPABASE;
