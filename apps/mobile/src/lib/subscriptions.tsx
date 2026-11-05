import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { FollowRequest, WatchSubscription } from "@truvexa/shared";
import { useAuth } from "./auth";
import { errMsg } from "./format";
import { sameTarget } from "./watch";

interface SubsState {
  subs: WatchSubscription[];
  loading: boolean;
  error: string | null;
  reload(): Promise<void>;
  find(r: FollowRequest): WatchSubscription | undefined;
  follow(r: FollowRequest): Promise<void>;
  unfollow(id: string): Promise<void>;
}
const Ctx = createContext<SubsState | null>(null);

export function SubscriptionsProvider({ children }: { children: React.ReactNode }) {
  const { api } = useAuth();
  const [subs, setSubs] = useState<WatchSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try { setSubs(await api.listSubscriptions()); } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [api]);
  useEffect(() => { void reload(); }, [reload]);

  const value = useMemo<SubsState>(() => ({
    subs, loading, error, reload,
    find: (r) => subs.find((s) => sameTarget(s, r)),
    follow: async (r) => { const s = await api.follow(r); setSubs((p) => (p.some((x) => x.id === s.id) ? p : [s, ...p])); },
    unfollow: async (id) => { await api.unfollow(id); setSubs((p) => p.filter((x) => x.id !== id)); },
  }), [subs, loading, error, reload, api]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useSubscriptions(): SubsState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSubscriptions outside provider");
  return v;
}
