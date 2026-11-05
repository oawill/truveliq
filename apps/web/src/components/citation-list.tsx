import { ExternalLink, FlaskConical, BadgeCheck, AlertCircle } from "lucide-react";
import type { EvidenceCitation } from "@truvexa/shared";
import { fmtDate, safeHref } from "@/lib/format";

const POP: Record<EvidenceCitation["population"], string> = {
  human: "Human study", animal: "Animal study", in_vitro: "Laboratory (in vitro)", mixed: "Mixed populations", unknown: "Population not stated",
};

export function CitationItem({ c, index }: { c: EvidenceCitation; index?: number }) {
  const href = safeHref(c.url);
  return (
    <li id={index ? `cite-${c.id}` : undefined} className="print-card rounded-xl border border-navy-100 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold text-navy-900">
          {index ? <span className="mr-1.5 text-teal-800">[{index}]</span> : null}{c.title}
        </p>
        {c.verified_retrieved ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-900"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Retrieved from source</span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900"><AlertCircle className="h-3.5 w-3.5" aria-hidden />Not verified as retrieved</span>
        )}
      </div>
      <p className="mt-1 text-xs text-navy-700">
        {[c.authors_or_org, c.published_date ? fmtDate(c.published_date) : null, c.doi ? `DOI ${c.doi}` : null].filter(Boolean).join(" · ")}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        <span className="inline-flex items-center gap-1 rounded-md bg-navy-50 px-2 py-0.5 font-medium text-navy-800"><FlaskConical className="h-3 w-3" aria-hidden />{c.study_type ?? "Study type not stated"}</span>
        <span className="rounded-md bg-navy-50 px-2 py-0.5 font-medium text-navy-800">{POP[c.population]}</span>
        {c.sample_size != null && <span className="rounded-md bg-navy-50 px-2 py-0.5 font-medium text-navy-800">n = {c.sample_size.toLocaleString()}</span>}
        <span className="rounded-md bg-navy-50 px-2 py-0.5 font-medium text-navy-800">Source: {c.source}</span>
      </div>
      {c.key_findings && <p className="mt-2 text-sm text-navy-800"><span className="font-semibold">Key findings:</span> {c.key_findings}</p>}
      {c.limitations && <p className="mt-1 text-sm text-navy-800"><span className="font-semibold">Limitations:</span> {c.limitations}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-navy-700">
        <span>Retrieved {fmtDate(c.retrieved_at, true)}</span>
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-teal-800 underline underline-offset-2">
            Open source <ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : <span>No valid link available</span>}
      </div>
    </li>
  );
}
