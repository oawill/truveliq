import Link from "next/link";
import { AlertOctagon, BadgeCheck, CircleAlert, ExternalLink, FileSearch, FlaskConical, Info, Minus, TrendingDown, TrendingUp, UserSearch } from "lucide-react";
import type { AssessmentVersion, ChangeType, MatchConfidence, ResearchUpdate, SafetyAlert, SourceMonitorStatus } from "@truvexa/shared";
import { Badge, cn } from "@truvexa/ui";
import { ASSESSMENT_STATUS_LABEL, CHANGE_LABEL, NEW_STUDY_NOTE, REASON_LABEL, SOURCE_LABEL } from "@/lib/watch";
import { fmtDate, safeHref } from "@/lib/format";
import { StrengthBadge } from "./community-bits";

const CHANGE_STYLE: Record<ChangeType, { icon: typeof Info; cls: string }> = {
  new_research: { icon: FileSearch, cls: "border-sky-400 bg-sky-50 text-sky-950" },
  potentially_relevant: { icon: FlaskConical, cls: "border-teal-500 bg-teal-50 text-teal-950 border-dashed" },
  safety_updated: { icon: CircleAlert, cls: "border-orange-500 bg-orange-50 text-orange-950" },
  assessment_strengthened: { icon: TrendingUp, cls: "border-emerald-500 bg-emerald-50 text-emerald-950" },
  assessment_weakened: { icon: TrendingDown, cls: "border-amber-500 bg-amber-50 text-amber-950" },
  no_material_change: { icon: Minus, cls: "border-slate-400 bg-slate-100 text-slate-900" },
  requires_expert_review: { icon: UserSearch, cls: "border-violet-500 bg-violet-50 text-violet-950 border-dashed" },
};
export function ChangeBadge({ value }: { value: ChangeType }) {
  const s = CHANGE_STYLE[value]; const Icon = s.icon;
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-semibold", s.cls)}><Icon className="h-3.5 w-3.5" aria-hidden />{CHANGE_LABEL[value]}</span>;
}

export function AlertStatusBadge({ status }: { status: SafetyAlert["status"] }) {
  const v = { active: "danger", superseded: "neutral", expired: "neutral", withdrawn: "warning" } as const;
  const t = { active: "Active", superseded: "Superseded by a newer notice", expired: "Expired", withdrawn: "Withdrawn by the authority" } as const;
  return <Badge variant={v[status]}>{t[status]}</Badge>;
}

export function MatchBadge({ value }: { value: MatchConfidence }) {
  if (value === "possible_name_match") return <Badge variant="warning"><CircleAlert className="h-3.5 w-3.5" aria-hidden />Unverified possible match</Badge>;
  if (value === "ingredient_match") return <Badge variant="info">Ingredient match (not a specific product)</Badge>;
  return <Badge variant="success"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Verified match</Badge>;
}

export function UpdateItem({ u }: { u: ResearchUpdate }) {
  const href = safeHref(u.url);
  return (
    <li id={`u-${u.id}`} className="rounded-xl border border-navy-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2"><ChangeBadge value={u.change_type} /><Badge variant="neutral">{SOURCE_LABEL[u.source]}</Badge><Badge variant="neutral">{u.population === "human" ? "Human study" : u.population === "animal" ? "Animal study" : u.population === "in_vitro" ? "Laboratory study" : u.population === "mixed" ? "Mixed populations" : "Population not stated"}</Badge></div>
      <p className="mt-2 font-semibold text-navy-900">{u.title}</p>
      <p className="mt-1 text-xs text-navy-700">{[u.authors_or_org, u.published_date ? `Published ${fmtDate(u.published_date)}` : null, u.study_type, u.doi ? `DOI ${u.doi}` : `ID ${u.source_id}`].filter(Boolean).join(" · ")}</p>
      <p className="mt-2 text-sm text-navy-800">{u.note}</p>
      {u.matched_supplement_slugs.length > 0 && <p className="mt-1 text-xs text-navy-700">Matched to: {u.matched_supplement_slugs.map((s, i) => <span key={s}>{i > 0 && ", "}<Link href={`/supplements/${s}`} className="underline">{s}</Link></span>)}</p>}
      <p className="mt-2 text-xs text-navy-600">Retrieved {fmtDate(u.retrieved_at, true)} · Found via {SOURCE_LABEL[u.provenance.source]}{u.provenance.query ? ` (search: “${u.provenance.query}”)` : ""}</p>
      {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-800 underline">Open original source <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">(opens in a new tab)</span></a> : null}
    </li>
  );
}

export function NewStudyNote() {
  return <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{NEW_STUDY_NOTE}</p>;
}

export function AlertItem({ a, detail = false }: { a: SafetyAlert; detail?: boolean }) {
  const href = safeHref(a.notice_url);
  const active = a.status === "active";
  return (
    <li id={`a-${a.id}`} className={cn("rounded-xl border-2 p-4", active ? "border-red-400 bg-red-50/60" : "border-navy-200 bg-white")}>
      <div className="flex flex-wrap items-center gap-2">
        <AlertOctagon className={cn("h-5 w-5", active ? "text-red-700" : "text-navy-500")} aria-hidden />
        <AlertStatusBadge status={a.status} /><Badge variant="warning">{REASON_LABEL[a.reason]}</Badge><MatchBadge value={a.match_confidence} />
      </div>
      <h3 className="mt-2 text-base font-semibold text-navy-900">{detail ? a.title : <Link href={`/evidence-watch/alerts/${a.id}`} className="hover:underline">{a.title}</Link>}</h3>
      <p className="mt-1 text-xs text-navy-700">{a.authority} · {a.jurisdiction} · {a.published_date ? `Published ${fmtDate(a.published_date)}` : "Date not given"}</p>
      {a.match_confidence === "possible_name_match" && <p role="note" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm font-semibold text-amber-950">Unverified possible match — verify the product details yourself. This notice may not be about the product you use.</p>}
      {a.match_confidence === "ingredient_match" && <p className="mt-2 text-sm text-navy-800">This notice mentions an ingredient you follow. It is not necessarily about your specific product.</p>}
      {(detail || a.affected_product_details) && a.affected_product_details && <p className="mt-2 text-sm text-navy-800"><span className="font-semibold">Affected product details:</span> {a.affected_product_details}</p>}
      {detail && a.product_names.length > 0 && <p className="mt-2 text-sm text-navy-800"><span className="font-semibold">Products named:</span> {a.product_names.join(", ")}</p>}
      {detail && a.ingredients.length > 0 && <p className="mt-1 text-sm text-navy-800"><span className="font-semibold">Ingredients:</span> {a.ingredients.join(", ")}</p>}
      {a.matched_supplement_slugs.length > 0 && <p className="mt-1 text-xs text-navy-700">Possibly related to: {a.matched_supplement_slugs.map((s, i) => <span key={s}>{i > 0 && ", "}<Link href={`/supplements/${s}`} className="underline">{s}</Link></span>)}</p>}
      <p className="mt-2 text-xs text-navy-600">Retrieved {fmtDate(a.retrieved_at, true)}</p>
      {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-800 underline">Read the official notice <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">(opens in a new tab)</span></a> : null}
    </li>
  );
}

export function SourcePanel({ sources }: { sources: SourceMonitorStatus[] }) {
  if (sources.length === 0) return <p className="text-sm text-navy-700">No source status is available.</p>;
  const v = { connected: "success", pending: "warning", error: "danger" } as const;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {sources.map((s) => (
        <li key={s.source} className="rounded-xl border border-navy-100 bg-white p-3">
          <div className="flex items-center justify-between gap-2"><span className="font-semibold text-navy-900">{s.name}</span><Badge variant={v[s.status]}>{s.status === "connected" ? "Connected" : s.status === "pending" ? "Pending: not yet run" : "Error"}</Badge></div>
          <p className="mt-1 text-xs text-navy-700">Method: {s.method} · Last run {fmtDate(s.last_run_at, true)} · Last success {fmtDate(s.last_success_at, true)} · {s.items_ingested_total} items ingested</p>
          {s.note && <p className="mt-1 text-xs text-navy-800">{s.note}</p>}
        </li>
      ))}
    </ul>
  );
}

export function AssessmentRow({ v }: { v: AssessmentVersion }) {
  return (
    <li className="rounded-xl border border-navy-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-navy-900">{v.outcome}</span><StrengthBadge value={v.strength} /><Badge variant={v.status === "published" ? "success" : v.status === "rejected" ? "danger" : "neutral"}>{ASSESSMENT_STATUS_LABEL[v.status]}</Badge><span className="text-xs text-navy-600">Version {v.version}</span></div>
      <p className="mt-2 text-sm text-navy-800">{v.summary}</p>
      <p className="mt-1 text-xs text-navy-600">Created {fmtDate(v.created_at)} by {v.created_by === "ai" ? "AI (pending human review)" : "reviewer"}{v.approved_at ? ` · approved ${fmtDate(v.approved_at)}` : ""}{v.trigger_update_ids.length > 0 ? ` · triggered by ${v.trigger_update_ids.length} research ${v.trigger_update_ids.length === 1 ? "update" : "updates"}` : ""}</p>
      {v.reviewer_note && <p className="mt-1 rounded-lg bg-navy-50 p-2 text-sm"><span className="font-semibold">Reviewer note:</span> {v.reviewer_note}</p>}
    </li>
  );
}
