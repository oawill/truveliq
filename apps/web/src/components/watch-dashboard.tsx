"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@truvexa/ui";
import { api, useAsync } from "@/lib/api";
import { CATEGORY_LABEL, CATEGORY_ORDER, FREQ_LABEL } from "@/lib/watch";
import { fmtDate } from "@/lib/format";
import { AlertItem, AssessmentRow, NewStudyNote, SourcePanel, UpdateItem } from "./watch-bits";
import { ErrorBox, Loading, Notice } from "./states";

function Sec({ id, title, link, children }: { id: string; title: string; link?: [string, string]; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <div className="flex items-center justify-between gap-2"><h2 id={id} className="text-xl font-bold text-navy-900">{title}</h2>{link && <Link href={link[0]} className="text-sm font-semibold text-teal-800 underline">{link[1]}</Link>}</div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function WatchDashboard() {
  const d = useAsync(() => api.watchDashboard(), []);
  const subs = useAsync(() => api.listSubscriptions(), []);
  const prefs = useAsync(() => api.getWatchPreferences(), []);
  if (d.loading) return <Loading label="Loading Evidence Watch…" />;
  if (d.error || !d.data) return <ErrorBox error={d.error} onRetry={d.reload} />;
  const x = d.data;
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-navy-100 bg-white p-4 text-sm shadow-card">
        <span><strong className="text-lg text-navy-900">{x.followed_count}</strong> followed</span>
        <span>Last checked: {x.last_checked_at ? fmtDate(x.last_checked_at, true) : "not yet"}</span>
        <Link href="/notifications" className="inline-flex items-center gap-1 font-semibold text-teal-800 underline"><Bell className="h-4 w-4" aria-hidden />{x.unread_notifications} unread {x.unread_notifications === 1 ? "notification" : "notifications"}</Link>
        <Button asChild size="sm" variant="outline"><Link href="/evidence-watch/following">Manage following</Link></Button>
      </div>

      <Sec id="alerts" title="Active official safety alerts" link={["/evidence-watch/alerts", "All alerts"]}>
        {x.active_alerts.length === 0 ? <p className="rounded-xl border border-dashed border-navy-200 p-5 text-sm text-navy-800">No active official safety alerts matched to what you follow. This is not a guarantee that none exist; alerts only appear if a source has been checked and matched.</p> : <ul className="space-y-3">{x.active_alerts.map((a) => <AlertItem key={a.id} a={a} />)}</ul>}
      </Sec>

      <Sec id="following" title="What you follow" link={["/evidence-watch/following", "Manage"]}>
        {subs.loading ? <Loading /> : subs.error ? <ErrorBox error={subs.error} onRetry={subs.reload} /> : (subs.data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-navy-200 p-5 text-sm text-navy-800">You aren’t following anything yet. Follow a supplement or a health benefit claim to see relevant research here.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">{(subs.data ?? []).slice(0, 8).map((s) => <li key={s.id} className="flex items-center justify-between rounded-xl border border-navy-100 bg-white px-3 py-2 text-sm"><span className="font-medium text-navy-900">{s.label}</span><span className="text-xs text-navy-600">{s.new_update_count} new</span></li>)}</ul>
        )}
      </Sec>

      <Sec id="updates" title="Latest relevant research" link={["/evidence-watch/updates", "All research updates"]}>
        <NewStudyNote />
        {x.latest_updates.length === 0 ? <p className="mt-3 rounded-xl border border-dashed border-navy-200 p-5 text-sm text-navy-800">No research updates yet.</p> : <ul className="mt-3 space-y-3">{x.latest_updates.map((u) => <UpdateItem key={u.id} u={u} />)}</ul>}
      </Sec>

      <Sec id="changes" title="Evidence assessment changes">
        {x.assessment_changes.length === 0 ? <p className="rounded-xl border border-dashed border-navy-200 p-5 text-sm text-navy-800">No assessment changes yet. Changes appear only after a human reviewer approves them.</p> : <ul className="space-y-3">{x.assessment_changes.map((v) => <li key={v.id} className="list-none"><ul><AssessmentRow v={v} /></ul><Link href={`/supplements/${v.supplement_slug}`} className="text-xs font-semibold text-teal-800 underline">Open {v.supplement_slug}</Link></li>)}</ul>}
      </Sec>

      <Sec id="sources" title="Source status">
        <Notice className="mb-3">A source shows “Connected” only after a real run has succeeded. Otherwise it is pending or in error, with the reason.</Notice>
        <SourcePanel sources={x.sources} />
      </Sec>

      <Sec id="prefs" title="Notification preferences" link={["/settings/notifications", "Change"]}>
        {prefs.loading ? <Loading /> : prefs.error || !prefs.data ? <ErrorBox error={prefs.error} onRetry={prefs.reload} /> : (
          <ul className="space-y-1 text-sm text-navy-800">{CATEGORY_ORDER.map((c) => { const p = prefs.data!.categories[c]; return p ? <li key={c}><span className="font-semibold">{CATEGORY_LABEL[c]}:</span> in-app {p.in_app ? "on" : "off"}, email {FREQ_LABEL[p.email].toLowerCase()}, push {p.push ? "on" : "off"}</li> : null; })}</ul>
        )}
      </Sec>
    </div>
  );
}
