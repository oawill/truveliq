export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const SOCIAL_AUTH = process.env.NEXT_PUBLIC_SOCIAL_AUTH === "true";

/**
 * Dev auth is only possible outside production builds, when explicitly enabled,
 * and when Supabase is NOT configured. NODE_ENV is inlined at build time, so
 * this evaluates to constant `false` in production bundles.
 */
export const DEV_AUTH_ENABLED =
  process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEV_AUTH === "true" && !HAS_SUPABASE;

// Legacy internal identifier, intentionally unchanged so existing local dev sessions keep working.
export const DEV_COOKIE = "truvexa_dev";
