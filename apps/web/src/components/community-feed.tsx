"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Experience, ExperienceOutcome, Paginated, SupplementSummary } from "@truvexa/shared";
import { Button, Label, Select } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { OUTCOME_LABEL } from "@/lib/community";
import { ExperienceCard } from "./experience-card";
import { Empty, ErrorBox, Loading, Notice } from "./states";

function Inner() {
  const params = useSearchParams();
  const [slug, setSlug] = useState(params.get("supplement") ?? "");
  const [outcome, setOutcome] = useState<ExperienceOutcome | "">("");
  const [supps, setSupps] = useState<SupplementSummary[]>([]);
  const [data, setData] = useState<Paginated<Experience> | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [moreErr, setMoreErr] = useState<string | null>(null);

  useEffect(() => { api.listSupplements().then((d) => setSupps(d.items)).catch(() => setSupps([])); }, []);

  const fetchPage = useCallback((cursor?: string) =>
    slug ? api.listSupplementExperiences(slug, outcome || undefined, cursor) : api.listCommunityFeed(cursor), [slug, outcome]);

  const load = useCallback(() => {
    let live = true;
    setLoading(true); setError(null);
    fetchPage().then((d) => live && setData(d)).catch((e) => live && setError(e)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [fetchPage]);
  useEffect(() => load(), [load]);

  async function more() {
    if (!data?.next_cursor) return;
    setMoreErr(null);
    try { const n = await fetchPage(data.next_cursor); setData({ items: [...data.items, ...n.items], next_cursor: n.next_cursor }); } catch (e) { setMoreErr(errMsg(e)); }
  }
  // Outcome filter is applied client-side on the general feed (the feed endpoint has no outcome parameter).
  const items = (data?.items ?? []).filter((e) => slug || !outcome || e.outcome === outcome);

  return (
    <div>
      <Notice className="mb-6"><strong>Stories are not evidence.</strong> These are personal, self-selected accounts, not medical advice or proof that a supplement works or is safe. Stories are shown in date order, never ranked.</Notice>
      <div className="flex flex-wrap gap-4">
        <div><Label htmlFor="cf-s">Supplement</Label>
          <Select id="cf-s" value={slug} onChange={(e) => setSlug(e.target.value)} className="min-w-[14rem]">
            <option value="">All supplements</option>
            {slug && !supps.some((s) => s.slug === slug) && <option value={slug}>{slug}</option>}
            {supps.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </Select></div>
        <div><Label htmlFor="cf-o">Reported outcome</Label>
          <Select id="cf-o" value={outcome} onChange={(e) => setOutcome(e.target.value as ExperienceOutcome | "")} className="min-w-[14rem]">
            <option value="">Any</option>
            {(Object.keys(OUTCOME_LABEL) as ExperienceOutcome[]).map((k) => <option key={k} value={k}>{OUTCOME_LABEL[k]}</option>)}
          </Select></div>
      </div>
      <div className="mt-6" aria-live="polite">
        {loading ? <Loading label="Loading experiences…" /> : error || !data ? <ErrorBox error={error} onRetry={load} /> : items.length === 0 ? (
          <Empty title="No experiences yet">{slug || outcome ? "Nothing matches these filters." : "Nobody has shared a published experience yet."}</Empty>
        ) : (
          <>
            <ul className="space-y-4">{items.map((e) => <li key={e.id}><ExperienceCard e={e} /></li>)}</ul>
            {moreErr && <p role="alert" className="mt-3 text-sm text-red-700">{moreErr}</p>}
            {data.next_cursor && <Button className="mt-4" variant="outline" onClick={more}>Load more</Button>}
          </>
        )}
      </div>
    </div>
  );
}
export function CommunityFeed() { return <Suspense fallback={null}><Inner /></Suspense>; }
