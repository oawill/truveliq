"use client";
import Link from "next/link";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import type { SupplementProfile } from "@truvexa/shared";
import { TruveliqApiError } from "@truvexa/shared";
import { Button } from "@truvexa/ui";
import { api, useAsync } from "@/lib/api";
import { FollowButton } from "./follow-button";
import { AssessmentRow } from "./watch-bits";
import { STRENGTH_DEFINITION, STRENGTH_LABEL } from "@/lib/community";
import { fmtDate } from "@/lib/format";
import { AiLabel, CommunitySummaryView, StrengthBadge } from "./community-bits";
import { CitationItem } from "./citation-list";
import { Empty, ErrorBox, Loading, Notice } from "./states";

function Bullets({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-navy-800">{items.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className="text-sm text-navy-700">{empty}</p>;
}
function Sec({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section aria-labelledby={id} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card"><h2 id={id} className="text-lg font-bold text-navy-900">{title}</h2><div className="mt-3 space-y-3">{children}</div></section>;
}

export function SupplementProfileView({ slug }: { slug: string }) {
  const { data, error, loading, reload } = useAsync(() => api.getSupplement(slug), [slug]);
  if (loading) return <Loading label="Loading supplement…" />;
  if (error instanceof TruveliqApiError && error.status === 404) return <Empty title="Supplement not found" action={<Button asChild><Link href="/supplements">Browse the directory</Link></Button>}>We couldn’t find that supplement.</Empty>;
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  return <Profile p={data} />;
}

function Profile({ p }: { p: SupplementProfile }) {
  const reviewed = Boolean(p.last_evidence_review) && p.review_status !== "none";
  const cn = new Map(p.citations.map((c, i) => [c.id, i + 1]));
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">{p.name}</h1>
        {p.aliases.length > 0 && <p className="mt-1 text-sm text-navy-700">Also known as: {p.aliases.join(", ")}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {reviewed ? <AiLabel reviewStatus={p.review_status} /> : null}
          <span className="text-xs text-navy-700">{reviewed ? `Last evidence review: ${fmtDate(p.last_evidence_review)}` : "Evidence review not yet run"}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="destructive" size="sm"><Link href={`/community/safety?supplement=${encodeURIComponent(p.slug)}`}><ShieldAlert className="h-4 w-4" aria-hidden />Report a safety concern</Link></Button>
          <FollowButton req={{ target_type: "ingredient", supplement_slug: p.slug }} label={p.name} size="default" next={`/supplements/${p.slug}`} />
          <Button asChild variant="outline" size="sm"><Link href={`/community/share?supplement=${encodeURIComponent(p.name)}`}>Share your experience</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href={`/community?supplement=${encodeURIComponent(p.slug)}`}>Read community experiences</Link></Button>
        </div>
      </header>
      <Notice tone="warn"><strong>Not medical advice.</strong> {p.disclaimer} Talk to a pharmacist or doctor before starting, changing or stopping anything.</Notice>

      <Sec id="ov" title="Overview">
        <dl className="grid gap-4 sm:grid-cols-2 text-sm">
          <div><dt className="font-semibold text-navy-900">Ingredients</dt><dd className="mt-1"><Bullets items={p.ingredients} empty="Not listed." /></dd></div>
          <div><dt className="font-semibold text-navy-900">Typical marketed uses</dt><dd className="mt-1"><Bullets items={p.typical_marketed_uses} empty="Not listed." /></dd></div>
          <div className="sm:col-span-2"><dt className="font-semibold text-navy-900">Common products</dt><dd className="mt-1"><Bullets items={p.common_products} empty="Not listed." /><p className="mt-2 text-xs text-navy-700">Brands, doses and formulations are not interchangeable. Research on one product does not automatically apply to another.</p></dd></div>
        </dl>
        <p className="text-xs text-navy-600">“Marketed uses” describes how products are sold, not what has been proven.</p>
      </Sec>

      <Sec id="ev" title="Evidence by health outcome">
        {!reviewed ? (
          <Notice><strong>Evidence review not yet run.</strong> Truveliq hasn’t retrieved and evaluated research for this supplement yet, so we show nothing here rather than guess.</Notice>
        ) : p.evidence_by_outcome.length === 0 ? <p className="text-sm text-navy-700">The review found no outcome-specific evidence to summarise.</p> : (
          <ul className="space-y-3">{p.evidence_by_outcome.map((o, i) => (
            <li key={i} className="rounded-xl border border-navy-100 p-4">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-navy-900">{o.outcome}</span><StrengthBadge value={o.strength} /><FollowButton req={{ target_type: "benefit_claim", benefit: o.outcome, supplement_slug: p.slug }} label={`${o.outcome} (benefit)`} next={`/supplements/${p.slug}`} /></div>
              <p className="mt-1 text-xs text-navy-600">{STRENGTH_LABEL[o.strength]}: {STRENGTH_DEFINITION[o.strength]} This describes research quality, not whether any person’s experience is true.</p>
              <p className="mt-2 text-sm text-navy-800">{o.summary}</p>
              {o.applicability_note && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950"><span className="font-semibold">Applicability:</span> {o.applicability_note}</p>}
              {o.citation_ids.length > 0 && <p className="mt-2 text-sm">Sources: {o.citation_ids.map((id) => cn.get(id)).filter(Boolean).map((n, k) => <span key={k}>{k > 0 && ", "}<a href={`#cite-${p.citations[(n as number) - 1]?.id}`} className="font-semibold text-teal-800 underline">[{n}]</a></span>)}</p>}
            </li>
          ))}</ul>
        )}
      </Sec>

      <Sec id="safe" title="Safety, interactions and regulatory warnings">
        <div><h3 className="flex items-center gap-1.5 text-sm font-semibold text-navy-900"><AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden />Safety concerns</h3><Bullets items={p.safety_concerns} empty={reviewed ? "None recorded in the evidence review." : "Not reviewed yet."} /></div>
        <div><h3 className="text-sm font-semibold text-navy-900">Possible medication interactions (cautions only)</h3><Bullets items={p.medication_interactions} empty={reviewed ? "None recorded in the evidence review." : "Not reviewed yet."} /><p className="mt-1 text-xs text-navy-700">Absence of a listed interaction doesn’t mean there isn’t one. Ask a pharmacist or doctor; never stop a prescribed medicine on your own.</p></div>
        <div><h3 className="text-sm font-semibold text-navy-900">Regulatory warnings</h3><Bullets items={p.regulatory_warnings} empty={reviewed ? "None recorded in the evidence review." : "Not reviewed yet."} /></div>
      </Sec>

      <Sec id="hist" title="Evidence assessment history"><AssessmentHistory slug={p.slug} /></Sec>

      <Sec id="comm" title="What people report (community)"><CommunitySummaryView c={p.community} /></Sec>

      <Sec id="cites" title={`Citations (${p.citations.length})`}>
        {p.citations.length === 0 ? <p className="text-sm text-navy-700">No citations yet.</p> : <ol className="space-y-3">{p.citations.map((c, i) => <CitationItem key={c.id} c={c} index={i + 1} />)}</ol>}
      </Sec>

      {p.limitations.length > 0 && <Sec id="lim" title="Limitations"><Bullets items={p.limitations} empty="" /></Sec>}
    </div>
  );
}

function AssessmentHistory({ slug }: { slug: string }) {
  const { data, error, loading, reload } = useAsync(() => api.assessmentHistory(slug), [slug]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || data.length === 0) return <p className="text-sm text-navy-700">No published assessment versions yet. When new research leads to a reviewed change, each version will be listed here with its date, trigger and reviewer note.</p>;
  return <ul className="space-y-3">{[...data].sort((a, b) => b.version - a.version).map((v) => <AssessmentRow key={v.id} v={v} />)}</ul>;
}
