"use client";
import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { CredentialCheckResponse } from "@truvexa/shared";
import { Button, Input, Label, Select } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDate, safeHref } from "@/lib/format";
import { CredentialBadge, CRED_STYLE } from "./claim-badges";
import { Notice } from "./states";

export const COUNTRIES: [string, string][] = [
  ["US", "United States"], ["GB", "United Kingdom"], ["NG", "Nigeria"], ["CA", "Canada"], ["AU", "Australia"], ["NZ", "New Zealand"],
  ["IE", "Ireland"], ["IN", "India"], ["ZA", "South Africa"], ["GH", "Ghana"], ["KE", "Kenya"], ["SG", "Singapore"], ["AE", "United Arab Emirates"],
];

const MEANING: Record<CredentialCheckResponse["status"], string> = {
  verified: "A matching record was found in the public register.",
  possible_match: "We found a similar record but could not confirm it is the same person. Please confirm details with the register.",
  not_verified: "We did not find a matching record. This is NOT evidence that the person is not a doctor.",
  source_unavailable: "The register could not be reached, so no conclusion can be drawn. Try again later.",
};

export function VerifyDoctor() {
  const [f, setF] = useState({ name: "", country: "US", jurisdiction: "", specialty: "", registration_number: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<CredentialCheckResponse | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.name.trim().length < 2) return setErr("Enter the practitioner’s name.");
    setBusy(true); setErr(null); setRes(null);
    try {
      setRes(await api.checkCredential({
        name: f.name.trim(), country: f.country,
        ...(f.jurisdiction.trim() ? { jurisdiction: f.jurisdiction.trim() } : {}),
        ...(f.specialty.trim() ? { specialty: f.specialty.trim() } : {}),
        ...(f.registration_number.trim() ? { registration_number: f.registration_number.trim() } : {}),
      }));
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  const registerHref = safeHref(res?.register_url);
  const dispute = res?.dispute_url && res.dispute_url.startsWith("/") ? res.dispute_url : "/corrections";

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div><Label htmlFor="dn">Full name</Label><Input id="dn" value={f.name} onChange={set("name")} required autoComplete="off" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="dc">Country of registration</Label>
            <Select id="dc" value={f.country} onChange={set("country")}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></div>
          <div><Label htmlFor="dj">State / jurisdiction (optional)</Label><Input id="dj" value={f.jurisdiction} onChange={set("jurisdiction")} placeholder="e.g. California" /></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="ds">Specialty (optional)</Label><Input id="ds" value={f.specialty} onChange={set("specialty")} /></div>
          <div><Label htmlFor="dr">Registration number (optional)</Label><Input id="dr" value={f.registration_number} onChange={set("registration_number")} /></div>
        </div>
        {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Checking register…" : "Check credential"}</Button>
        <Notice>Absence of a record does not mean someone is not a doctor. Registers differ by country and may be incomplete, out of date, or use different name spellings.</Notice>
      </form>

      <div aria-live="polite">
        {res && (
          <div className={`rounded-2xl border-2 p-5 ${CRED_STYLE[res.status].cls}`}>
            <div className="flex flex-wrap items-center gap-2"><CredentialBadge value={res.status} className="bg-white/70" /></div>
            <p className="mt-3 text-sm font-medium">{MEANING[res.status]}</p>
            {res.explanation && <p className="mt-2 text-sm">{res.explanation}</p>}
            <p className="mt-3 text-sm"><span className="font-semibold">Register checked:</span> {res.register_name}{registerHref && <> · <a href={registerHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold underline">Open register <ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only">(opens in a new tab)</span></a></>}</p>
            <p className="text-xs">Checked {fmtDate(res.checked_at, true)}</p>
            {res.matches.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-xl bg-white/70 p-1">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Register matches</caption>
                  <thead><tr className="text-xs uppercase text-navy-700"><th scope="col" className="p-2">Name</th><th scope="col" className="p-2">Reg. no.</th><th scope="col" className="p-2">Status</th><th scope="col" className="p-2">Specialty</th></tr></thead>
                  <tbody>{res.matches.map((m, i) => (
                    <tr key={i} className="border-t border-navy-100"><td className="p-2">{m.name}</td><td className="p-2">{m.registration_number ?? "—"}</td><td className="p-2">{m.status_text ?? "—"}</td><td className="p-2">{m.specialty ?? "—"}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            <p className="mt-4 rounded-lg bg-white/70 p-3 text-sm font-medium text-navy-900">{res.caveat || "Absence of a record does not mean someone is not a doctor."}</p>
            <p className="mt-3 text-sm">Record wrong or want it removed? <Link href={dispute} className="font-semibold underline">Dispute or request removal</Link>.</p>
          </div>
        )}
      </div>
    </div>
  );
}
