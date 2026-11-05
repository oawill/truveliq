"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { ModerationDecisionInput, ModerationQueueItem, UserProfile } from "@truvexa/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from "@truvexa/ui";
import { adminApi, api, errMsg, useAsync } from "@/lib/api";
import { DURATION_LABEL, OUTCOME_LABEL, STATUS_LABEL } from "@/lib/community";
import { fmtDate } from "@/lib/format";
import { DataTable, normalize, rowId, type Row } from "./admin";
import { ErrorBox, Loading, Notice } from "./states";

export function AdminCommunity() {
  const me = useAsync<UserProfile>(() => api.me(), []);
  if (me.loading) return <Loading label="Checking permissions…" />;
  if (me.error || !me.data) return <ErrorBox error={me.error} onRetry={me.reload} />;
  if (me.data.role !== "admin" && me.data.role !== "reviewer") return <Notice tone="warn"><strong>Not authorized.</strong> This area is for Truveliq admins and reviewers.</Notice>;
  return (
    <div>
      <p className="mb-4 text-sm"><Link href="/admin" className="font-semibold text-teal-800 underline">← Admin console</Link></p>
      <Tabs defaultValue="queue">
        <TabsList aria-label="Community moderation sections">
          <TabsTrigger value="queue">Moderation queue</TabsTrigger><TabsTrigger value="reports">User reports</TabsTrigger>
          <TabsTrigger value="adverse">Adverse-event reports</TabsTrigger><TabsTrigger value="history">Moderation history</TabsTrigger>
        </TabsList>
        <TabsContent value="queue"><Queue /></TabsContent>
        <TabsContent value="reports"><Reports /></TabsContent>
        <TabsContent value="adverse"><Plain path="/community/adverse-events" caption="Adverse-event reports" /></TabsContent>
        <TabsContent value="history"><Plain path="/community/actions" caption="Moderation history" /></TabsContent>
      </Tabs>
    </div>
  );
}

function useList(path: string) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setRows(normalize(await adminApi("GET", path)).rows); } catch (e) { setError(e); } finally { setLoading(false); }
  }, [path]);
  useEffect(() => { void load(); }, [load]);
  return { rows, error, loading, load };
}

function Plain({ path, caption }: { path: string; caption: string }) {
  const { rows, error, loading, load } = useList(path);
  if (loading && !rows) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={load} />;
  return <DataTable rows={rows ?? []} actions={() => null} caption={caption} />;
}

function Queue() {
  const [status, setStatus] = useState("pending_review");
  const { rows, error, loading, load } = useList(`/community/queue?status=${status}`);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div><Label htmlFor="q-status">Status</Label>
        <Select id="q-status" value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-xs">
          {(["pending_review", "published", "rejected", "removed"] as const).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select></div>
      {msg && <div role="status" aria-live="polite"><Notice tone="ok">{msg}</Notice></div>}
      {loading && !rows ? <Loading /> : error ? <ErrorBox error={error} onRetry={load} /> : (rows ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-navy-200 p-6 text-center text-sm text-navy-700">Nothing in this queue.</p> : (
        <ul className="space-y-3">
          {(rows as unknown as ModerationQueueItem[]).map((i) => (
            <li key={i.id} className="rounded-xl border border-navy-100 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-navy-900">{i.supplement_name}</span><Badge variant="neutral">{STATUS_LABEL[i.status]}</Badge><Badge variant="neutral">{OUTCOME_LABEL[i.outcome]}</Badge>
                {i.report_count > 0 && <Badge variant="danger">{i.report_count} user {i.report_count === 1 ? "report" : "reports"}</Badge>}
              </div>
              <p className="mt-1 text-xs text-navy-600">Author {i.author_id} · {DURATION_LABEL[i.duration]} · {fmtDate(i.created_at, true)}</p>
              {i.screening_flags.length > 0 && <div className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950"><span className="font-semibold">Screening flags:</span><ul className="list-disc pl-5">{i.screening_flags.map((f, k) => <li key={k}>{f}</li>)}</ul></div>}
              <p className="mt-2 whitespace-pre-line text-sm text-navy-800">{i.description}</p>
              {i.side_effects && <p className="mt-1 text-sm text-navy-800"><span className="font-semibold">Side effects:</span> {i.side_effects}</p>}
              {i.disclosure.type !== "none" && <p className="mt-1 text-xs text-navy-700">Disclosure: {i.disclosure.type}{i.disclosure.details ? ` — ${i.disclosure.details}` : ""}</p>}
              {i.moderation_note && <p className="mt-1 text-xs text-navy-700">Last note: {i.moderation_note}</p>}
              <div className="mt-3"><ModerateDialog id={i.id} onDone={() => { setMsg("Decision recorded."); void load(); }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ModerateDialog({ id, onDone }: { id: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<ModerationDecisionInput["action"]>("approve");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (note.trim().length < 5) return setErr("A note is required (explain the reason).");
    setBusy(true); setErr(null);
    try { await adminApi("POST", `/community/experiences/${id}/moderate`, { action, note: note.trim() } satisfies ModerationDecisionInput); setOpen(false); setNote(""); onDone(); }
    catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>Moderate</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Moderation decision</DialogTitle>
          <DialogDescription>Recorded in the moderation history and audit log. A note is required.</DialogDescription>
          <form onSubmit={submit} className="mt-4 space-y-3">
            <div><Label htmlFor={`m-a-${id}`}>Action</Label>
              <Select id={`m-a-${id}`} value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
                <option value="approve">Approve (publish)</option><option value="reject">Reject</option><option value="remove">Remove</option><option value="restore">Restore</option>
              </Select></div>
            <div><Label htmlFor={`m-n-${id}`}>Note (required)</Label><Textarea id={`m-n-${id}`} rows={4} required value={note} onChange={(e) => setNote(e.target.value)} /></div>
            {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
            <div className="flex gap-2"><Button type="submit" variant={action === "approve" || action === "restore" ? "default" : "destructive"} disabled={busy}>{busy ? "Saving…" : "Record decision"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Reports() {
  const { rows, error, loading, load } = useList("/community/reports");
  const [target, setTarget] = useState<string | null>(null);
  const [status, setStatus] = useState("resolved");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (note.trim().length < 3) return setErr("A note is required.");
    setBusy(true); setErr(null);
    try { await adminApi("PATCH", `/community/reports/${target}`, { status, note: note.trim() }); setTarget(null); setNote(""); await load(); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  if (loading && !rows) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={load} />;
  return (
    <>
      <DataTable rows={rows ?? []} caption="User reports" actions={(r) => (rowId(r) ? <Button size="sm" variant="outline" onClick={() => { setTarget(rowId(r)); setErr(null); }}>Update</Button> : null)} />
      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent>
          <DialogTitle>Update report</DialogTitle>
          <DialogDescription>Record the outcome of this user report. Use the moderation queue to act on the story itself.</DialogDescription>
          <form onSubmit={submit} className="mt-4 space-y-3">
            <div><Label htmlFor="rp-s">Status</Label><Select id="rp-s" value={status} onChange={(e) => setStatus(e.target.value)}><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></Select></div>
            <div><Label htmlFor="rp-n">Note (required)</Label><Textarea id="rp-n" rows={3} required value={note} onChange={(e) => setNote(e.target.value)} /></div>
            {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
            <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" onClick={() => setTarget(null)}>Cancel</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
