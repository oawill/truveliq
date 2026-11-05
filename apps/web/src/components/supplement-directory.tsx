"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import type { Paginated, SupplementSummary } from "@truvexa/shared";
import { Badge, Button, Input, Label } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { Empty, ErrorBox, Loading } from "./states";

export function SupplementDirectory() {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<Paginated<SupplementSummary> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [moreErr, setMoreErr] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true); setError(null);
    api.listSupplements(q || undefined).then((d) => live && setData(d)).catch((e) => live && setError(e)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [q, tries]);

  async function more() {
    if (!data?.next_cursor) return;
    setMoreErr(null);
    try { const n = await api.listSupplements(q || undefined, data.next_cursor); setData({ items: [...data.items, ...n.items], next_cursor: n.next_cursor }); }
    catch (e) { setMoreErr(errMsg(e)); }
  }

  return (
    <div>
      <form role="search" onSubmit={(e) => { e.preventDefault(); setQ(input.trim()); }} className="flex max-w-xl gap-2">
        <div className="flex-1"><Label htmlFor="sd-q" className="sr-only">Search supplements by name, alias or ingredient</Label>
          <Input id="sd-q" type="search" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search by name, alias or ingredient (e.g. magnesium)" /></div>
        <Button type="submit"><Search className="h-4 w-4" aria-hidden />Search</Button>
      </form>
      <div className="mt-6" aria-live="polite">
        {loading ? <Loading label="Loading supplements…" /> : error || !data ? <ErrorBox error={error} onRetry={() => setTries((n) => n + 1)} /> : data.items.length === 0 ? (
          <Empty title={q ? `No supplements match “${q}”` : "No supplements listed yet"}>{q ? "Try a different spelling or an ingredient name." : "The directory fills as supplements are added."}</Empty>
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((s) => (
                <li key={s.slug}>
                  <Link href={`/supplements/${s.slug}`} className="block h-full rounded-2xl border border-navy-100 bg-white p-4 shadow-card hover:border-teal-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
                    <p className="font-semibold text-navy-900">{s.name}</p>
                    {s.aliases.length > 0 && <p className="text-xs text-navy-600">Also: {s.aliases.slice(0, 3).join(", ")}</p>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.category && <Badge variant="neutral">{s.category}</Badge>}
                      <Badge variant={s.last_evidence_review ? "default" : "warning"}>{s.last_evidence_review ? `Evidence reviewed ${fmtDate(s.last_evidence_review)}` : "Evidence review not yet run"}</Badge>
                    </div>
                    <p className="mt-2 text-xs text-navy-700">{s.experience_count} published {s.experience_count === 1 ? "experience" : "experiences"}</p>
                  </Link>
                </li>
              ))}
            </ul>
            {moreErr && <p role="alert" className="mt-3 text-sm text-red-700">{moreErr}</p>}
            {data.next_cursor && <Button className="mt-4" variant="outline" onClick={more}>Load more</Button>}
          </>
        )}
      </div>
    </div>
  );
}
