"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { AssessmentVersion, MonitoredSource, ReviewDecisionInput, SafetyAlert, UserProfile } from "@truvexa/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from "@truvexa/ui";
import { adminApi, api, errMsg, useAsync } from "@/lib/api";
import { SOURCE_LABEL } from "@/lib/watch";
import { fmtDate } from "@/lib/format";
import { DataTable, normalize, type Row } from "./admin";
import { AssessmentRow, AlertStatusBadge, SourcePanel } from "./watch-bits";
import { ErrorBox, Loading, Notice } from "./states";

export function AdminWatch() {
  const me = useAsync<UserProfile>(() => api.me(), []);
  if (me.loading) return <Loading label="Checking permissions…" />;
  if (me.error || !me.data) return <ErrorBox error={me.error} onRetry={me.reload} />;
  const role = me.data.role;
  if (role !== "admin" && role !== "reviewer") return <Notice tone="warn"><strong>Not authorized.</strong> This area is for Truveliq admins and reviewers.</Notice>;
  return (
    <div>
      <p className="mb-4 text-sm"><Link href="/admin" className="font-semibold text-teal-800 underline">← Admin console</Link></p>
      <Tabs defaultValue="reviews">
        <TabsList aria-label="Evidence Watch admin sections">
          <TabsTrigger value="reviews">Assessment review queue</TabsTrigger>
          {role === "admin" && <><TabsTrigger value="ingest">Ingestion &amp; source health</TabsTrigger><TabsTrigger value="alerts">Alert status</TabsTrigger><TabsTrigger value="deliveries">Delivery logs</TabsTrigger></>}
        </TabsList>
        <TabsContent value="reviews"><Reviews /></TabsContent>
        {role === "admin" && <>
          <TabsContent value="ingest"><Ingest /></TabsContent>
          <TabsContent value="alerts"><AlertStatus /></TabsContent>
          <TabsContent value="deliveries"><Plain path="/watch/deliveries" caption="Notification delivery attempts" /></TabsContent>
        </>}
      </Tabs>
    </div>
  );
}

function useAdminList(path: string) {
  const [rows, setRows] = useState<Row[] | null>(null); const [error, setError] = useState<unknown>(null); const [loading, setLoading] = useState(true);
  const load = useCallback(async () => { setLoading(true); setError(null); try { setRows(normalize(await adminApi("GET", path)).rows); } catch (e) { setError(e); } finally { setLoading(false); } }, [path]);
  useEffect(() => { void load(); }, [load]);
  return { rows, error, loading, load };
}
function Plain({ path, caption }: { path: string; caption: string }) {
  const { rows, error, loading, load } = useAdminList(path);
  if (loading && !rows) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={load} />;
  return <DataTable rows={rows ?? []} actions={() => null} caption={caption} />;
}

function Ingest() {
  const runs = useAdminList("/watch/ingestion-runs");
  const sources = useAsync(() => api.watchSources(), []);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function run(s: MonitoredSource) {
    setBusy(s); setMsg(null);
    try { await adminApi("POST", `/watch/ingest/${s}`); setMsg({ tone: "ok", text: `Ingestion triggered for ${SOURCE_LABEL[s]}. Source status updates only after the run actually succeeds.` }); await runs.load(); await sources.reload(); }
    catch (e) { setMsg({ tone: "warn", text: `Ingest failed: ${errMsg(e)}` }); } finally { setBusy(null); }
  }
  return (
    <div className="space-y-6">
      {msg && <div role="status" aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <section aria-labelledby="sh"><h2 id="sh" className="text-lg font-bold text-navy-900">Source health</h2>
        <div className="mt-3">{sources.loading ? <Loading /> : sources.error ? <ErrorBox error={sources.error} onRetry={sources.reload} /> : <SourcePanel sources={sources.data ?? []} />}</div>
        {sources.data && <div className="mt-3 flex flex-wrap gap-2">{sources.data.map((s) => <Button key={s.source} size="sm" variant="outline" disabled={busy !== null} onClick={() => run(s.source)}>{busy === s.source ? "Running…" : `Run ingest: ${SOURCE_LABEL[s.source]}`}</Button>)}</div>}
      </section>
      <section aria-labelledby="ir"><h2 id="ir" className="text-lg font-bold text-navy-900">Ingestion runs</h2>
        <div className="mt-3">{runs.loading && !runs.rows ? <Loading /> : runs.error ? <ErrorBox error={runs.error} onRetry={runs.load} /> : <DataTable rows={runs.rows ?? []} actions={() => null} caption="Ingestion runs" />}</div></section>
    </div>
  );
}

function Reviews() {
  const { rows, error, loading, load } = useAdminList("/watch/assessment-reviews");
  const [msg, setMsg] = useState<string | null>(null);
  if (loading && !rows) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={load} />;
  const items = (rows ?? []) as unknown as AssessmentVersion[];
  return (
    <div className="space-y-4">
      {msg && <div role="status" aria-live="polite"><Notice tone="ok">{msg}</Notice></div>}
      {items.length === 0 ? <p className="rounded-xl border border-dashed border-navy-200 p-6 text-center text-sm text-navy-700">No proposed assessment versions are waiting for review.</p> : (
        <ul className="space-y-4">{items.map((v) => <ReviewItem key={v.id} v={v} onDone={() => { setMsg("Decision recorded."); void load(); }} />)}</ul>
      )}
    </div>
  );
}

function ReviewItem({ v, onDone }: { v: AssessmentVersion; onDone: () => void }) {
  const hist = useAsync(() => api.assessmentHistory(v.supplement_slug), [v.supplement_slug]);
  const current = (hist.data ?? []).find((h) => h.status === "published" && h.outcome === v.outcome);
  return (
    <li className="rounded-2xl border border-navy-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2"><Link href={`/supplements/${v.supplement_slug}`} className="font-semibold text-teal-900 underline">{v.supplement_slug}</Link><Badge variant="neutral">{v.outcome}</Badge></div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <section aria-label="Current published version"><h3 className="text-sm font-semibold text-navy-900">Current published version</h3>
          {hist.loading ? <Loading /> : current ? <ul className="mt-2"><AssessmentRow v={current} /></ul> : <p className="mt-2 text-sm text-navy-700">{hist.error ? "Couldn’t load the published history." : "No published version exists for this outcome yet."}</p>}</section>
        <section aria-label="Proposed version"><h3 className="text-sm font-semibold text-navy-900">Proposed version (pending clinical review)</h3><ul className="mt-2"><AssessmentRow v={v} /></ul></section>
      </div>
      {v.trigger_update_ids.length > 0 && <p className="mt-2 text-xs text-navy-700">Trigger research updates: {v.trigger_update_ids.join(", ")} · <Link href="/evidence-watch/updates" className="underline">browse updates</Link></p>}
      <div className="mt-3"><DecisionDialog id={v.id} onDone={onDone} /></div>
    </li>
  );
}

function DecisionDialog({ id, onDone }: { id: string; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [decision, setDecision] = useState<ReviewDecisionInput["decision"]>("approve"); const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (note.trim().length < 5) return setErr("A reviewer note is required.");
    setBusy(true); setErr(null);
    try { await adminApi("POST", `/watch/assessment-reviews/${id}/decision`, { decision, note: note.trim() } satisfies ReviewDecisionInput); setOpen(false); setNote(""); onDone(); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>Review decision</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Assessment decision</DialogTitle>
          <DialogDescription>Approving publishes the proposed version and supersedes the current one. Recorded in the audit log.</DialogDescription>
          <form onSubmit={submit} className="mt-4 space-y-3">
            <div><Label htmlFor={`d-${id}`}>Decision</Label><Select id={`d-${id}`} value={decision} onChange={(e) => setDecision(e.target.value as typeof decision)}><option value="approve">Approve and publish</option><option value="reject">Reject</option></Select></div>
            <div><Label htmlFor={`n-${id}`}>Reviewer note (required)</Label><Textarea id={`n-${id}`} rows={4} required value={note} onChange={(e) => setNote(e.target.value)} /></div>
            {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
            <div className="flex gap-2"><Button type="submit" variant={decision === "reject" ? "destructive" : "default"} disabled={busy}>{busy ? "Saving…" : decision === "reject" ? "Reject" : "Approve"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AlertStatus() {
  const { data, error, loading, reload } = useAsync(() => api.listSafetyAlerts({ sort: "newest" }), []);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  async function setStatus(a: SafetyAlert, status: string) {
    setMsg(null);
    try { await adminApi("POST", `/watch/alerts/${a.id}/status`, { status }); setMsg({ tone: "ok", text: `Alert status set to ${status}.` }); await reload(); } catch (e) { setMsg({ tone: "warn", text: errMsg(e) }); }
  }
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <div className="space-y-3">
      {msg && <div role="status" aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {data.items.length === 0 ? <p className="rounded-xl border border-dashed border-navy-200 p-6 text-center text-sm text-navy-700">No alerts ingested.</p> : (
        <ul className="space-y-2">{data.items.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white p-3 text-sm">
            <div><p className="font-semibold text-navy-900">{a.title}</p><p className="text-xs text-navy-600">{a.authority} · {a.jurisdiction} · {fmtDate(a.published_date)}</p></div>
            <div className="flex items-center gap-2"><AlertStatusBadge status={a.status} />
              <label className="sr-only" htmlFor={`as-${a.id}`}>Set status for {a.title}</label>
              <Select id={`as-${a.id}`} className="h-9 w-36 text-xs" value={a.status} onChange={(e) => setStatus(a, e.target.value)}><option value="active">active</option><option value="superseded">superseded</option><option value="expired">expired</option><option value="withdrawn">withdrawn</option></Select></div>
          </li>))}</ul>
      )}
    </div>
  );
}
