"use client";
import Link from "next/link";
import { useState } from "react";
import { Bell, BellOff } from "lucide-react";
import type { FollowRequest } from "@truvexa/shared";
import { Button } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { useSessionEmail } from "@/lib/auth";
import { matches, useSubscriptions } from "@/lib/subscriptions";

export function FollowButton({ req, label, size = "sm", next }: { req: FollowRequest; label: string; size?: "sm" | "default"; next?: string }) {
  const { email, ready } = useSessionEmail();
  const { subs, error, loading, setSubs } = useSubscriptions(Boolean(email));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!ready) return null;
  if (!email) {
    return <Button asChild variant="outline" size={size}><Link href={`/login?next=${encodeURIComponent(next ?? (typeof window !== "undefined" ? window.location.pathname : "/"))}`}><Bell className="h-4 w-4" aria-hidden />Sign in to follow</Link></Button>;
  }
  const existing = subs?.find((s) => matches(s, req));

  async function toggle() {
    setBusy(true); setErr(null);
    try {
      if (existing) { await api.unfollow(existing.id); setSubs((subs ?? []).filter((s) => s.id !== existing.id)); }
      else { const s = await api.follow(req); setSubs([...(subs ?? []), s]); }
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button variant={existing ? "secondary" : "outline"} size={size} onClick={toggle} disabled={busy || loading} aria-pressed={Boolean(existing)} aria-label={`${existing ? "Unfollow" : "Follow"}: ${label}`}>
        {existing ? <BellOff className="h-4 w-4" aria-hidden /> : <Bell className="h-4 w-4" aria-hidden />}{existing ? "Unfollow" : "Follow"}{size === "default" ? ` ${label}` : ""}
      </Button>
      {(err || error != null) && <span role="alert" className="text-xs text-red-700">{err ?? errMsg(error)}</span>}
    </span>
  );
}
