"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import type { SupplementSummary } from "@truvexa/shared";
import { Badge, Button, Input, Label } from "@truvexa/ui";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { ErrorBox, Loading } from "./states";

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const [input, setInput] = useState(q);
  const [results, setResults] = useState<SupplementSummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(Boolean(q));
  const [tries, setTries] = useState(0);

  useEffect(() => {
    setInput(q);
    if (!q) { setResults(null); setLoading(false); return; }
    let live = true;
    setLoading(true); setError(null);
    api.listSupplements(q).then((d) => live && setResults(d.items)).catch((e) => live && setError(e)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [q, tries]);

  return (
    <div>
      <form role="search" onSubmit={(e) => { e.preventDefault(); router.push(`/search?q=${encodeURIComponent(input.trim())}`); }} className="flex max-w-xl gap-2">
        <div className="flex-1"><Label htmlFor="s-q" className="sr-only">Search Truveliq</Label><Input id="s-q" type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search supplements, e.g. magnesium" autoFocus /></div>
        <Button type="submit"><Search className="h-4 w-4" aria-hidden />Search</Button>
      </form>
      <div className="mt-6" aria-live="polite">
        {loading ? <Loading label="Searching…" /> : error ? <ErrorBox error={error} onRetry={() => setTries((t) => t + 1)} /> : q && results ? (
          results.length === 0 ? <p className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/60 p-6 text-sm text-navy-800">No supplements found for “{q}”. Try another spelling or an ingredient name.</p> : (
            <>
              <h2 className="text-lg font-bold text-navy-900">Supplements ({results.length})</h2>
              <ul className="mt-3 space-y-2">{results.map((s) => (
                <li key={s.slug}><Link href={`/supplements/${s.slug}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white p-3 hover:border-teal-600">
                  <span className="font-semibold text-navy-900">{s.name}</span>
                  <Badge variant={s.last_evidence_review ? "default" : "warning"}>{s.last_evidence_review ? `Evidence reviewed ${fmtDate(s.last_evidence_review)}` : "Evidence review not yet run"}</Badge>
                </Link></li>))}</ul>
            </>
          )
        ) : <p className="text-sm text-navy-700">Enter a supplement name, alias or ingredient to search the directory.</p>}
      </div>
      <section aria-labelledby="more-h" className="mt-10">
        <h2 id="more-h" className="text-lg font-bold text-navy-900">Keep exploring</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 text-sm">
          <li><Link href="/supplements" className="font-semibold text-teal-800 underline">Supplement directory</Link></li>
          <li><Link href="/community" className="font-semibold text-teal-800 underline">Community experiences</Link></li>
          <li><Link href="/evidence" className="font-semibold text-teal-800 underline">Evidence &amp; methodology</Link></li>
          <li><Link href="/evidence-watch" className="font-semibold text-teal-800 underline">Evidence Watch (log in)</Link></li>
        </ul>
      </section>
    </div>
  );
}
export function SearchPage() { return <Suspense fallback={null}><Inner /></Suspense>; }
