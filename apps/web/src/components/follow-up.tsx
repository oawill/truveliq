"use client";
import { useState } from "react";
import Link from "next/link";
import type { DurationBucket, ExperienceFollowUpInput, ExperienceRevision } from "@truvexa/shared";
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label, Select, Textarea } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { DURATION_LABEL, DURATION_ORDER } from "@/lib/community";
import { RevisionTimeline } from "./revisions";
import { Notice } from "./states";

export function HistoryToggle({ id, publicView = false, label }: { id: string; publicView?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const [revs, setRevs] = useState<ExperienceRevision[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function toggle() {
    if (open) return setOpen(false);
    setOpen(true);
    if (revs) return;
    setBusy(true); setErr(null);
    try { setRevs(await api.experienceRevisions(id)); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  const shown = revs ? (publicView ? revs.filter((r) => r.revision_no > 0) : revs) : null;
  return (
    <div>
      <Button size="sm" variant="ghost" onClick={toggle} aria-expanded={open}>{open ? "Hide history" : (label ?? "Edit history")}</Button>
      {open && <div className="mt-2" aria-live="polite">{busy ? <p className="text-sm text-navy-700">Loading…</p> : err ? <p role="alert" className="text-sm text-red-700">{err}</p> : shown && (shown.length === 0 ? <p className="text-sm text-navy-700">{publicView ? "No published follow-ups." : "No history yet."}</p> : <RevisionTimeline revisions={shown} />)}</div>}
    </div>
  );
}

export function FollowUpDialog({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ duration: "" as DurationBucket | "", reported_changes: "", new_side_effects: "", stopped: "" as "" | "yes" | "no", comments: "" });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState<ExperienceRevision | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = (v: string) => (v.trim() ? v.trim() : undefined);
    const body: ExperienceFollowUpInput = { duration: f.duration || undefined, reported_changes: t(f.reported_changes), new_side_effects: t(f.new_side_effects), stopped_using: f.stopped === "" ? undefined : f.stopped === "yes", comments: t(f.comments) };
    if (Object.values(body).every((v) => v === undefined)) return setErr("Add at least one update.");
    setBusy(true); setErr(null);
    try { setDone(await api.addExperienceFollowUp(id, body)); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => { setOpen(true); setDone(null); setErr(null); }}>Add a follow-up</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Add a follow-up</DialogTitle>
          <DialogDescription>Update your story. Your original is preserved and the follow-up is added to its history.</DialogDescription>
          {done ? (
            <div className="mt-4 space-y-3"><Notice tone="ok">Follow-up added. It is screened like any new content and may be held for review.</Notice><Button onClick={() => setOpen(false)}>Close</Button></div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-3">
              <Notice>A follow-up is a personal report, not proof that a supplement caused any change. Don’t include names, diagnoses or medication lists.</Notice>
              <div><Label htmlFor={`fu-d-${id}`}>How long have you now taken it?</Label><Select id={`fu-d-${id}`} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value as DurationBucket | "" })}><option value="">No change to report</option>{DURATION_ORDER.map((d) => <option key={d} value={d}>{DURATION_LABEL[d]}</option>)}</Select></div>
              <div><Label htmlFor={`fu-c-${id}`}>Reported changes</Label><Textarea id={`fu-c-${id}`} rows={3} value={f.reported_changes} onChange={(e) => setF({ ...f, reported_changes: e.target.value })} /></div>
              <div><Label htmlFor={`fu-s-${id}`}>Newly noticed side effects</Label><Textarea id={`fu-s-${id}`} rows={2} value={f.new_side_effects} onChange={(e) => setF({ ...f, new_side_effects: e.target.value })} /><p className="mt-1 text-xs text-navy-700">If something may have harmed you, get medical help and <Link href="/community/safety" className="font-semibold underline">report a safety concern</Link>.</p></div>
              <div><Label htmlFor={`fu-st-${id}`}>Have you stopped using it?</Label><Select id={`fu-st-${id}`} value={f.stopped} onChange={(e) => setF({ ...f, stopped: e.target.value as "" | "yes" | "no" })}><option value="">Not saying</option><option value="no">No, still using</option><option value="yes">Yes, stopped</option></Select></div>
              <div><Label htmlFor={`fu-m-${id}`}>Comments (optional)</Label><Textarea id={`fu-m-${id}`} rows={2} value={f.comments} onChange={(e) => setF({ ...f, comments: e.target.value })} /></div>
              {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
              <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Add follow-up"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
