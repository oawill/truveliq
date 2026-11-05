"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, TruveliqApiError } from "@truvexa/shared";
import { API_URL } from "@/lib/env";
import { getAccessToken } from "@/lib/auth";

export const api = createClient({ baseUrl: API_URL, getToken: getAccessToken });

/** Friendly message for any thrown error. */
export function errMsg(e: unknown): string {
  if (e instanceof TruveliqApiError) {
    if (e.status === 401) return "Your session has expired or you are not signed in. Please log in again.";
    if (e.status === 403) return "You do not have permission to do that.";
    return e.message || `Request failed (${e.status}).`;
  }
  if (e instanceof TypeError) return `Cannot reach the Truveliq API (${API_URL}). Please check your connection or try again shortly.`;
  if (e instanceof Error) return e.message;
  return "Something went wrong. Please try again.";
}

export function isAuthError(e: unknown) {
  return e instanceof TruveliqApiError && e.status === 401;
}

/**
 * Authenticated fetch for admin endpoints, which are not part of the shared typed client.
 * The only place an API path prefix is built by hand (admin base path per docs/api-contracts.md).
 */
const ADMIN_BASE = "/api/v1/admin";
export async function adminApi<R = unknown>(method: string, path: string, body?: unknown): Promise<R> {
  const token = await getAccessToken();
  const res = await fetch(`${API_URL}${ADMIN_BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let code = "http_error";
    let message = res.statusText || `HTTP ${res.status}`;
    try {
      const j = await res.json();
      code = j?.error?.code ?? code;
      message = j?.error?.message ?? message;
    } catch {}
    throw new TruveliqApiError(res.status, code, message);
  }
  if (res.status === 204) return undefined as R;
  return (await res.json()) as R;
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fnRef.current());
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void run(); }, deps);
  return { data, error, loading, reload: run, setData };
}
