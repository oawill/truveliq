"use client";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import type { SupplementReport } from "@truvexa/shared";
import { Button, Input, Label, Textarea } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { ClassificationBadge, HarmBadge } from "./claim-badges";
import { CitationItem } from "./citation-list";
import { Notice } from "./states";

const MAX_IMG = 4 * 1024 * 1024;

function Bullets({ title, items, tone }: { title: string; items: string[]; tone?: "warn" }) {
  if (!items.length) return null;
  return (
    <div className={tone === "warn" ? "rounded-xl border border-amber-300 bg-amber-50 p-3" : ""}>
      <h4 className="text-sm font-semibold text-navy-900">{title}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-navy-800">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}

export function Supplements() {
  const [f, setF] = useState({ product_name: "", ingredients: "", claimed_benefits: "", manufacturer: "", product_url: "", medications: "" });
  const [img, setImg] = useState<{ name: string; b64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<SupplementReport | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return setImg(null);
    if (!file.type.startsWith("image/")) { setErr("Please choose an image file (JPG, PNG, WebP)."); e.target.value = ""; return; }
    if (file.size > MAX_IMG) { setErr("That image is larger than 4 MB. Please choose a smaller one."); e.target.value = ""; return; }
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); setImg({ name: file.name, b64: s.slice(s.indexOf(",") + 1) }); setErr(null); };
    r.onerror = () => setErr("Couldn’t read that image.");
    r.readAsDataURL(file);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.product_name.trim()) return setErr("Enter the product name.");
    setBusy(true); setErr(null); setRes(null);
    const body = {
      product_name: f.product_name.trim(),
      ...(f.ingredients.trim() ? { ingredients: f.ingredients.trim() } : {}),
      ...(f.claimed_benefits.trim() ? { claimed_benefits: f.claimed_benefits.trim() } : {}),
      ...(f.manufacturer.trim() ? { manufacturer: f.manufacturer.trim() } : {}),
      ...(f.product_url.trim() ? { product_url: f.product_url.trim() } : {}),
      ...(f.medications.trim() ? { medications: f.medications.trim() } : {}),
      ...(img ? { label_image_base64: img.b64 } : {}),
    };
    try { setRes(await api.checkSupplement(body)); } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div><Label htmlFor="sp-name">Product name</Label><Input id="sp-name" value={f.product_name} onChange={set("product_name")} required /></div>
        <div><Label htmlFor="sp-ing">Ingredients</Label><Textarea id="sp-ing" value={f.ingredients} onChange={set("ingredients")} rows={3} placeholder="e.g. ashwagandha root extract 300 mg, black pepper extract" /></div>
        <div><Label htmlFor="sp-ben">Claimed benefits</Label><Textarea id="sp-ben" value={f.claimed_benefits} onChange={set("claimed_benefits")} rows={3} placeholder="What does the product say it does?" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="sp-man">Manufacturer</Label><Input id="sp-man" value={f.manufacturer} onChange={set("manufacturer")} /></div>
          <div><Label htmlFor="sp-url">Product URL</Label><Input id="sp-url" type="url" value={f.product_url} onChange={set("product_url")} placeholder="https://" /></div>
        </div>
        <div>
          <Label htmlFor="sp-img">Label photo (optional)</Label>
          <input id="sp-img" type="file" accept="image/*" onChange={onFile} className="block w-full text-sm text-navy-800 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:font-semibold file:text-teal-900 hover:file:bg-teal-100" />
          <p className="mt-1 text-xs text-navy-600">{img ? `Selected: ${img.name}` : "JPG/PNG/WebP up to 4 MB. Used to read the label; not stored by default."}</p>
        </div>
        <div>
          <Label htmlFor="sp-med">Medications you take (optional)</Label>
          <Textarea id="sp-med" value={f.medications} onChange={set("medications")} rows={2} placeholder="Only used to flag possible interactions to discuss with a clinician" />
        </div>
        {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Checking…" : "Check supplement"}</Button>
        <Notice>Educational information only. Truveliq never advises starting, changing, or stopping any medication or treatment — talk to a pharmacist or doctor.</Notice>
      </form>

      <div aria-live="polite">
        {busy && <p className="text-sm text-navy-700">Reviewing ingredients and retrieving evidence…</p>}
        {res && <SupplementResult r={res} />}
      </div>
    </div>
  );
}

function SupplementResult({ r }: { r: SupplementReport }) {
  const idx = new Map(r.citations.map((c, i) => [c.id, i + 1]));
  const refs = (ids: string[]) => ids.map((id) => idx.get(id)).filter(Boolean).map((n) => `[${n}]`).join(" ");
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-navy-900">{r.product_name}</h2>
      <Bullets title="Unsupported cure claims" items={r.unsupported_cure_claims} tone="warn" />
      <Bullets title="Regulatory warnings" items={r.regulatory_warnings} tone="warn" />

      <section aria-labelledby="ing-h">
        <h3 id="ing-h" className="text-lg font-semibold text-navy-900">Ingredient findings</h3>
        {r.ingredients.length === 0 ? <p className="mt-1 text-sm text-navy-700">No ingredient findings were produced.</p> : (
          <ul className="mt-2 space-y-3">{r.ingredients.map((i, k) => (
            <li key={k} className="rounded-xl border border-navy-100 bg-white p-4">
              <p className="font-semibold text-navy-900">{i.ingredient}</p>
              <p className="mt-1 text-sm text-navy-800">{i.evidence_summary} <span className="text-teal-800">{refs(i.citation_ids)}</span></p>
              <div className="mt-2 space-y-2">
                <Bullets title="Safety concerns" items={i.safety_concerns} />
                <Bullets title="Possible interactions — cautions to discuss with a pharmacist or doctor" items={i.possible_interactions} tone="warn" />
                <Bullets title="Regulatory notes" items={i.regulatory_notes} />
              </div>
            </li>
          ))}</ul>
        )}
      </section>

      {r.benefit_assessments.length > 0 && (
        <section aria-labelledby="ben-h">
          <h3 id="ben-h" className="text-lg font-semibold text-navy-900">Claimed benefits</h3>
          <ul className="mt-2 space-y-3">{r.benefit_assessments.map((b, k) => (
            <li key={k} className="rounded-xl border border-navy-100 bg-white p-4">
              <p className="font-medium text-navy-900">“{b.claim_text}”</p>
              <div className="mt-2 flex flex-wrap gap-2"><ClassificationBadge value={b.classification} /><HarmBadge value={b.harm_level} /></div>
              <p className="mt-2 text-sm text-navy-800">{b.explanation} <span className="text-teal-800">{refs(b.citation_ids)}</span></p>
            </li>
          ))}</ul>
        </section>
      )}

      <Bullets title="Limitations" items={r.limitations} />
      <section aria-labelledby="sc-h">
        <h3 id="sc-h" className="text-lg font-semibold text-navy-900">Citations</h3>
        {r.citations.length === 0 ? <p className="mt-1 text-sm text-navy-700">No evidence was retrieved.</p> : <ol className="mt-2 space-y-3">{r.citations.map((c, i) => <CitationItem key={c.id} c={c} index={i + 1} />)}</ol>}
      </section>
      <p className="flex items-start gap-2 rounded-xl bg-navy-50 p-3 text-xs text-navy-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{r.disclaimer}</span></p>
    </div>
  );
}
