import { createClient } from "@truvexa/shared";
import { API_URL } from "@/lib/env";

/** Anonymous API client for server components (public endpoints only). */
export const serverApi = createClient({ baseUrl: API_URL, getToken: () => null });

export type Fetched<T> = { data: T | null; failed: boolean };

/** Resolves with the data, or `failed: true` on error or after `ms`, so pages still render when the API is down. */
export async function fetchSafe<T>(p: Promise<T>, ms = 2500): Promise<Fetched<T>> {
  p.catch(() => undefined);
  const timeout = new Promise<Fetched<T>>((r) => setTimeout(() => r({ data: null, failed: true }), ms));
  const ok = p.then((data) => ({ data, failed: false }) as Fetched<T>).catch(() => ({ data: null, failed: true }) as Fetched<T>);
  return Promise.race([ok, timeout]);
}
