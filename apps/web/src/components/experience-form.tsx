"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { DisclosureType, DurationBucket, ExperienceInput, ExperienceOutcome, MyExperience } from "@truvexa/shared";
import { TruveliqApiError } from "@truvexa/shared";
import { Button, Input, Label, Select, Textarea } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { DISCLOSURE_LABEL, DURATION_LABEL, DURATION_ORDER, OUTCOME_LABEL } from "@/lib/community";
import { Notice } from "./states";

const MAX_IMG = 4 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Props = { existing?: MyExperience; onSaved?: (e: MyExperience) => void; onCancel?: () => void };

function Inner({ existing, onSaved, onCancel }: Props) {
  const params = useSearchParams();
  const [f, setF] = useState({
    supplement_name: existing?.supplement_name ?? params.get("supplement") ?? "",
    product_name: existing?.product_name ?? "",
    ingredients: "",
    reason_for_use: existing?.reason_for_use ?? "",
    duration: (existing?.duration ?? "1_3_months") as DurationBucket,
    dosage: existing?.dosage ?? "",
    frequency: existing?.frequency ?? "",
    outcome: (existing?.outcome ?? "unsure") as ExperienceOutcome,
    description: existing?.description ?? "",
    side_effects: existing?.side_effects ?? "",
    other_changes: existing?.other_changes ?? "",
    display_anonymously: true,
    disclosure_type: (existing?.disclosure.type ?? "none") as DisclosureType,
    disclosure_details: existing?.disclosure.details ?? "",
    consent_public_display: false,
    consent_privacy_ack: false,
    website: "",
  });
  const [img, setImg] = useState<{ name: string; b64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [danger, setDanger] = useState<string | null>(null);
  const [result, setResult] = useState<MyExperience | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const tick = (k: "display_anonymously" | "consent_public_display" | "consent_privacy_ack") => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.checked }));

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return setImg(null);
    if (!OK_TYPES.includes(file.type)) { setErr("Label photo must be a JPG, PNG or WebP image."); e.target.value = ""; return; }
    if (file.size > MAX_IMG) { setErr("That image is larger than 4 MB."); e.target.value = ""; return; }
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); setImg({ name: file.name, b64: s.slice(s.indexOf(",") + 1) }); setErr(null); };
    r.readAsDataURL(file);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setDanger(null);
    if (!f.supplement_name.trim()) return setErr("Enter the supplement name.");
    if (!f.reason_for_use.trim()) return setErr("Tell us, in general terms, why you took it.");
    if (f.description.trim().length < 20) return setErr("Please describe your experience in a little more detail (at least a sentence or two).");
    if (f.disclosure_type !== "none" && !f.disclosure_details.trim()) return setErr("Please describe the relationship you are disclosing.");
    if (!f.consent_public_display || !f.consent_privacy_ack) return setErr("Both consent boxes are required to share your experience.");
    const opt = (v: string) => (v.trim() ? v.trim() : undefined);
    const body: ExperienceInput = {
      supplement_name: f.supplement_name.trim(),
      product_name: opt(f.product_name), ingredients: opt(f.ingredients),
      reason_for_use: f.reason_for_use.trim(), duration: f.duration,
      dosage: opt(f.dosage), frequency: opt(f.frequency), outcome: f.outcome,
      description: f.description.trim(), side_effects: opt(f.side_effects), other_changes: opt(f.other_changes),
      ...(img ? { label_image_base64: img.b64 } : {}),
      display_anonymously: f.display_anonymously,
      disclosure: { type: f.disclosure_type, details: f.disclosure_type === "none" ? null : f.disclosure_details.trim() },
      consent_public_display: f.consent_public_display, consent_privacy_ack: f.consent_privacy_ack,
      website: f.website,
    };
    setBusy(true);
    try {
      const r = existing ? await api.updateExperience(existing.id, body) : await api.createExperience(body);
      setResult(r); onSaved?.(r);
    } catch (e2) {
      if (e2 instanceof TruveliqApiError && e2.code === "dangerous_advice") {
        setDanger("Truveliq cannot publish content that advises stopping or avoiding prescribed medication. Your text is still here: please remove that advice and try again. Sharing what happened to you is welcome; telling others to stop treatment is not.");
      } else if (e2 instanceof TruveliqApiError && e2.status === 409) {
        setErr("It looks like you already shared a very similar experience for this supplement. Check your stories, or edit the existing one.");
      } else setErr(errMsg(e2));
    } finally { setBusy(false); }
  }

  if (result) {
    return (
      <div className="space-y-3" role="status" aria-live="polite">
        {result.status === "published" ? <Notice tone="ok"><strong>Thank you. Your experience is published.</strong> It appears in the community feed as a personal testimonial.</Notice>
          : <Notice tone="warn"><strong>Held for review.</strong> A moderator will check your story before it appears. {result.screening_flags.length > 0 && <>It was held because: {result.screening_flags.join("; ")}.</>}</Notice>}
        <div className="flex gap-2"><Button asChild><Link href="/community/my-stories">View my stories</Link></Button>{!existing && <Button variant="outline" onClick={() => { setResult(null); setF((p) => ({ ...p, description: "", consent_public_display: false, consent_privacy_ack: false })); }}>Share another</Button>}</div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl space-y-5">
      <Notice><strong>Please don’t include names, diagnoses or medication lists</strong> (yours or anyone else’s). You don’t need to. Describe your experience in general terms. Read the <Link href="/community/guidelines" className="font-semibold underline">community guidelines</Link>.</Notice>
      <div className="hidden" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={set("website")} /></label></div>

      <fieldset className="space-y-4"><legend className="text-base font-semibold text-navy-900">About the supplement</legend>
        <div><Label htmlFor="x-sup">Supplement name *</Label><Input id="x-sup" value={f.supplement_name} onChange={set("supplement_name")} required /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="x-prod">Product / brand (optional)</Label><Input id="x-prod" value={f.product_name} onChange={set("product_name")} /></div>
          <div><Label htmlFor="x-ing">Ingredients (optional)</Label><Input id="x-ing" value={f.ingredients} onChange={set("ingredients")} /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="x-dose">Dose (optional)</Label><Input id="x-dose" value={f.dosage} onChange={set("dosage")} /></div>
          <div><Label htmlFor="x-freq">How often (optional)</Label><Input id="x-freq" value={f.frequency} onChange={set("frequency")} /></div>
        </div>
        <div><Label htmlFor="x-img">Label photo (optional)</Label>
          <input id="x-img" type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:font-semibold file:text-teal-900" />
          <p className="mt-1 text-xs text-navy-600">{img ? `Selected: ${img.name}` : "JPG, PNG or WebP, up to 4 MB. Used for checking only; not shown publicly."}</p></div>
      </fieldset>

      <fieldset className="space-y-4"><legend className="text-base font-semibold text-navy-900">Your experience</legend>
        <div><Label htmlFor="x-reason">Why did you take it? (general reason) *</Label><Input id="x-reason" value={f.reason_for_use} onChange={set("reason_for_use")} required placeholder="e.g. trouble sleeping, general wellbeing" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="x-dur">How long did you take it? *</Label><Select id="x-dur" value={f.duration} onChange={set("duration")}>{DURATION_ORDER.map((d) => <option key={d} value={d}>{DURATION_LABEL[d]}</option>)}</Select></div>
          <div><Label htmlFor="x-out">What did you notice? *</Label><Select id="x-out" value={f.outcome} onChange={set("outcome")}>{(Object.keys(OUTCOME_LABEL) as ExperienceOutcome[]).map((k) => <option key={k} value={k}>{OUTCOME_LABEL[k]}</option>)}</Select></div>
        </div>
        <div><Label htmlFor="x-desc">Describe your experience *</Label><Textarea id="x-desc" rows={6} value={f.description} onChange={set("description")} required /></div>
        <div><Label htmlFor="x-side">Side effects (optional)</Label><Textarea id="x-side" rows={2} value={f.side_effects} onChange={set("side_effects")} /></div>
        <div><Label htmlFor="x-other">Other changes at the same time (optional)</Label><Textarea id="x-other" rows={2} value={f.other_changes} onChange={set("other_changes")} placeholder="Other treatments, diet, sleep, exercise…" /><p className="mt-1 text-xs text-navy-600">Other changes make it hard to know what caused an effect.</p></div>
      </fieldset>

      <fieldset className="space-y-4"><legend className="text-base font-semibold text-navy-900">Disclosure</legend>
        <div><Label htmlFor="x-dis">Do you have any relationship with the product or seller?</Label>
          <Select id="x-dis" value={f.disclosure_type} onChange={set("disclosure_type")}>{(Object.keys(DISCLOSURE_LABEL) as DisclosureType[]).map((k) => <option key={k} value={k}>{k === "none" ? "No relationship" : DISCLOSURE_LABEL[k]}</option>)}</Select></div>
        {f.disclosure_type !== "none" && <div><Label htmlFor="x-disd">Details of the relationship *</Label><Textarea id="x-disd" rows={2} required value={f.disclosure_details} onChange={set("disclosure_details")} /></div>}
      </fieldset>

      <fieldset className="space-y-3"><legend className="text-base font-semibold text-navy-900">Display and consent</legend>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-teal-700" checked={f.display_anonymously} onChange={tick("display_anonymously")} /><span>Show my story as “Anonymous”.</span></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-teal-700" checked={f.consent_public_display} onChange={tick("consent_public_display")} required /><span>I agree that my story may be displayed publicly on Truveliq. *</span></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-teal-700" checked={f.consent_privacy_ack} onChange={tick("consent_privacy_ack")} required /><span>I confirm my story contains no names, diagnoses, medication lists or other identifying information. *</span></label>
      </fieldset>

      {danger && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950">{danger}</div>}
      {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
      <div className="flex gap-2"><Button type="submit" size="lg" disabled={busy}>{busy ? "Submitting…" : existing ? "Save changes" : "Share my experience"}</Button>{onCancel && <Button type="button" variant="ghost" size="lg" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}
export function ExperienceForm(props: Props) { return <Suspense fallback={null}><Inner {...props} /></Suspense>; }
