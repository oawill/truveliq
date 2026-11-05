"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { AnalysisJob, FollowRequest, FollowTargetType, SupplementSummary, WatchSubscription } from "@truvexa/shared";
import { Button, Input, Label, Select } from "@truvexa/ui";
import { api, errMsg, useAsync } from "@/lib/api";
import { TARGET_LABEL } from "@/lib/watch";
import { fmtDate } from "@/lib/format";
import { Empty, ErrorBox, Loading, Notice } from "./states";

const PAGE = 10;

export function Following() {
  const { data, error, loading, reload, setData } = useAsync(() => api.listSubscriptions(), []);
  const [type, setType] = useState<FollowTargetType | "">("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"newest" | "name" | "updates">("newest");
  const [shown, setShown] = useState(PAGE);
  const [msg, setMsg] = useState<string | null>(null);

  const items = useMemo(() => {
    const l = (data ?? []).filter((s) => (!type || s.target_type === type) && (!q || s.label.toLowerCase().includes(q.toLowerCase())));
    return l.sort((a, b) => sort === "name" ? a.label.localeCompare(b.label) : sort === "updates" ? b.new_update_count - a.new_update_count : b.created_at.localeCompare(a.created_at));
  }, [data, type, q, sort]);

  async function unfollow(s: WatchSubscription) {
    setMsg(null);
    try { await api.unfollow(s.id); setData((data ?? []).filter((x) => x.id !== s.id)); } catch (e) { setMsg(errMsg(e)); }
  }

  return (
    <div className="space-y-8">
      <AddFollow onAdded={(s) => setData([...(data ?? []).filter((x) => x.id !== s.id), s])} />
      <section aria-labelledby="fl-h">
        <h2 id="fl-h" className="text-xl font-bold text-navy-900">Your followed items</h2>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <div><Label htmlFor="f-q">Search</Label><Input id="f-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} /></div>
          <div><Label htmlFor="f-t">Type</Label><Select id="f-t" value={type} onChange={(e) => { setType(e.target.value as FollowTargetType | ""); setShown(PAGE); }}><option value="">All types</option>{(Object.keys(TARGET_LABEL) as FollowTargetType[]).map((t) => <option key={t} value={t}>{TARGET_LABEL[t]}</option>)}</Select></div>
          <div><Label htmlFor="f-s">Sort</Label><Select id="f-s" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="newest">Recently followed</option><option value="name">Name</option><option value="updates">Most new updates</option></Select></div>
        </div>
        {msg && <p role="alert" className="mt-3 text-sm text-red-700">{msg}</p>}
        <div className="mt-4" aria-live="polite">
          {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : items.length === 0 ? <Empty title={(data ?? []).length === 0 ? "You aren’t following anything yet" : "No matches"}>{(data ?? []).length === 0 ? "Use the form above to follow a supplement, benefit claim, or an analyzed claim." : "Try different filters."}</Empty> : (
            <>
              <ul className="space-y-2">{items.slice(0, shown).map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white p-3">
                  <div><p className="font-semibold text-navy-900">{s.supplement_slug ? <Link href={`/supplements/${s.supplement_slug}`} className="hover:underline">{s.label}</Link> : s.analysis_id ? <Link href={`/report/${s.analysis_id}`} className="hover:underline">{s.label}</Link> : s.label}</p>
                    <p className="text-xs text-navy-600">{TARGET_LABEL[s.target_type]} · followed {fmtDate(s.created_at)} · last checked {s.last_checked_at ? fmtDate(s.last_checked_at, true) : "not yet"} · {s.new_update_count} new</p></div>
                  <Button size="sm" variant="outline" onClick={() => unfollow(s)}>Unfollow</Button>
                </li>))}</ul>
              {items.length > shown && <Button className="mt-3" variant="outline" onClick={() => setShown((n) => n + PAGE)}>Load more</Button>}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function AddFollow({ onAdded }: { onAdded: (s: WatchSubscription) => void }) {
  const [kind, setKind] = useState<"supplement" | "benefit" | "analyzed">("supplement");
  const [supTarget, setSupTarget] = useState<"ingredient" | "product">("ingredient");
  const [sq, setSq] = useState(""); const [sresults, setSresults] = useState<SupplementSummary[] | null>(null);
  const [benefit, setBenefit] = useState("");
  const [jobs, setJobs] = useState<AnalysisJob[] | null>(null); const [jobId, setJobId] = useState("");
  const [claims, setClaims] = useState<{ id: string; text: string }[] | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);

  async function run<T>(fn: () => Promise<T>) { setBusy(true); setErr(null); setOk(null); try { return await fn(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); } }
  async function add(r: FollowRequest) { const s = await run(() => api.follow(r)); if (s) { onAdded(s); setOk(`Now following “${s.label}”.`); } }

  return (
    <section aria-labelledby="add-h" className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
      <h2 id="add-h" className="text-lg font-bold text-navy-900">Follow something new</h2>
      <Notice className="mt-3">Don’t enter medical history. Follow general topics only.</Notice>
      <div className="mt-4 max-w-sm"><Label htmlFor="ak">What do you want to follow?</Label>
        <Select id="ak" value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setErr(null); setOk(null); }}>
          <option value="supplement">An ingredient or product (from the directory)</option><option value="benefit">A health benefit claim (free text)</option><option value="analyzed">A claim I previously analyzed</option>
        </Select></div>

      {kind === "supplement" && (
        <div className="mt-4 space-y-3">
          <div className="max-w-sm"><Label htmlFor="at">Follow as</Label><Select id="at" value={supTarget} onChange={(e) => setSupTarget(e.target.value as typeof supTarget)}><option value="ingredient">Ingredient</option><option value="product">Product</option></Select></div>
          <form role="search" className="flex max-w-xl gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => api.listSupplements(sq.trim() || undefined)); if (r) setSresults(r.items); }}>
            <div className="flex-1"><Label htmlFor="asq" className="sr-only">Search the supplement directory</Label><Input id="asq" type="search" value={sq} onChange={(e) => setSq(e.target.value)} placeholder="Search by name or ingredient" /></div><Button type="submit" disabled={busy}>Search</Button>
          </form>
          {sresults && (sresults.length === 0 ? <p className="text-sm text-navy-700">No supplements found.</p> : <ul className="space-y-2">{sresults.map((s) => <li key={s.slug} className="flex items-center justify-between rounded-lg bg-navy-50 px-3 py-2 text-sm"><span>{s.name}</span><Button size="sm" disabled={busy} onClick={() => add({ target_type: supTarget, supplement_slug: s.slug })}>Follow</Button></li>)}</ul>)}
        </div>
      )}

      {kind === "benefit" && (
        <form className="mt-4 flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); if (benefit.trim().length < 3) return setErr("Describe the benefit (e.g. “sleep quality”)."); void add({ target_type: "benefit_claim", benefit: benefit.trim() }); }}>
          <div className="flex-1"><Label htmlFor="ab" className="sr-only">Health benefit claim</Label><Input id="ab" value={benefit} onChange={(e) => setBenefit(e.target.value)} placeholder="e.g. sleep quality" /></div><Button type="submit" disabled={busy}>Follow</Button>
        </form>
      )}

      {kind === "analyzed" && (
        <div className="mt-4 space-y-3">
          {!jobs ? <Button variant="outline" disabled={busy} onClick={async () => { const r = await run(() => api.listAnalyses()); if (r) setJobs(r.items.filter((j) => j.status === "completed")); }}>Load my completed analyses</Button> : jobs.length === 0 ? <p className="text-sm text-navy-700">You have no completed analyses yet. <Link href="/check" className="underline">Check a claim</Link>.</p> : (
            <>
              <div className="max-w-xl"><Label htmlFor="aj">Analysis</Label>
                <Select id="aj" value={jobId} onChange={async (e) => { setJobId(e.target.value); setClaims(null); if (e.target.value) { const r = await run(() => api.getReport(e.target.value)); if (r) setClaims(r.claims.map((c) => ({ id: c.id, text: c.claim_text }))); } }}>
                  <option value="">Choose an analysis…</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.url.slice(0, 70)} ({fmtDate(j.created_at)})</option>)}
                </Select></div>
              {claims && (claims.length === 0 ? <p className="text-sm text-navy-700">That report has no claims.</p> : <ul className="space-y-2">{claims.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-navy-50 px-3 py-2 text-sm"><span>“{c.text}”</span><Button size="sm" disabled={busy} onClick={() => add({ target_type: "analyzed_claim", analysis_id: jobId, claim_id: c.id })}>Follow</Button></li>)}</ul>)}
            </>
          )}
        </div>
      )}
      <div role="status" aria-live="polite" className="mt-3 text-sm">{ok && <span className="text-emerald-800">{ok}</span>}{err && <span role="alert" className="text-red-700">{err}</span>}</div>
    </section>
  );
}
