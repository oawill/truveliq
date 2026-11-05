"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Input, Label, Select, Textarea } from "@truvexa/ui";
import type { PersonalDataRequest } from "@truvexa/shared";
import { api, errMsg } from "@/lib/api";
import { Notice } from "./states";

function Inner() {
  const params = useSearchParams();
  const initial = params.get("kind");
  const [kind, setKind] = useState<PersonalDataRequest["kind"]>(initial === "removal" || initial === "dispute" ? initial : "correction");
  const [name, setName] = useState(""); const [details, setDetails] = useState(""); const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (details.trim().length < 10) return setErr("Please give us a few more details so we can review this.");
    setBusy(true); setErr(null);
    try { await api.submitPersonalDataRequest({ kind, subject_name: name.trim(), details: details.trim(), contact_email: email.trim() }); setDone(true); }
    catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }
  if (done) return <Notice tone="ok">Thank you. We’ve received your request and a person will review it. We may contact you at the email you provided.</Notice>;
  return (
    <form onSubmit={submit} className="max-w-xl space-y-4">
      <div><Label htmlFor="cf-kind">Request type</Label>
        <Select id="cf-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="correction">Correction — something is inaccurate</option>
          <option value="dispute">Dispute — I disagree with a credential result or assessment</option>
          <option value="removal">Removal — remove my information</option>
        </Select></div>
      <div><Label htmlFor="cf-name">Name of the person or entity concerned</Label><Input id="cf-name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div><Label htmlFor="cf-details">Details</Label><Textarea id="cf-details" required rows={6} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Where did you see it (report link, credential check)? What is wrong? What should change?" /></div>
      <div><Label htmlFor="cf-email">Your contact email</Label><Input id="cf-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit request"}</Button>
    </form>
  );
}
export function CorrectionsForm() { return <Suspense fallback={null}><Inner /></Suspense>; }
