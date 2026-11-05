import { Award, BookOpenCheck, CircleHelp, CircleSlash, Scale, TriangleAlert } from "lucide-react";
import type { CommunitySummary, EvidenceStrength } from "@truvexa/shared";
import { cn } from "@truvexa/ui";
import { DURATION_LABEL, DURATION_ORDER, STRENGTH_LABEL } from "@/lib/community";

const STRENGTH_STYLE: Record<EvidenceStrength, { icon: typeof Award; cls: string }> = {
  strong: { icon: Award, cls: "border-emerald-500 bg-emerald-50 text-emerald-950" },
  moderate: { icon: Scale, cls: "border-lime-500 bg-lime-50 text-lime-950 border-dashed" },
  limited: { icon: BookOpenCheck, cls: "border-amber-400 bg-amber-50 text-amber-950" },
  insufficient: { icon: CircleHelp, cls: "border-slate-400 bg-slate-100 text-slate-900 border-dashed" },
  evidence_against: { icon: TriangleAlert, cls: "border-red-500 bg-red-50 text-red-950" },
};

export function StrengthBadge({ value, className }: { value: EvidenceStrength; className?: string }) {
  const s = STRENGTH_STYLE[value];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-semibold", s.cls, className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="sr-only">Research evidence strength: </span>{STRENGTH_LABEL[value]}
    </span>
  );
}

export function AiLabel({ reviewStatus }: { reviewStatus: "none" | "ai_generated_unreviewed" | "human_reviewed" }) {
  if (reviewStatus === "human_reviewed") {
    return <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900">Human-reviewed evidence summary</span>;
  }
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900"><CircleSlash className="h-3.5 w-3.5" aria-hidden />AI-generated, not independently clinically verified</span>;
}

const pct = (n: number, t: number) => `${Math.round((n / t) * 100)}%`;

export function CommunitySummaryView({ c }: { c: CommunitySummary }) {
  if (c.total === 0) {
    return <p className="text-sm text-navy-700">No experiences yet. Published community experiences will be summarised here.</p>;
  }
  const showPct = !c.small_sample;
  const rows: [string, number][] = [["Reported improvement", c.improved], ["Reported no change", c.no_change], ["Reported worsening", c.worsened], ["Unsure", c.unsure], ["Mentioned side effects", c.with_side_effects]];
  const max = Math.max(1, ...DURATION_ORDER.map((d) => c.by_duration[d] ?? 0));
  return (
    <div className="space-y-5">
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950">{c.caveat} These are self-selected personal reports, not clinical success rates, and are not evidence that a supplement works or is safe.</p>
      <p className="text-sm text-navy-800"><span className="font-semibold">{c.total}</span> published {c.total === 1 ? "experience" : "experiences"}.{c.small_sample && " This is a small sample, so percentages are not shown."}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        {rows.map(([l, n]) => (
          <div key={l} className="flex items-baseline justify-between rounded-lg bg-navy-50 px-3 py-2 text-sm">
            <dt className="text-navy-800">{l}</dt><dd className="font-semibold text-navy-900">{n}{showPct ? ` (${pct(n, c.total)})` : ""}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h4 className="text-sm font-semibold text-navy-900">How long people reported taking it</h4>
        <ul className="mt-2 space-y-2">
          {DURATION_ORDER.map((d) => {
            const n = c.by_duration[d] ?? 0;
            return (
              <li key={d} className="grid grid-cols-[8rem_1fr_auto] items-center gap-2 text-sm">
                <span className="text-navy-800">{DURATION_LABEL[d]}</span>
                <span className="h-3 overflow-hidden rounded-full bg-navy-100" aria-hidden><span className="block h-full rounded-full bg-teal-600" style={{ width: `${(n / max) * 100}%` }} /></span>
                <span className="font-semibold text-navy-900">{n} {n === 1 ? "story" : "stories"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
