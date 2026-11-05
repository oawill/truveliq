"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Paginated } from "@truvexa/shared";
import { errMsg } from "@/lib/api";

/** Cursor-paginated list that resets when `deps` change. */
export function usePaged<T>(fetcher: (cursor?: string) => Promise<Paginated<T>>, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [moreErr, setMoreErr] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const f = useRef(fetcher);
  f.current = fetcher;
  useEffect(() => {
    let live = true;
    setLoading(true); setError(null);
    f.current().then((p) => { if (live) { setItems(p.items); setNext(p.next_cursor); } }).catch((e) => live && setError(e)).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tries]);
  const more = useCallback(async () => {
    if (!next) return;
    setMoreErr(null);
    try { const p = await f.current(next); setItems((i) => [...i, ...p.items]); setNext(p.next_cursor); } catch (e) { setMoreErr(errMsg(e)); }
  }, [next]);
  return { items, next, loading, error, moreErr, more, retry: () => setTries((t) => t + 1) };
}
