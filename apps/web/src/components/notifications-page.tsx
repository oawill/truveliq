"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Notification, Paginated } from "@truvexa/shared";
import { Badge, Button } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { CATEGORY_LABEL, deepLink } from "@/lib/watch";
import { fmtDate } from "@/lib/format";
import { Empty, ErrorBox, Loading } from "./states";

export function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [data, setData] = useState<Paginated<Notification> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [tries, setTries] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true); setError(null);
    api.listNotifications(unreadOnly).then((d) => live && setData(d)).catch((e) => live && setError(e)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [unreadOnly, tries]);

  async function read(n: Notification) {
    if (n.read_at || !data) return;
    try { await api.markNotificationRead(n.id); setData({ ...data, items: data.items.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) }); } catch (e) { setMsg(errMsg(e)); }
  }
  async function readAll() {
    setMsg(null);
    try { await api.markAllNotificationsRead(); setTries((t) => t + 1); } catch (e) { setMsg(errMsg(e)); }
  }
  async function more() {
    if (!data?.next_cursor) return;
    try { const n = await api.listNotifications(unreadOnly, data.next_cursor); setData({ items: [...data.items, ...n.items], next_cursor: n.next_cursor }); } catch (e) { setMsg(errMsg(e)); }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-teal-700" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />Unread only</label>
        <Button variant="outline" size="sm" onClick={readAll}>Mark all read</Button>
        <Link href="/settings/notifications" className="text-sm font-semibold text-teal-800 underline">Notification settings</Link>
      </div>
      {msg && <p role="alert" className="mt-3 text-sm text-red-700">{msg}</p>}
      <div className="mt-5" aria-live="polite">
        {loading ? <Loading label="Loading notifications…" /> : error || !data ? <ErrorBox error={error} onRetry={() => setTries((t) => t + 1)} /> : data.items.length === 0 ? (
          <Empty title={unreadOnly ? "No unread notifications" : "No notifications yet"}>Follow supplements or claims in Evidence Watch to get updates here.</Empty>
        ) : (
          <>
            <ul className="space-y-3">{data.items.map((n) => (
              <li key={n.id} className={`rounded-xl border p-4 ${n.read_at ? "border-navy-100 bg-white" : "border-teal-300 bg-teal-50/50"}`}>
                <div className="flex flex-wrap items-center gap-2"><Badge variant={n.category === "official_safety_alert" ? "danger" : "neutral"}>{CATEGORY_LABEL[n.category]}</Badge>{!n.read_at && <Badge variant="info">Unread</Badge>}<span className="text-xs text-navy-600">{fmtDate(n.created_at, true)}</span></div>
                <p className="mt-1 font-semibold text-navy-900">{n.title}</p>
                <p className="text-sm text-navy-800">{n.body}</p>
                <div className="mt-2 flex gap-2">
                  <Button asChild size="sm" variant="outline"><Link href={deepLink(n.deep_link)} onClick={() => void read(n)}>Open</Link></Button>
                  {!n.read_at && <Button size="sm" variant="ghost" onClick={() => read(n)}>Mark read</Button>}
                </div>
              </li>
            ))}</ul>
            {data.next_cursor && <Button className="mt-4" variant="outline" onClick={more}>Load more</Button>}
          </>
        )}
      </div>
    </div>
  );
}
