"use client";
import { useState } from "react";
import Link from "next/link";
import type { MyExperience } from "@truvexa/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle } from "@truvexa/ui";
import { api, errMsg, useAsync } from "@/lib/api";
import { DURATION_LABEL, OUTCOME_LABEL, STATUS_LABEL } from "@/lib/community";
import { fmtDate } from "@/lib/format";
import { ExperienceForm } from "./experience-form";
import { FollowUpDialog, HistoryToggle } from "./follow-up";
import { Empty, ErrorBox, Loading, Notice } from "./states";

const SV = { published: "success", pending_review: "warning", rejected: "danger", removed: "danger" } as const;

export function MyStories() {
  const { data, error, loading, reload } = useAsync(() => api.myExperiences(), []);
  const [editing, setEditing] = useState<MyExperience | null>(null);
  const [deleting, setDeleting] = useState<MyExperience | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function del() {
    if (!deleting) return;
    setBusy(true); setErr(null);
    try { await api.deleteExperience(deleting.id); setDeleting(null); await reload(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  if (loading) return <Loading label="Loading your stories…" />;
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  if (editing) return (
    <div><h2 className="mb-4 text-xl font-bold text-navy-900">Edit your story</h2>
      <Notice tone="warn" className="mb-4">Edited stories are screened again and may be held for review.</Notice>
      <ExperienceForm existing={editing} onCancel={() => setEditing(null)} onSaved={() => { void reload(); }} />
    </div>
  );
  if (data.length === 0) return <Empty title="No experiences yet" action={<Button asChild><Link href="/community/share">Share your experience</Link></Button>}>Stories you share will appear here with their review status.</Empty>;
  return (
    <>
      <ul className="space-y-4">
        {data.map((s) => (
          <li key={s.id} id={`e-${s.id}`} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-navy-900">{s.supplement_name}</span>
              <Badge variant={SV[s.status]}>{STATUS_LABEL[s.status]}</Badge>
              <Badge variant="neutral">{OUTCOME_LABEL[s.outcome]}</Badge>
            </div>
            <p className="mt-1 text-xs text-navy-600">Taken for {DURATION_LABEL[s.duration].toLowerCase()} · updated {fmtDate(s.updated_at, true)}</p>
            <p className="mt-2 line-clamp-4 whitespace-pre-line text-sm text-navy-800">{s.description}</p>
            {s.moderation_note && <p className="mt-2 rounded-lg bg-navy-50 p-2 text-sm"><span className="font-semibold">Moderator note:</span> {s.moderation_note}</p>}
            {s.screening_flags.length > 0 && <div className="mt-2 text-sm"><span className="font-semibold">Held for these reasons:</span><ul className="list-disc pl-5">{s.screening_flags.map((f, i) => <li key={i}>{f}</li>)}</ul></div>}
            <div className="mt-3"><HistoryToggle id={s.id} /></div>
            <div className="mt-3 flex flex-wrap gap-2">
              {s.status !== "removed" && s.status !== "rejected" && <FollowUpDialog id={s.id} />}
              {s.status !== "removed" && <Button size="sm" variant="outline" onClick={() => setEditing(s)}>Edit</Button>}
              <Button size="sm" variant="outline" onClick={() => { setDeleting(s); setErr(null); }}>Delete</Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogTitle>Delete this story?</DialogTitle>
          <DialogDescription>It will be removed from Truveliq and its content scrubbed. This can’t be undone.</DialogDescription>
          {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
          <div className="mt-4 flex gap-2"><Button variant="destructive" onClick={del} disabled={busy}>{busy ? "Deleting…" : "Delete permanently"}</Button><Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button></div>
        </DialogContent>
      </Dialog>
    </>
  );
}
