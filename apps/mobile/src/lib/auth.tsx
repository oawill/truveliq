import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient, type TruveliqClient } from "@truvexa/shared";
import { API_URL, DEV_AUTH_ENABLED } from "./config";
import { supabase } from "./supabase";
import { secureStorage } from "./storage";
import { disablePush } from "./push";

const DEV_KEY = "truvexa.dev_email";
// Module-level so the stable API client can read the current dev identity without render-time ref access.
let devEmail: string | null = null;

interface AuthState {
  loading: boolean;
  email: string | null;
  signedIn: boolean;
  mode: "supabase" | "dev" | "unconfigured";
  api: TruveliqClient;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>;
  resetPassword(email: string): Promise<void>;
  devSignIn(email: string): Promise<void>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (!alive) return;
        setEmail(data.session?.user.email ?? null);
      } else if (DEV_AUTH_ENABLED) {
        const e = await secureStorage.getItem(DEV_KEY);
        if (!alive) return;
        devEmail = e;
        setEmail(e);
      }
      setLoading(false);
    })();
    const sub = supabase?.auth.onAuthStateChange((_evt, session) => {
      setEmail(session?.user.email ?? null);
    });
    return () => { alive = false; sub?.data.subscription.unsubscribe(); };
  }, []);

  const api = useMemo(
    () =>
      createClient({
        baseUrl: API_URL,
        getToken: async () => {
          if (supabase) {
            // getSession refreshes an expiring token automatically.
            const { data } = await supabase.auth.getSession();
            return data.session?.access_token ?? null;
          }
          if (DEV_AUTH_ENABLED && devEmail) return `dev:${devEmail}`;
          return null;
        },
      }),
    [],
  );

  const signIn = useCallback(async (e: string, password: string) => {
    if (!supabase) throw new Error("Sign-in is not configured for this build.");
    const { error } = await supabase.auth.signInWithPassword({ email: e.trim(), password });
    if (error) throw new Error(error.message);
  }, []);
  const signUp = useCallback(async (e: string, password: string) => {
    if (!supabase) throw new Error("Sign-up is not configured for this build.");
    const { data, error } = await supabase.auth.signUp({ email: e.trim(), password });
    if (error) throw new Error(error.message);
    return { needsConfirmation: !data.session };
  }, []);
  const resetPassword = useCallback(async (e: string) => {
    if (!supabase) throw new Error("Password reset is not configured for this build.");
    const { error } = await supabase.auth.resetPasswordForEmail(e.trim());
    if (error) throw new Error(error.message);
  }, []);
  const devSignIn = useCallback(async (e: string) => {
    if (!DEV_AUTH_ENABLED) throw new Error("Dev sign-in is disabled.");
    const clean = e.trim().toLowerCase();
    await secureStorage.setItem(DEV_KEY, clean);
    devEmail = clean;
    setEmail(clean);
  }, []);
  const signOut = useCallback(async () => {
    // Unregister this device from push while we still have a valid session.
    await disablePush(api);
    if (supabase) await supabase.auth.signOut();
    devEmail = null;
    await secureStorage.removeItem(DEV_KEY);
    setEmail(null);
  }, [api]);

  const value: AuthState = {
    loading, email, signedIn: !!email,
    mode: supabase ? "supabase" : DEV_AUTH_ENABLED ? "dev" : "unconfigured",
    api, signIn, signUp, resetPassword, devSignIn, signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
