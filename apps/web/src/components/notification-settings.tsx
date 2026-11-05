"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { DeliveryFrequency, NotificationCategory, WatchNotificationPreferences } from "@truvexa/shared";
import { Button, Input, Label, Select } from "@truvexa/ui";
import { api, errMsg, useAsync } from "@/lib/api";
import { CATEGORY_LABEL, CATEGORY_ORDER, FREQ_LABEL } from "@/lib/watch";
import { ErrorBox, Loading, Notice } from "./states";

export function NotificationSettings() {
  const { data, error, loading, reload } = useAsync(() => api.getWatchPreferences(), []);
  const [p, setP] = useState<WatchNotificationPreferences | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (data) setP(data); }, [data]);
  if (loading) return <Loading label="Loading preferences…" />;
  if (error || !p) return <ErrorBox error={error} onRetry={reload} />;

  const setCat = (c: NotificationCategory, patch: Partial<WatchNotificationPreferences["categories"][NotificationCategory]>) => setP({ ...p, categories: { ...p.categories, [c]: { ...p.categories[c], ...patch } } });
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null); setMsg(null);
    try { setP(await api.updateWatchPreferences(p!)); setMsg("Preferences saved."); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
  return (
    <form onSubmit={save} className="space-y-6">
      <Notice>Defaults if you haven’t chosen: official safety alerts can notify you immediately, and research updates arrive as a weekly digest. The values below are what is currently set for you. Email is only marked as sent when our email provider confirms it.</Notice>
      {CATEGORY_ORDER.map((c) => { const cp = p.categories[c]; if (!cp) return null; return (
        <fieldset key={c} className="rounded-2xl border border-navy-100 bg-white p-4">
          <legend className="px-1 text-base font-semibold text-navy-900">{CATEGORY_LABEL[c]}</legend>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-teal-700" checked={cp.in_app} onChange={(e) => setCat(c, { in_app: e.target.checked })} />In-app</label>
            <div><Label htmlFor={`em-${c}`}>Email</Label><Select id={`em-${c}`} value={cp.email} onChange={(e) => setCat(c, { email: e.target.value as DeliveryFrequency })}>{(Object.keys(FREQ_LABEL) as DeliveryFrequency[]).map((f) => <option key={f} value={f}>{FREQ_LABEL[f]}</option>)}</Select></div>
            <div><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-teal-700" checked={cp.push} onChange={(e) => setCat(c, { push: e.target.checked })} />Push</label><p className="mt-1 text-xs text-navy-600">Push notifications are delivered through the Truveliq mobile app.</p></div>
          </div>
        </fieldset>); })}
      <div className="max-w-sm"><Label htmlFor="tz">Timezone (for digests)</Label><Input id="tz" value={p.timezone ?? ""} onChange={(e) => setP({ ...p, timezone: e.target.value || null })} placeholder={tz || "e.g. Europe/London"} />{tz && !p.timezone && <button type="button" className="mt-1 text-xs font-semibold text-teal-800 underline" onClick={() => setP({ ...p, timezone: tz })}>Use my browser’s timezone ({tz})</button>}</div>
      <div role="status" aria-live="polite" className="text-sm">{msg && <span className="text-emerald-800">{msg}</span>}{err && <span role="alert" className="text-red-700">{err}</span>}</div>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save preferences"}</Button><Button asChild variant="ghost"><Link href="/settings">Back to settings</Link></Button></div>
    </form>
  );
}
