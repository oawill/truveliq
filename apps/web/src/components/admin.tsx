"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Classification, HarmLevel, UserProfile } from "@truvexa/shared";
import { CLASSIFICATION_LABEL, HARM_LABEL } from "@truvexa/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from "@truvexa/ui";
import { adminApi, api, errMsg, useAsync } from "@/lib/api";
import { ErrorBox, Loading, Notice } from "./states";

export type Row = Record<string, unknown>;
type Page = { rows: Row[]; next: string | null; kv: Row | null };

const TABS: { id: string; label: string; path: string; reviewer?: boolean }[] = [
  { id: "review", label: "High-risk review queue", path: "/review-queue", reviewer: true },
  { id: "users", label: "Users", path: "/users" },
  { id: "submissions", label: "Submissions", path: "/submissions" },
  { id: "jobs", label: "Jobs", path: "/jobs" },
  { id: "failed", label: "Failed ingestions", path: "/failed-ingestions" },
  { id: "sources", label: "Evidence-source health", path: "/evidence-sources" },
  { id: "flagged", label: "Flagged claims", path: "/flagged-claims" },
  { id: "corrections", label: "Corrections", path: "/corrections" },
  { id: "pdr", label: "Personal-data requests", path: "/personal-data-requests" },
  { id: "audit", label: "Audit logs", path: "/audit-logs" },
  { id: "analytics", label: "Analytics", path: "/analytics" },
  { id: "subs", label: "Subscriptions", path: "/subscriptions" },
  { id: "monitoring", label: "Monitoring", path: "/monitoring" },
];

export function normalize(d: unknown): Page {
  if (Array.isArray(d)) return { rows: d as Row[], next: null, kv: null };
  if (d && typeof d === "object") {
    const o = d as Row;
    const items = o.items ?? o.results ?? o.data;
    if (Array.isArray(items)) return { rows: items as Row[], next: typeof o.next_cursor === "string" ? o.next_cursor : null, kv: null };
    return { rows: [], next: null, kv: o };
  }
  return { rows: [], next: null, kv: null };
}

export const cell = (v: unknown): string => {
  if (v == null) return "—";
  if (typeof v === "object") { const s = JSON.stringify(v); return s.length > 80 ? `${s.slice(0, 80)}…` : s; }
  const s = String(v);
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
};
export const rowId = (r: Row): string => String(r.id ?? r.claim_id ?? "");

export function AdminConsole() {
  const me = useAsync<UserProfile>(() => api.me(), []);
  if (me.loading) return <Loading label="Checking permissions…" />;
  if (me.error || !me.data) return <ErrorBox error={me.error} onRetry={me.reload} />;
  const role = me.data.role;
  if (role !== "admin" && role !== "reviewer") {
    return <Notice tone="warn"><strong>Not authorized.</strong> This area is for Truveliq admins and reviewers.</Notice>;
  }
  const tabs = TABS.filter((t) => role === "admin" || t.reviewer);
  return (
    <div>
      <p className="mb-4 text-sm text-navy-700">Signed in as {me.data.email} <Badge variant="neutral">{role}</Badge>. All admin writes are recorded in the audit log.</p>
      <p className="mb-4 flex gap-4 text-sm font-semibold"><Link href="/admin/community" className="text-teal-800 underline">Community moderation dashboard →</Link><Link href="/admin/watch" className="text-teal-800 underline">Evidence Watch administration →</Link></p>
      <Tabs defaultValue={tabs[0]!.id}>
        <TabsList aria-label="Admin sections" className="max-w-full">
          {tabs.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent key={t.id} value={t.id}><Section tab={t} me={me.data!} /></TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function Section({ tab, me }: { tab: (typeof TABS)[number]; me: UserProfile }) {
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);

  const load = useCallback(async (cursor?: string, append = false) => {
    setLoading(true); setError(null);
    try {
      const p = normalize(await adminApi("GET", `${tab.path}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`));
      setPage((prev) => (append && prev ? { ...p, rows: [...prev.rows, ...p.rows] } : p));
    } catch (e) { setError(e); } finally { setLoading(false); }
  }, [tab.path]);
  useEffect(() => { void load(); }, [load]);

  async function act(label: string, fn: () => Promise<unknown>) {
    setMsg(null);
    try { await fn(); setMsg({ tone: "ok", text: `${label}: done.` }); await load(); } catch (e) { setMsg({ tone: "warn", text: `${label} failed: ${errMsg(e)}` }); }
  }

  const actions = (r: Row): React.ReactNode => {
    const id = rowId(r);
    if (!id) return null;
    switch (tab.id) {
      case "jobs": case "failed":
        return <Button size="sm" variant="outline" onClick={() => act("Retry", () => adminApi("POST", `/jobs/${id}/retry`))}>Retry</Button>;
      case "users":
        return (
          <div className="flex flex-wrap gap-1">
            <label className="sr-only" htmlFor={`role-${id}`}>Role</label>
            <Select id={`role-${id}`} className="h-8 w-28 text-xs" value={String(r.role ?? "user")} onChange={(e) => act("Update role", () => adminApi("PATCH", `/users/${id}`, { role: e.target.value }))}>
              <option value="user">user</option><option value="reviewer">reviewer</option><option value="admin">admin</option>
            </Select>
            <label className="sr-only" htmlFor={`plan-${id}`}>Plan</label>
            <Select id={`plan-${id}`} className="h-8 w-24 text-xs" value={String(r.plan ?? "free")} onChange={(e) => act("Update plan", () => adminApi("PATCH", `/users/${id}`, { plan: e.target.value }))}>
              <option value="free">free</option><option value="plus">plus</option><option value="pro">pro</option>
            </Select>
            <Button size="sm" variant={r.suspended ? "secondary" : "outline"} onClick={() => act(r.suspended ? "Unsuspend" : "Suspend", () => adminApi("PATCH", `/users/${id}`, { suspended: !r.suspended }))}>{r.suspended ? "Unsuspend" : "Suspend"}</Button>
          </div>
        );
      case "corrections": case "pdr": {
        const base = tab.id === "corrections" ? "/corrections" : "/personal-data-requests";
        return (
          <div className="flex gap-1">
            {(["in_review", "resolved", "rejected"] as const).map((s) => (
              <Button key={s} size="sm" variant="outline" disabled={r.status === s} onClick={() => act(`Mark ${s}`, () => adminApi("PATCH", `${base}/${id}`, { status: s }))}>{s.replace("_", " ")}</Button>
            ))}
          </div>
        );
      }
      case "review":
        return (
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={() => act("Assign", () => adminApi("POST", `/review-queue/${id}/assign`, { reviewer_id: me.id }))}>Assign to me</Button>
            <ReviewDialog row={r} onDone={() => { setMsg({ tone: "ok", text: "Decision recorded." }); void load(); }} />
          </div>
        );
      default: return null;
    }
  };

  return (
    <div className="space-y-4">
      {msg && <div role="status" aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {loading && !page ? <Loading /> : error ? <ErrorBox error={error} onRetry={() => load()} /> : page && (
        page.kv ? <KeyValues data={page.kv} /> : (
          <>
            <DataTable rows={page.rows} actions={actions} caption={tab.label} />
            {page.next && <Button variant="outline" onClick={() => load(page.next!, true)} disabled={loading}>{loading ? "Loading…" : "Load more"}</Button>}
          </>
        )
      )}
    </div>
  );
}

export function DataTable({ rows, actions, caption }: { rows: Row[]; actions: (r: Row) => React.ReactNode; caption: string }) {
  if (rows.length === 0) return <p className="rounded-xl border border-dashed border-navy-200 p-6 text-center text-sm text-navy-700">Nothing here right now.</p>;
  const keys = Array.from(new Set(rows.slice(0, 20).flatMap((r) => Object.keys(r)))).slice(0, 8);
  const hasActions = rows.some((r) => actions(r) != null);
  return (
    <div className="overflow-x-auto rounded-xl border border-navy-100 bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-navy-50 text-xs uppercase text-navy-700"><tr>{keys.map((k) => <th key={k} scope="col" className="p-2.5">{k.replace(/_/g, " ")}</th>)}{hasActions && <th scope="col" className="p-2.5">Actions</th>}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={rowId(r) || i} className="border-t border-navy-100 align-top">
            {keys.map((k) => <td key={k} className="max-w-xs break-words p-2.5 text-navy-900">{cell(r[k])}</td>)}
            {hasActions && <td className="p-2.5">{actions(r)}</td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function KeyValues({ data }: { data: Row }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Object.entries(data).map(([k, v]) => (
        <div key={k} className="rounded-xl border border-navy-100 bg-white p-4">
          <dt className="text-xs font-semibold uppercase text-navy-600">{k.replace(/_/g, " ")}</dt>
          <dd className="mt-1 break-words text-sm text-navy-900">{typeof v === "object" && v !== null ? <pre className="whitespace-pre-wrap text-xs">{JSON.stringify(v, null, 2)}</pre> : String(v ?? "—")}</dd>
        </div>
      ))}
    </dl>
  );
}

type Decision = "confirm" | "correct" | "retract";

/** Human decision: original AI output stays visible beside the reviewer's decision; a note is always required. */
function ReviewDialog({ row, onDone }: { row: Row; onDone: () => void }) {
  const id = rowId(row);
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState<Decision>("confirm");
  const [cls, setCls] = useState<Classification | "">("");
  const [harm, setHarm] = useState<HarmLevel | "">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [audit, setAudit] = useState<Row[] | null>(null);
  const [auditErr, setAuditErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAudit(null); setAuditErr(null);
    adminApi("GET", `/audit-logs?target_id=${encodeURIComponent(id)}`).then((d) => setAudit(normalize(d).rows)).catch((e) => setAuditErr(errMsg(e)));
  }, [open, id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (note.trim().length < 5) return setErr("A reviewer note is required (explain the reason).");
    if (decision === "correct" && !cls && !harm) return setErr("Choose a corrected classification and/or harm level.");
    setBusy(true); setErr(null);
    try {
      await adminApi("POST", `/review-queue/${id}/decision`, {
        decision,
        ...(decision === "correct" && cls ? { classification: cls } : {}),
        ...(decision === "correct" && harm ? { harm_level: harm } : {}),
        reviewer_note: note.trim(),
      });
      setOpen(false); setNote(""); onDone();
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>Review</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogTitle>Review claim</DialogTitle>
          <DialogDescription>The original AI output is preserved and shown on the left. Your decision is recorded with your note in the audit trail.</DialogDescription>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            <section aria-labelledby="orig" className="rounded-xl bg-navy-50 p-4 text-sm">
              <h3 id="orig" className="font-semibold text-navy-900">Original AI output</h3>
              <dl className="mt-2 space-y-2">
                {["claim_text", "classification", "harm_level", "harm_rationale", "explanation", "confidence"].filter((k) => row[k] != null).map((k) => (
                  <div key={k}><dt className="text-xs font-semibold uppercase text-navy-600">{k.replace(/_/g, " ")}</dt><dd className="text-navy-900">{String(row[k])}</dd></div>
                ))}
              </dl>
              {!["claim_text", "classification", "explanation"].some((k) => row[k] != null) && <pre className="mt-2 whitespace-pre-wrap text-xs">{JSON.stringify(row, null, 2)}</pre>}
            </section>
            <form onSubmit={submit} className="space-y-3">
              <div><Label htmlFor="rv-dec">Decision</Label>
                <Select id="rv-dec" value={decision} onChange={(e) => setDecision(e.target.value as Decision)}>
                  <option value="confirm">Confirm AI output (human-reviewed)</option>
                  <option value="correct">Correct the assessment</option>
                  <option value="retract">Retract this claim/report</option>
                </Select></div>
              {decision === "correct" && (
                <>
                  <div><Label htmlFor="rv-cls">Corrected classification</Label>
                    <Select id="rv-cls" value={cls} onChange={(e) => setCls(e.target.value as Classification | "")}>
                      <option value="">Keep AI classification</option>
                      {(Object.keys(CLASSIFICATION_LABEL) as Classification[]).map((k) => <option key={k} value={k}>{CLASSIFICATION_LABEL[k]}</option>)}
                    </Select></div>
                  <div><Label htmlFor="rv-harm">Corrected harm level</Label>
                    <Select id="rv-harm" value={harm} onChange={(e) => setHarm(e.target.value as HarmLevel | "")}>
                      <option value="">Keep AI harm level</option>
                      {(Object.keys(HARM_LABEL) as HarmLevel[]).map((k) => <option key={k} value={k}>{HARM_LABEL[k]}</option>)}
                    </Select></div>
                </>
              )}
              <div><Label htmlFor="rv-note">Reviewer note (required)</Label><Textarea id="rv-note" required rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={decision === "retract" ? "Why is this being retracted? Shown publicly on the report." : "Reason for your decision"} /></div>
              {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
              <div className="flex gap-2"><Button type="submit" variant={decision === "retract" ? "destructive" : "default"} disabled={busy}>{busy ? "Saving…" : decision === "retract" ? "Retract" : decision === "correct" ? "Save correction" : "Confirm"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
            </form>
          </div>
          <section aria-labelledby="audit-h" className="mt-5 border-t border-navy-100 pt-4">
            <h3 id="audit-h" className="text-sm font-semibold text-navy-900">Audit trail for this item</h3>
            {auditErr ? <p className="mt-1 text-xs text-red-700">Couldn’t load audit trail: {auditErr}</p> : audit === null ? <p className="mt-1 text-xs text-navy-600">Loading…</p> : audit.length === 0 ? <p className="mt-1 text-xs text-navy-600">No prior actions recorded.</p> : (
              <ul className="mt-1 space-y-1 text-xs text-navy-800">{audit.map((a, i) => <li key={i} className="rounded bg-navy-50 p-2">{cell(a.created_at ?? a.at)} · {cell(a.actor ?? a.actor_email ?? a.actor_id)} · {cell(a.action)} {a.note || a.details ? `— ${cell(a.note ?? a.details)}` : ""}</li>)}</ul>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </>
  );
}
