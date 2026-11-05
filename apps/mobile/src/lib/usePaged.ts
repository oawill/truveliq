import { useCallback, useEffect, useRef, useState } from "react";
import type { Paginated } from "@truvexa/shared";
import { errMsg } from "./format";

/** Cursor pagination that resets whenever `deps` change. `fetchPage` must be stable for those deps. */
export function usePaged<T>(fetchPage: (cursor?: string) => Promise<Paginated<T>>) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const load = useCallback(async (from?: string) => {
    const my = ++seq.current;
    setLoading(true); setError(null);
    try {
      const p = await fetchPage(from);
      if (my !== seq.current) return;
      setItems((prev) => (from ? [...prev, ...p.items] : p.items)); setCursor(p.next_cursor);
    } catch (e) { if (my === seq.current) setError(errMsg(e)); } finally { if (my === seq.current) setLoading(false); }
  }, [fetchPage]);
  useEffect(() => { void load(); }, [load]);
  return { items, cursor, loading, error, reload: () => load(), more: () => (cursor ? load(cursor) : Promise.resolve()) };
}
