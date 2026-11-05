"use client";
import { useCallback, useEffect, useState } from "react";
import type { FollowRequest, WatchSubscription } from "@truvexa/shared";
import { api } from "@/lib/api";

export function matches(s: WatchSubscription, r: FollowRequest): boolean {
  if (s.target_type !== r.target_type) return false;
  switch (r.target_type) {
    case "ingredient": case "product": return s.supplement_slug === (r.supplement_slug ?? null);
    case "benefit_claim": return (s.benefit ?? "").toLowerCase() === (r.benefit ?? "").toLowerCase() && (s.supplement_slug ?? null) === (r.supplement_slug ?? null);
    case "analyzed_claim": return s.analysis_id === (r.analysis_id ?? null) && (s.claim_id ?? null) === (r.claim_id ?? null);
  }
}

/** Loads the signed-in user's subscriptions (only when `enabled`). */
export function useSubscriptions(enabled: boolean) {
  const [subs, setSubs] = useState<WatchSubscription[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(enabled);
  const refresh = useCallback(async () => {
    setLoading(true); setError(null);
    try { setSubs(await api.listSubscriptions()); } catch (e) { setError(e); } finally { setLoading(false); }
  }, []);
  useEffect(() => { if (enabled) void refresh(); else setLoading(false); }, [enabled, refresh]);
  return { subs, error, loading, refresh, setSubs };
}
