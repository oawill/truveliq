"use client";
import { useState } from "react";
import type { ClaimCheckResponse } from "@truvexa/shared";
import { Badge, Button, Label, Textarea } from "@truvexa/ui";
import { Bot } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { ClaimCard } from "./report-view";
import { CitationItem } from "./citation-list";
import { Notice } from "./states";

export function ClaimTextCheck() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<ClaimCheckResponse | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim().length < 10) return setErr("Enter the claim or ad copy you want checked (at least a sentence).");
    setBusy(true); setErr(null); setRes(null);
    try { setRes(await api.checkClaim({ claim_text: text.trim() })); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  const cn = new Map((res?.citations ?? []).map((c, i) => [c.id, i + 1]));

  return (
    <div className="space-y-6">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <Label htmlFor="claim-text">Paste a health claim or advertisement text</Label>
          <Textarea id="claim-text" rows={6} value={text} onChange={(e) => { setText(e.target.value); setErr(null); }} placeholder="e.g. “This herbal tea cures diabetes in 7 days.”" />
        </div>
        {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Checking claim…" : "Check this claim"}</Button>
      </form>
      <div aria-live="polite">
        {res && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><Badge variant="info"><Bot className="h-3.5 w-3.5" aria-hidden />AI-generated analysis</Badge><span className="text-xs text-navy-700">Analyzed {fmtDate(res.analysis_date, true)} · Evidence retrieved {res.evidence_retrieved_at ? fmtDate(res.evidence_retrieved_at, true) : "none"}</span></div>
            {res.claims.length === 0 && <Notice>No distinct health claims were identified in that text.</Notice>}
            {res.claims.map((c) => <ClaimCard key={c.id} claim={c} citationNumber={cn} videoUrl="" />)}
            {res.citations.length > 0 && <ol className="space-y-3">{res.citations.map((c, i) => <CitationItem key={c.id} c={c} index={i + 1} />)}</ol>}
            {res.limitations.length > 0 && <Notice><strong>Limitations:</strong><ul className="mt-1 list-disc pl-5">{res.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul></Notice>}
            <Notice tone="warn">{res.disclaimer}</Notice>
          </div>
        )}
      </div>
    </div>
  );
}
