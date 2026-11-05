import Link from "next/link";
import { ArrowRight, ExternalLink, Info, Users } from "lucide-react";
import { Badge, Button } from "@truvexa/ui";
import { fetchSafe, serverApi } from "@/lib/server-api";
import { DURATION_LABEL, OUTCOME_LABEL } from "@/lib/community";
import { fmtDate, safeHref } from "@/lib/format";
import { REASON_LABEL } from "@/lib/watch";
import { AlertStatusBadge, MatchBadge } from "./watch-bits";

function Placeholder({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/60 p-6 text-center text-sm text-navy-700">{children}</p>;
}

export async function SupplementResearch() {
  const { data, failed } = await fetchSafe(serverApi.listSupplements());
  const items = data?.items.slice(0, 6) ?? [];
  return (
    <section aria-labelledby="supp-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="supp-title" className="text-3xl font-bold tracking-tight text-navy-900">Supplement research</h2>
          <p className="mt-2 max-w-2xl text-navy-700">Explore what independent scientific research shows about supplements, alongside safety cautions.</p></div>
        <Button asChild variant="outline"><Link href="/supplements">Browse the directory <ArrowRight className="h-4 w-4" aria-hidden /></Link></Button>
      </div>
      <div className="mt-6">
        {failed ? <Placeholder>The supplement directory couldn’t be loaded right now. You can still <Link href="/supplements" className="font-semibold underline">open the directory</Link> and try again.</Placeholder>
          : items.length === 0 ? <Placeholder>No supplements are listed yet.</Placeholder> : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((s) => (
            <li key={s.slug}><Link href={`/supplements/${s.slug}`} className="block h-full rounded-2xl border border-navy-100 bg-white p-4 shadow-card hover:border-teal-600">
              <p className="font-semibold text-navy-900">{s.name}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{s.category && <Badge variant="neutral">{s.category}</Badge>}<Badge variant={s.last_evidence_review ? "default" : "warning"}>{s.last_evidence_review ? `Evidence reviewed ${fmtDate(s.last_evidence_review)}` : "Evidence review not yet run"}</Badge></div>
            </Link></li>))}</ul>
        )}
      </div>
    </section>
  );
}

export async function CommunityExperiences() {
  const { data, failed } = await fetchSafe(serverApi.listCommunityFeed());
  const items = data?.items.slice(0, 3) ?? [];
  return (
    <section aria-labelledby="community-title" className="bg-gradient-to-b from-white to-teal-50/50">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <Users className="mx-auto h-8 w-8 text-teal-800" aria-hidden />
          <h2 id="community-title" className="mt-3 text-3xl font-bold tracking-tight text-navy-900">Real People. Real Experiences. Real Research.</h2>
          <p className="mx-auto mt-2 max-w-2xl text-lg text-navy-700">Discover what people report about supplements and explore what independent scientific research actually shows.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg"><Link href="/supplements">Explore Supplements</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/community/share">Share Your Experience</Link></Button>
          </div>
        </div>
        <div className="mt-8">
          {failed ? <Placeholder>Community experiences couldn’t be loaded right now.</Placeholder> : items.length === 0 ? <Placeholder>No experiences yet. Published community experiences will appear here.</Placeholder> : (
            <ul className="grid gap-4 md:grid-cols-3">{items.map((e) => (
              <li key={e.id} className="rounded-2xl border border-navy-100 bg-white p-4 shadow-card">
                <p className="flex items-start gap-1.5 rounded-lg bg-navy-50 p-2 text-xs text-navy-800"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /><span><strong>Personal testimonial.</strong> {e.testimonial_notice}</span></p>
                <p className="mt-3 font-semibold text-navy-900">{e.supplement_name}</p>
                <div className="mt-1 flex flex-wrap gap-1.5"><Badge variant="neutral">{OUTCOME_LABEL[e.outcome]}</Badge>{e.disclosure.type !== "none" && <Badge variant="warning">Disclosure: {e.disclosure.type.replace("_", " ")}</Badge>}</div>
                <p className="mt-2 line-clamp-4 text-sm text-navy-800">{e.description}</p>
                <p className="mt-2 text-xs text-navy-600">{e.author_display} · took it for {DURATION_LABEL[e.duration].toLowerCase()}</p>
              </li>))}</ul>
          )}
          <p className="mt-4 text-center text-xs text-navy-600">Stories are self-selected personal accounts. They are not evidence or medical advice. <Link href="/community" className="font-semibold underline">Read more experiences</Link></p>
        </div>
      </div>
    </section>
  );
}

export async function WatchAlerts() {
  const { data, failed } = await fetchSafe(serverApi.listSafetyAlerts({ status: "active", sort: "newest" }));
  const items = data?.items.slice(0, 3) ?? [];
  return (
    <section aria-labelledby="alerts-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="alerts-title" className="text-3xl font-bold tracking-tight text-navy-900">Evidence Watch: official safety alerts</h2>
          <p className="mt-2 max-w-2xl text-navy-700">Notices published by health authorities. Always check the official notice and your own product.</p></div>
        <Button asChild variant="outline"><Link href="/evidence-watch">Open Evidence Watch <ArrowRight className="h-4 w-4" aria-hidden /></Link></Button>
      </div>
      <div className="mt-6">
        {failed ? <Placeholder>Official safety alerts couldn’t be loaded right now.</Placeholder> : items.length === 0 ? <Placeholder>No active official safety alerts to show. This is not a guarantee that none exist; alerts appear only after a source has been checked.</Placeholder> : (
          <ul className="space-y-3">{items.map((a) => { const href = safeHref(a.notice_url); return (
            <li key={a.id} className="rounded-xl border-2 border-red-300 bg-red-50/60 p-4">
              <div className="flex flex-wrap items-center gap-2"><AlertStatusBadge status={a.status} /><Badge variant="warning">{REASON_LABEL[a.reason]}</Badge><MatchBadge value={a.match_confidence} /></div>
              <p className="mt-2 font-semibold text-navy-900">{a.title}</p>
              <p className="text-xs text-navy-700">{a.authority} · {a.jurisdiction} · {a.published_date ? fmtDate(a.published_date) : "date not given"}</p>
              {a.match_confidence === "possible_name_match" && <p className="mt-1 text-sm font-semibold text-amber-950">Unverified possible match — verify the product details yourself.</p>}
              {href && <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-800 underline">Official notice <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">(opens in a new tab)</span></a>}
            </li>); })}</ul>
        )}
      </div>
    </section>
  );
}
