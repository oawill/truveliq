"use client";
import { useState } from "react";
import Link from "next/link";
import type { ChangeType, MonitoredSource, SafetyAlert } from "@truvexa/shared";
import { TruveliqApiError } from "@truvexa/shared";
import { Button, Input, Label, Select } from "@truvexa/ui";
import { api, useAsync } from "@/lib/api";
import { usePaged } from "@/lib/paged";
import { CHANGE_LABEL, SOURCE_LABEL } from "@/lib/watch";
import { AlertItem, NewStudyNote, UpdateItem } from "./watch-bits";
import { Empty, ErrorBox, Loading } from "./states";

function Filters({ children, onSubmit }: { children: React.ReactNode; onSubmit: () => void }) {
  return <form role="search" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="flex flex-wrap items-end gap-4 rounded-2xl border border-navy-100 bg-navy-50/50 p-4">{children}</form>;
}

export function UpdatesList() {
  const [q, setQ] = useState(""); const [applied, setApplied] = useState("");
  const [source, setSource] = useState<MonitoredSource | "">("");
  const [change, setChange] = useState<ChangeType | "">("");
  const [supp, setSupp] = useState("");
  const [followed, setFollowed] = useState(false);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const supps = useAsync(() => api.listSupplements(), []);
  const list = usePaged((cursor) => api.listResearchUpdates({ q: applied || undefined, source: source || undefined, change_type: change || undefined, supplement: supp || undefined, followed_only: followed || undefined, sort, cursor }), [applied, source, change, supp, followed, sort]);
  return (
    <div className="space-y-5">
      <NewStudyNote />
      <Filters onSubmit={() => setApplied(q.trim())}>
        <div><Label htmlFor="u-q">Search</Label><Input id="u-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or keyword" /></div>
        <div><Label htmlFor="u-src">Source</Label><Select id="u-src" value={source} onChange={(e) => setSource(e.target.value as MonitoredSource | "")}><option value="">All sources</option>{(Object.keys(SOURCE_LABEL) as MonitoredSource[]).map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</Select></div>
        <div><Label htmlFor="u-ch">Change type</Label><Select id="u-ch" value={change} onChange={(e) => setChange(e.target.value as ChangeType | "")}><option value="">All types</option>{(Object.keys(CHANGE_LABEL) as ChangeType[]).map((s) => <option key={s} value={s}>{CHANGE_LABEL[s]}</option>)}</Select></div>
        <div><Label htmlFor="u-sp">Supplement</Label><Select id="u-sp" value={supp} onChange={(e) => setSupp(e.target.value)}><option value="">All supplements</option>{(supps.data?.items ?? []).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</Select></div>
        <div><Label htmlFor="u-so">Sort</Label><Select id="u-so" value={sort} onChange={(e) => setSort(e.target.value as "newest" | "oldest")}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></Select></div>
        <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-teal-700" checked={followed} onChange={(e) => setFollowed(e.target.checked)} />Followed only</label>
        <Button type="submit">Search</Button>
      </Filters>
      <div aria-live="polite">
        {list.loading ? <Loading label="Loading research updates…" /> : list.error ? <ErrorBox error={list.error} onRetry={list.retry} /> : list.items.length === 0 ? <Empty title="No research updates found">Nothing matches these filters, or no sources have been ingested yet.</Empty> : (
          <>
            <ul className="space-y-3">{list.items.map((u) => <UpdateItem key={u.id} u={u} />)}</ul>
            {list.moreErr && <p role="alert" className="mt-3 text-sm text-red-700">{list.moreErr}</p>}
            {list.next && <Button className="mt-4" variant="outline" onClick={list.more}>Load more</Button>}
          </>
        )}
      </div>
    </div>
  );
}

export function AlertsList() {
  const [q, setQ] = useState(""); const [applied, setApplied] = useState("");
  const [status, setStatus] = useState("");
  const [authority, setAuthority] = useState("");
  const [followed, setFollowed] = useState(false);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const list = usePaged((cursor) => api.listSafetyAlerts({ q: applied || undefined, status: status || undefined, followed_only: followed || undefined, sort, cursor }), [applied, status, followed, sort]);
  // Authority / jurisdiction filter is applied to loaded items (the API has no parameter for it).
  const authorities = Array.from(new Set(list.items.map((a) => `${a.authority} (${a.jurisdiction})`)));
  const items = list.items.filter((a: SafetyAlert) => !authority || `${a.authority} (${a.jurisdiction})` === authority);
  const ordered = [...items].sort((a, b) => Number(b.status === "active") - Number(a.status === "active"));
  return (
    <div className="space-y-5">
      <Filters onSubmit={() => setApplied(q.trim())}>
        <div><Label htmlFor="a-q">Search</Label><Input id="a-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product, ingredient or reason" /></div>
        <div><Label htmlFor="a-st">Status</Label><Select id="a-st" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="superseded">Superseded</option><option value="expired">Expired</option><option value="withdrawn">Withdrawn</option></Select></div>
        <div><Label htmlFor="a-au">Authority / jurisdiction</Label><Select id="a-au" value={authority} onChange={(e) => setAuthority(e.target.value)}><option value="">All (loaded)</option>{authorities.map((a) => <option key={a} value={a}>{a}</option>)}</Select></div>
        <div><Label htmlFor="a-so">Sort</Label><Select id="a-so" value={sort} onChange={(e) => setSort(e.target.value as "newest" | "oldest")}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></Select></div>
        <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-teal-700" checked={followed} onChange={(e) => setFollowed(e.target.checked)} />Followed only</label>
        <Button type="submit">Search</Button>
      </Filters>
      <div aria-live="polite">
        {list.loading ? <Loading label="Loading alerts…" /> : list.error ? <ErrorBox error={list.error} onRetry={list.retry} /> : ordered.length === 0 ? <Empty title="No safety alerts found">Nothing matches these filters, or no alert sources have been ingested yet.</Empty> : (
          <>
            <ul className="space-y-3">{ordered.map((a) => <AlertItem key={a.id} a={a} />)}</ul>
            {list.moreErr && <p role="alert" className="mt-3 text-sm text-red-700">{list.moreErr}</p>}
            {list.next && <Button className="mt-4" variant="outline" onClick={list.more}>Load more</Button>}
          </>
        )}
      </div>
    </div>
  );
}

export function AlertDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useAsync(() => api.getSafetyAlert(id), [id]);
  if (loading) return <Loading label="Loading alert…" />;
  if (error instanceof TruveliqApiError && error.status === 404) return <Empty title="Alert not found" action={<Button asChild><Link href="/evidence-watch/alerts">All alerts</Link></Button>}>We couldn’t find that alert.</Empty>;
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <div className="space-y-4">
      <Link href="/evidence-watch/alerts" className="text-sm font-semibold text-teal-800 underline">← All safety alerts</Link>
      <ul><AlertItem a={data} detail /></ul>
      <p className="text-xs text-navy-700">Truveliq republishes official notices for convenience. The authority’s own notice is the source of truth. This is not medical advice; ask a pharmacist or doctor about any product you use.</p>
    </div>
  );
}
