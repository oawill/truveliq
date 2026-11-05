"use client";
import { useEffect, useState } from "react";
import { DEV_AUTH_ENABLED, DEV_COOKIE, HAS_SUPABASE, SITE_URL } from "@/lib/env";
import { getSupabase } from "@/lib/supabase/client";

function readDevCookie(): string | null {
  if (!DEV_AUTH_ENABLED || typeof document === "undefined") return null;
  const m = document.cookie.split("; ").find((c) => c.startsWith(`${DEV_COOKIE}=`));
  if (!m) return null;
  const v = decodeURIComponent(m.slice(DEV_COOKIE.length + 1));
  return v.startsWith("dev:") ? v : null;
}

export const authConfigured = HAS_SUPABASE || DEV_AUTH_ENABLED;

/** Bearer token for the API (Supabase access token, or dev:<email> in local dev). */
export async function getAccessToken(): Promise<string | null> {
  if (HAS_SUPABASE) {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.access_token ?? null;
  }
  return readDevCookie();
}

export async function getSessionEmail(): Promise<string | null> {
  if (HAS_SUPABASE) {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.user.email ?? null;
  }
  const c = readDevCookie();
  return c ? c.slice(4) : null;
}

function setDevSession(email: string) {
  document.cookie = `${DEV_COOKIE}=${encodeURIComponent(`dev:${email.trim().toLowerCase()}`)}; path=/; SameSite=Lax; max-age=${60 * 60 * 24 * 7}`;
}

export async function signIn(email: string, password: string): Promise<void> {
  if (HAS_SUPABASE) {
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    return;
  }
  if (DEV_AUTH_ENABLED) return setDevSession(email);
  throw new Error("Authentication is not configured on this deployment.");
}

/** Returns true when a session exists immediately, false when email confirmation is required. */
export async function signUp(email: string, password: string): Promise<boolean> {
  if (HAS_SUPABASE) {
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin || SITE_URL}/auth/callback?next=/dashboard` },
    });
    if (error) throw new Error(error.message);
    return Boolean(data.session);
  }
  if (DEV_AUTH_ENABLED) {
    setDevSession(email);
    return true;
  }
  throw new Error("Authentication is not configured on this deployment.");
}

export async function signOut(): Promise<void> {
  if (HAS_SUPABASE) await getSupabase().auth.signOut();
  if (typeof document !== "undefined") document.cookie = `${DEV_COOKIE}=; path=/; max-age=0`;
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (!HAS_SUPABASE) {
    if (DEV_AUTH_ENABLED) return;
    throw new Error("Authentication is not configured on this deployment.");
  }
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
  });
  if (error) throw new Error(error.message);
}

export async function updatePassword(password: string): Promise<void> {
  if (!HAS_SUPABASE) throw new Error("Password changes need Supabase authentication (not available for local dev sessions).");
  const { error } = await getSupabase().auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

export async function oauth(provider: "google" | "apple"): Promise<void> {
  if (!HAS_SUPABASE) throw new Error("Social sign-in requires Supabase.");
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
  });
  if (error) throw new Error(error.message);
}

export function useSessionEmail() {
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    getSessionEmail().then((e) => {
      if (active) {
        setEmail(e);
        setReady(true);
      }
    });
    if (HAS_SUPABASE) {
      const { data } = getSupabase().auth.onAuthStateChange((_e, s) => active && setEmail(s?.user.email ?? null));
      return () => {
        active = false;
        data.subscription.unsubscribe();
      };
    }
    return () => {
      active = false;
    };
  }, []);
  return { email, ready };
}
