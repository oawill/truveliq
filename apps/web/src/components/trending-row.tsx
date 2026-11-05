"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, FlaskConical, MessageSquare } from "lucide-react";
import { Button, cn } from "@truvexa/ui";

export type TrendItem = { kind: "supplement" | "experience"; id: string; title: string; href: string; meta: string; badge: string; reviewed: boolean };
type Chip = "all" | "supplement" | "experience";
const CHIPS: { id: Chip; label: string }[] = [{ id: "all", label: "All" }, { id: "supplement", label: "Supplement Reviews" }, { id: "experience", label: "Community Experiences" }];

export function TrendingRow({ items, failed }: { items: TrendItem[]; failed: boolean }) {
  const [chip, setChip] = useState<Chip>("all");
  const shown = items.filter((i) => chip === "all" || i.kind === chip).slice(0, 4);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="trend-h" className="text-2xl font-bold text-navy-900">Latest Health Research</h2>
        <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
          {CHIPS.map((c) => (
            <button key={c.id} type="button" aria-pressed={chip === c.id} onClick={() => setChip(c.id)} className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600", chip === c.id ? "border-teal-700 bg-teal-700 text-white" : "border-navy-200 bg-white text-navy-800 hover:bg-navy-50")}>{c.label}</button>
          ))}
        </div>
        <Link href="/supplements" className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-teal-800 underline-offset-4 hover:underline">View More <ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <div className="mt-4" aria-live="polite">
        {shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/60 p-6 text-center">
            <p className="text-sm text-navy-800">{failed ? "Latest research couldn’t be loaded right now." : "Nothing to show here yet. Checked claims aren’t listed publicly, and the directory and community fill as content is added."}</p>
            <Button asChild className="mt-3"><Link href="/check">Check a health claim</Link></Button>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {shown.map((i) => (
              <li key={`${i.kind}-${i.id}`}>
                <Link href={i.href} className="flex h-full flex-col rounded-2xl border border-navy-100 bg-white p-4 shadow-card hover:border-teal-600">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-800">{i.kind === "supplement" ? <FlaskConical className="h-5 w-5" aria-hidden /> : <MessageSquare className="h-5 w-5" aria-hidden />}</span>
                  <span className="mt-3 text-base font-bold leading-snug text-navy-900">{i.title}</span>
                  <span className="mt-1 text-xs text-navy-600">{i.meta}</span>
                  <span className={cn("mt-3 inline-flex w-fit rounded-full border px-2.5 py-1 text-xs font-semibold", i.reviewed ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-navy-200 bg-navy-50 text-navy-800")}>{i.badge}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
