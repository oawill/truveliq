"use client";
import { useState } from "react";
import Link from "next/link";
import { Bot, Ban, PencilLine, Bookmark, BookmarkCheck, CalendarClock, Check, Copy, Download, Flag, Link2Off, MessageCircleQuestion, Share2, UserCheck } from "lucide-react";
import type { ClaimAssessment, Report } from "@truvexa/shared";
import { CREDENTIAL_LABEL } from "@truvexa/shared";
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, Label, Select, Textarea, Input } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDate, fmtTimestamp, safeHref } from "@/lib/format";
import { PLATFORM_LABEL } from "@/lib/platforms";
import { SITE_URL } from "@/lib/env";
import { ClassificationBadge, CredentialBadge, HarmBadge } from "./claim-badges";
import { CitationItem } from "./citation-list";
import { Notice } from "./states";
import { ShieldMark } from "./logo";
import { FollowButton } from "./follow-button";

function List({ title, items, icon }: { title: string; items: string[]; icon?: React.ReactNode }) {
  if (!items.length) return null;
  return (
    <div>
      <h5 className="flex items-center gap-1.5 text-sm font-semibold text-navy-900">{icon}{title}</h5>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-navy-800">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}

export function ClaimCard({ claim, citationNumber, videoUrl, analysisId }: { claim: ClaimAssessment; citationNumber: Map<string, number>; videoUrl: string; analysisId?: string }) {
  const ts = fmtTimestamp(claim.timestamp_seconds);
  const cites = claim.citation_ids.map((id) => ({ id, n: citationNumber.get(id) })).filter((c) => c.n);
  return (
    <article className="print-card rounded-2xl border border-navy-100 bg-white p-5 shadow-card" aria-label={`Claim: ${claim.claim_text}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-navy-700">
        {ts && <span className="rounded-md bg-navy-50 px-2 py-0.5 font-semibold text-navy-800">at {ts}</span>}
        {claim.speaker && <span>Speaker: {claim.speaker}</span>}
        {claim.review_status === "reviewed" && <Badge variant="success"><UserCheck className="h-3.5 w-3.5" aria-hidden />Human-reviewed</Badge>}
        {claim.review_status === "corrected" && <Badge variant="success"><PencilLine className="h-3.5 w-3.5" aria-hidden />Corrected by reviewer</Badge>}
        {claim.review_status === "retracted" && <Badge variant="danger"><Ban className="h-3.5 w-3.5" aria-hidden />Retracted by reviewer</Badge>}
        {(claim.review_status === "pending" || claim.review_status === "in_review") && <Badge variant="info">Human review {claim.review_status === "pending" ? "pending" : "in progress"}</Badge>}
      </div>
      <blockquote className="mt-3 border-l-4 border-teal-600 pl-3 text-base font-medium text-navy-900">“{claim.claim_text}”</blockquote>
      <p className="mt-1 text-xs text-navy-600">Original wording as extracted from the video{videoUrl ? "" : ""}.</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <ClassificationBadge value={claim.classification} />
        <HarmBadge value={claim.harm_level} />
        <Badge variant="neutral">Confidence in this assessment: {claim.confidence}</Badge>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <h4 className="text-sm font-semibold text-navy-900">Explanation</h4>
          <p className="mt-1 text-sm leading-relaxed text-navy-800">{claim.explanation}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-navy-50 p-3">
            <h5 className="text-sm font-semibold text-navy-900">Uncertainty</h5>
            <p className="mt-1 text-sm text-navy-800">{claim.uncertainty_explanation}</p>
          </div>
          <div className="rounded-xl bg-amber-50 p-3">
            <h5 className="text-sm font-semibold text-amber-950">Why this harm level (assessed separately from accuracy)</h5>
            <p className="mt-1 text-sm text-amber-950">{claim.harm_rationale}</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <List title="Verified facts (backed by citations)" items={claim.verified_facts} />
          <List title="Assumptions (not backed by a retrieved source)" items={claim.assumptions} />
        </div>
        <List title="Missing context" items={claim.missing_context} />
        <List title="Questions to ask a healthcare professional" items={claim.questions_for_clinician} icon={<MessageCircleQuestion className="h-4 w-4 text-teal-700" aria-hidden />} />
        {cites.length > 0 && (
          <p className="text-sm text-navy-800">
            <span className="font-semibold">Citations: </span>
            {cites.map((c, i) => (
              <span key={c.id}>{i > 0 && ", "}<a href={`#cite-${c.id}`} className="font-semibold text-teal-800 underline">[{c.n}]</a></span>
            ))}
          </p>
        )}
        {analysisId && <div className="no-print"><FollowButton req={{ target_type: "analyzed_claim", analysis_id: analysisId, claim_id: claim.id }} label="this claim" size="default" next={`/report/${analysisId}`} /></div>}
        {claim.citation_ids.length === 0 && <p className="text-sm italic text-navy-700">No supporting citations were retrieved for this claim.</p>}
        {claim.reviewer_note && <Notice tone="ok"><span className="font-semibold">Reviewer note:</span> {claim.reviewer_note}</Notice>}
      </div>
    </article>
  );
}

export function ReportView({ report: initial, readOnly = false }: { report: Report; readOnly?: boolean }) {
  const [report, setReport] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const citationNumber = new Map(report.citations.map((c, i) => [c.id, i + 1]));
  const shareUrl = report.share_token ? `${(typeof window !== "undefined" ? window.location.origin : SITE_URL)}/shared/${report.share_token}` : null;
  const thumb = safeHref(report.thumbnail_url);
  const sourceHref = safeHref(report.url);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setMsg(null);
    try { await fn(); } catch (e) { setMsg({ tone: "warn", text: errMsg(e) }); } finally { setBusy(null); }
  }
  const toggleSave = () => run("save", async () => {
    if (report.is_saved) await api.unsaveReport(report.id); else await api.saveReport(report.id);
    setReport((r) => ({ ...r, is_saved: !r.is_saved }));
  });
  const share = () => run("share", async () => {
    const { share_token } = await api.shareReport(report.id);
    setReport((r) => ({ ...r, share_token }));
    const url = `${window.location.origin}/shared/${share_token}`;
    try { await navigator.clipboard.writeText(url); setCopied(true); setMsg({ tone: "ok", text: "Share link created and copied. Anyone with the link can view this report until you stop sharing." }); }
    catch { setMsg({ tone: "ok", text: "Share link created. Copy it from the box below." }); }
  });
  const unshare = () => run("unshare", async () => {
    await api.unshareReport(report.id);
    setReport((r) => ({ ...r, share_token: null }));
    setCopied(false);
    setMsg({ tone: "ok", text: "Sharing stopped. The old link no longer works." });
  });
  async function copy() {
    if (!shareUrl) return;
    try { await navigator.clipboard.writeText(shareUrl); setCopied(true); } catch { setMsg({ tone: "warn", text: "Couldn’t access the clipboard. Select the link and copy it manually." }); }
  }

  return (
    <div className="space-y-6">
      <div className="hidden items-center gap-2 border-b border-navy-200 pb-3 print:flex"><ShieldMark className="h-6 w-6" /><span className="text-lg font-bold text-brand-navy">Truveliq</span><span className="text-sm text-navy-700">AI-generated health claim report</span></div>
      {readOnly && <Notice>You’re viewing a report shared by a Truveliq user. <Link href="/signup" className="font-semibold underline">Create a free account</Link> to check your own claims.</Notice>}

      {report.retracted && (
        <div role="alert" className="print-card rounded-2xl border-2 border-red-600 bg-red-50 p-5 text-red-950">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Ban className="h-5 w-5" aria-hidden />This report has been retracted</h2>
          <p className="mt-1 text-sm">A human reviewer retracted this analysis. Do not rely on the assessments below.</p>
          {report.retraction_note && <p className="mt-2 text-sm"><span className="font-semibold">Reviewer note:</span> {report.retraction_note}</p>}
        </div>
      )}

      <header className="print-card rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
        <div className="flex flex-col gap-5 sm:flex-row">
          {thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="Video thumbnail" className="h-36 w-full rounded-xl object-cover sm:w-64" referrerPolicy="no-referrer" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-navy-600">Health claim report{report.platform ? ` · ${PLATFORM_LABEL[report.platform]}` : ""}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">{report.video_title || "Untitled video"}</h1>
            <p className="mt-1 text-sm text-navy-700">{report.channel_name ? `${report.channel_name} · ` : ""}{sourceHref ? <a href={sourceHref} target="_blank" rel="noopener noreferrer" className="break-all text-teal-800 underline">{report.url}</a> : <span className="break-all">{report.url}</span>}</p>
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-navy-700">
              <div className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden /><dt className="sr-only">Analysis date</dt><dd>Analyzed {fmtDate(report.analysis_date, true)}</dd></div>
              <div><dt className="inline font-semibold">Evidence retrieved: </dt><dd className="inline">{report.evidence_retrieved_at ? fmtDate(report.evidence_retrieved_at, true) : "no evidence retrieved"}</dd></div>
              <div><dt className="inline font-semibold">Transcript: </dt><dd className="inline">{report.transcript_source.replace("_", " ")}</dd></div>
              {report.ai_provider && <div><dt className="inline font-semibold">AI model: </dt><dd className="inline">{report.ai_provider}</dd></div>}
            </dl>
          </div>
        </div>

        <div className="no-print mt-5 flex flex-wrap gap-2 border-t border-navy-100 pt-4">
          {!readOnly && (
            <>
              <Button variant="outline" size="sm" onClick={toggleSave} disabled={busy === "save"} aria-pressed={report.is_saved}>
                {report.is_saved ? <BookmarkCheck className="h-4 w-4" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}{report.is_saved ? "Saved" : "Save"}
              </Button>
              {report.share_token ? (
                <Button variant="outline" size="sm" onClick={unshare} disabled={busy === "unshare"}><Link2Off className="h-4 w-4" aria-hidden />Stop sharing</Button>
              ) : (
                <Button variant="outline" size="sm" onClick={share} disabled={busy === "share"}><Share2 className="h-4 w-4" aria-hidden />Share (copy link)</Button>
              )}
            </>
          )}
          <Button variant="outline" size="sm" onClick={() => window.print()}><Download className="h-4 w-4" aria-hidden />Download PDF</Button>
          <CorrectionDialog report={report} readOnly={readOnly} />
        </div>
        <p className="no-print mt-2 text-xs text-navy-600">“Download PDF” opens your browser’s print dialog — choose “Save as PDF” as the destination.</p>
        {!readOnly && shareUrl && (
          <div className="no-print mt-3 flex items-center gap-2">
            <label htmlFor="share-url" className="sr-only">Share link</label>
            <Input id="share-url" readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} className="h-9 text-xs" />
            <Button size="sm" variant="secondary" onClick={copy}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}{copied ? "Copied" : "Copy"}</Button>
          </div>
        )}
        {msg && <div className="no-print mt-3" role="status" aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="info"><Bot className="h-3.5 w-3.5" aria-hidden />AI-generated analysis</Badge>
        <span className="text-xs text-navy-700">Analysis version {report.analysis_version}</span>
      </div>
      <Notice tone="warn"><strong>This is not medical advice.</strong> {report.disclaimer}</Notice>

      <section aria-labelledby="claims-h">
        <h2 id="claims-h" className="text-xl font-bold text-navy-900">Claims analyzed ({report.claims.length})</h2>
        <p className="mt-1 text-sm text-navy-700">Each claim has an evidence classification and a separate potential-harm level. Truveliq does not produce a single “truth score”.</p>
        <div className="mt-4 space-y-4">
          {report.claims.length === 0 && <Notice>No distinct health claims were identified in this content.</Notice>}
          {report.claims.map((c) => <ClaimCard key={c.id} claim={c} citationNumber={citationNumber} videoUrl={report.url} analysisId={readOnly ? undefined : report.id} />)}
        </div>
      </section>

      <section aria-labelledby="cred-h">
        <h2 id="cred-h" className="text-xl font-bold text-navy-900">Credential checks</h2>
        {report.credential_checks.length === 0 ? (
          <p className="mt-2 text-sm text-navy-700">No credentials were claimed or checked in this content.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {report.credential_checks.map((c, i) => (
              <li key={i} className="print-card rounded-xl border border-navy-100 bg-white p-4">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-navy-900">{c.claimed_name}</span><CredentialBadge value={c.status} /></div>
                <p className="mt-1 text-sm text-navy-800">{c.note}</p>
                <p className="mt-1 text-xs text-navy-600">{CREDENTIAL_LABEL[c.status]}. Absence of a record does not mean someone is not a doctor. <Link href="/corrections" className="underline">Dispute or request removal</Link>.</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="cites-h">
        <h2 id="cites-h" className="text-xl font-bold text-navy-900">Evidence and citations ({report.citations.length})</h2>
        {report.citations.length === 0 ? (
          <p className="mt-2 text-sm text-navy-700">No published evidence was retrieved for this analysis, so claims without support are marked accordingly, not “contradicted”.</p>
        ) : (
          <ol className="mt-3 space-y-3">{report.citations.map((c, i) => <CitationItem key={c.id} c={c} index={i + 1} />)}</ol>
        )}
      </section>

      <section aria-labelledby="lim-h" className="print-card rounded-2xl border border-navy-100 bg-navy-50/60 p-5">
        <h2 id="lim-h" className="text-xl font-bold text-navy-900">Limitations</h2>
        {report.limitations.length > 0 ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy-800">{report.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p className="mt-2 text-sm text-navy-800">No specific limitations were recorded.</p>}
        <p className="mt-3 text-xs text-navy-700">AI-generated analysis can be wrong or incomplete and has not been independently clinically verified. See our <Link href="/evidence" className="underline">methodology</Link> and <Link href="/medical-disclaimer" className="underline">Medical Disclaimer</Link>.</p>
      </section>
    </div>
  );
}

function CorrectionDialog({ report, readOnly }: { report: Report; readOnly: boolean }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<"report" | "claim" | "credential">("report");
  const [claimId, setClaimId] = useState(report.claims[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 10) return setErr("Please describe the problem in a little more detail.");
    setBusy(true); setErr(null);
    try {
      await api.submitCorrection(report.id, {
        target,
        ...(target === "claim" && claimId ? { claim_id: claimId } : {}),
        message: message.trim(),
        ...(email.trim() ? { contact_email: email.trim() } : {}),
      });
      setDone(true);
    } catch (e2) {
      setErr(readOnly ? "Corrections on shared reports need a Truveliq account. Use the corrections form instead." : errMsg(e2));
    } finally { setBusy(false); }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => { setOpen(true); setDone(false); }}><Flag className="h-4 w-4" aria-hidden />Report correction</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Report a correction</DialogTitle>
          <DialogDescription>Think something here is wrong, outdated, or unfair? Tell us and a reviewer will look at it.</DialogDescription>
          {done ? (
            <div className="mt-4 space-y-3">
              <Notice tone="ok">Thank you. Your correction was submitted for review.</Notice>
              <Button onClick={() => setOpen(false)}>Close</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div>
                <Label htmlFor="corr-target">What is this about?</Label>
                <Select id="corr-target" value={target} onChange={(e) => setTarget(e.target.value as typeof target)}>
                  <option value="report">The report overall</option>
                  <option value="claim" disabled={!report.claims.length}>A specific claim</option>
                  <option value="credential" disabled={!report.credential_checks.length}>A credential check</option>
                </Select>
              </div>
              {target === "claim" && (
                <div>
                  <Label htmlFor="corr-claim">Claim</Label>
                  <Select id="corr-claim" value={claimId} onChange={(e) => setClaimId(e.target.value)}>
                    {report.claims.map((c) => <option key={c.id} value={c.id}>{c.claim_text.slice(0, 80)}</option>)}
                  </Select>
                </div>
              )}
              <div>
                <Label htmlFor="corr-msg">What should be corrected?</Label>
                <Textarea id="corr-msg" required value={message} onChange={(e) => setMessage(e.target.value)} rows={5} />
              </div>
              <div>
                <Label htmlFor="corr-email">Contact email (optional)</Label>
                <Input id="corr-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Submit correction"}</Button>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
