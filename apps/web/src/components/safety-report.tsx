"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ExternalLink, Siren } from "lucide-react";
import type { AdverseSeverity, SafetyGuidance } from "@truvexa/shared";
import { Button, Label, Select, Textarea, Input } from "@truvexa/ui";
import { api, errMsg, isAuthError } from "@/lib/api";
import { SEVERITY_LABEL, URGENT_TEXT } from "@/lib/community";
import { safeHref } from "@/lib/format";
import { COUNTRIES } from "./verify-doctor";
import { Loading, Notice } from "./states";

function Urgent() {
  return <div role="alert" className="flex gap-3 rounded-xl border-2 border-red-600 bg-red-50 p-4 text-red-950"><Siren className="mt-0.5 h-5 w-5 shrink-0" aria-hidden /><p className="text-sm font-semibold">{URGENT_TEXT}</p></div>;
}

function Guidance({ g }: { g: SafetyGuidance }) {
  return (
    <section aria-labelledby="g-h" className="space-y-3 rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
      <h2 id="g-h" className="text-lg font-bold text-navy-900">Where to report officially ({g.country})</h2>
      <p className="text-sm text-navy-800">{g.emergency_note}</p>
      {g.reporting_options.length === 0 ? <p className="text-sm text-navy-700">No official reporting links are listed for this country. Contact your local health authority or pharmacist.</p> : (
        <ul className="space-y-2">{g.reporting_options.map((o) => { const h = safeHref(o.url); return (
          <li key={o.url} className="rounded-lg bg-navy-50 p-3 text-sm">
            {h ? <a href={h} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-teal-800 underline">{o.name}<ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only">(opens in a new tab)</span></a> : <span className="font-semibold">{o.name}</span>}
            {o.note && <p className="mt-0.5 text-navy-700">{o.note}</p>}
          </li>); })}</ul>
      )}
      <p className="text-xs text-navy-700">{g.disclaimer}</p>
    </section>
  );
}

function Inner() {
  const params = useSearchParams();
  const [f, setF] = useState({ supplement_name: params.get("supplement") ?? "", description: "", severity: "unsure" as AdverseSeverity, country: "US", seen_clinician: false });
  const [guidance, setGuidance] = useState<SafetyGuidance | null>(null);
  const [gErr, setGErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ id: string; severity: AdverseSeverity } | null>(null);

  useEffect(() => {
    let live = true;
    setGErr(null);
    api.safetyGuidance(f.country).then((g) => live && setGuidance(g)).catch((e) => { if (live) { setGuidance(null); setGErr(errMsg(e)); } });
    return () => { live = false; };
  }, [f.country]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setLocalErr(null);
    if (!f.supplement_name.trim()) return setLocalErr("Enter the supplement name.");
    if (f.description.trim().length < 10) return setLocalErr("Please describe what happened.");
    setBusy(true);
    try {
      const slug = params.get("supplement") ?? undefined;
      const r = await api.reportAdverseEvent({
        supplement_name: f.supplement_name.trim(), description: f.description.trim(), severity: f.severity, country: f.country, seen_clinician: f.seen_clinician,
        ...(slug ? { supplement_slug: slug } : {}), ...(params.get("experience") ? { experience_id: params.get("experience")! } : {}),
      });
      setSubmitted({ id: r.id, severity: f.severity }); setGuidance(r.guidance);
    } catch (e2) { setErr(e2); } finally { setBusy(false); }
  }
  const serious = f.severity === "serious" || f.severity === "life_threatening";

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-4">
        <Urgent />
        {submitted ? (
          <div role="status" aria-live="polite" className="space-y-3">
            <Notice tone="ok"><strong>Your community safety report was received</strong> (reference {submitted.id}). Truveliq reviews these reports; we don’t infer that a supplement caused what happened.</Notice>
            {(submitted.severity === "serious" || submitted.severity === "life_threatening") && <Urgent />}
            <Button variant="outline" onClick={() => setSubmitted(null)}>Submit another report</Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <Notice tone="warn">This is a community report to Truveliq, <strong>not an official regulatory report</strong>, and it does not say a supplement caused anything. Please also report officially using the links shown. Don’t include your name or medication lists.</Notice>
            <div><Label htmlFor="s-sup">Supplement or product *</Label><Input id="s-sup" value={f.supplement_name} onChange={(e) => setF({ ...f, supplement_name: e.target.value })} required /></div>
            <div><Label htmlFor="s-desc">What happened? *</Label><Textarea id="s-desc" rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="s-sev">How severe was it? *</Label><Select id="s-sev" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as AdverseSeverity })}>{(Object.keys(SEVERITY_LABEL) as AdverseSeverity[]).map((k) => <option key={k} value={k}>{SEVERITY_LABEL[k]}</option>)}</Select></div>
              <div><Label htmlFor="s-cty">Country *</Label><Select id="s-cty" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></div>
            </div>
            {serious && <Urgent />}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-teal-700" checked={f.seen_clinician} onChange={(e) => setF({ ...f, seen_clinician: e.target.checked })} />I have spoken to a doctor or pharmacist about this</label>
            {localErr && <p role="alert" className="text-sm font-medium text-red-700">{localErr}</p>}
            {err != null && <p role="alert" className="text-sm font-medium text-red-700">{errMsg(err)}{isAuthError(err) && <> <Link href="/login?next=/community/safety" className="underline">Log in</Link> to submit.</>}</p>}
            <Button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit safety report"}</Button>
          </form>
        )}
      </div>
      <div aria-live="polite">
        {guidance ? <Guidance g={guidance} /> : gErr ? <Notice tone="warn">Couldn’t load official reporting links right now ({gErr}). Please contact your local health authority or pharmacist.</Notice> : <Loading label="Loading reporting links…" />}
      </div>
    </div>
  );
}
export function SafetyReport() { return <Suspense fallback={null}><Inner /></Suspense>; }
