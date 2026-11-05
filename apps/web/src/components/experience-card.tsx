"use client";
import { useState } from "react";
import Link from "next/link";
import { Flag, Info } from "lucide-react";
import type { CommunityReportInput, Experience } from "@truvexa/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label, Select, Textarea } from "@truvexa/ui";
import { api, errMsg, isAuthError } from "@/lib/api";
import { DISCLOSURE_LABEL, DURATION_LABEL, OUTCOME_LABEL, REPORT_REASON_LABEL } from "@/lib/community";
import { fmtDate } from "@/lib/format";
import { StrengthBadge } from "./community-bits";
import { Notice } from "./states";
import { HistoryToggle } from "./follow-up";

export function ExperienceCard({ e, showSupplement = true }: { e: Experience; showSupplement?: boolean }) {
  return (
    <article className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card" aria-label={`Experience with ${e.supplement_name}`}>
      <p className="flex items-start gap-2 rounded-lg bg-navy-50 p-2.5 text-xs text-navy-800"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /><span><strong>Personal testimonial.</strong> {e.testimonial_notice}</span></p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {showSupplement && <Link href={`/supplements/${e.supplement_slug}`} className="text-base font-semibold text-teal-900 hover:underline">{e.supplement_name}</Link>}
        {e.product_name && <span className="text-sm text-navy-700">({e.product_name})</span>}
        <Badge variant="neutral">{OUTCOME_LABEL[e.outcome]}</Badge>
        {e.disclosure.type !== "none" && <Badge variant="warning">Disclosure: {DISCLOSURE_LABEL[e.disclosure.type]}</Badge>}
      </div>
      {e.disclosure.type !== "none" && e.disclosure.details && <p className="mt-1 text-xs text-amber-950">{e.disclosure.details}</p>}
      <p className="mt-1 text-xs text-navy-600">{e.author_display} · {fmtDate(e.created_at)} · Taken for {DURATION_LABEL[e.duration].toLowerCase()}</p>
      <dl className="mt-3 space-y-2 text-sm text-navy-800">
        <div><dt className="font-semibold text-navy-900">Reason for use</dt><dd>{e.reason_for_use}</dd></div>
        <div><dt className="font-semibold text-navy-900">Experience</dt><dd className="whitespace-pre-line">{e.description}</dd></div>
        {(e.dosage || e.frequency) && <div><dt className="font-semibold text-navy-900">Dose / frequency (as reported)</dt><dd>{[e.dosage, e.frequency].filter(Boolean).join(" · ")}</dd></div>}
        {e.side_effects && <div><dt className="font-semibold text-navy-900">Side effects mentioned</dt><dd>{e.side_effects}</dd></div>}
        {e.other_changes && <div><dt className="font-semibold text-navy-900">Other changes at the time</dt><dd>{e.other_changes}</dd></div>}
      </dl>
      {e.evidence_note && (
        <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-navy-900">What research says</span>
            {e.evidence_note.strength && <StrengthBadge value={e.evidence_note.strength} />}
            {e.evidence_note.ingredient_level_only && <Badge variant="info">Ingredient-level evidence</Badge>}
          </div>
          <p className="mt-1 text-navy-800">{e.evidence_note.summary}</p>
          {e.evidence_note.ingredient_level_only && <p className="mt-1 text-xs text-navy-700">This evidence is about the ingredient, not necessarily this brand, dose or formulation.</p>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-navy-100 pt-3">
        <ReportStory id={e.id} />
        <HistoryToggle id={e.id} publicView label="Check for follow-ups" />
        <Link href={`/community/safety?supplement=${encodeURIComponent(e.supplement_slug)}&experience=${encodeURIComponent(e.id)}`} className="text-xs font-semibold text-navy-700 underline">Report a safety concern</Link>
      </div>
    </article>
  );
}

function ReportStory({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<CommunityReportInput["reason"]>("other");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  async function submit(ev: React.FormEvent) {
    ev.preventDefault(); setBusy(true); setErr(null);
    try { await api.reportExperience(id, { reason, ...(details.trim() ? { details: details.trim() } : {}) }); setDone(true); }
    catch (e2) { setErr(e2); } finally { setBusy(false); }
  }
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => { setOpen(true); setDone(false); setErr(null); }}><Flag className="h-4 w-4" aria-hidden />Report this story</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Report this story</DialogTitle>
          <DialogDescription>Reports are reviewed by a person. You need to be logged in.</DialogDescription>
          {done ? (
            <div className="mt-4 space-y-3"><Notice tone="ok">Thank you. Your report was sent to the moderators.</Notice><Button onClick={() => setOpen(false)}>Close</Button></div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div><Label htmlFor={`rr-${id}`}>Reason</Label>
                <Select id={`rr-${id}`} value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
                  {(Object.keys(REPORT_REASON_LABEL) as (keyof typeof REPORT_REASON_LABEL)[]).map((k) => <option key={k} value={k}>{REPORT_REASON_LABEL[k]}</option>)}
                </Select></div>
              <div><Label htmlFor={`rd-${id}`}>Details (optional)</Label><Textarea id={`rd-${id}`} rows={3} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
              {err != null && <p role="alert" className="text-sm font-medium text-red-700">{errMsg(err)}{isAuthError(err) && <> <Link href="/login?next=/community" className="underline">Log in</Link></>}</p>}
              <div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send report"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
