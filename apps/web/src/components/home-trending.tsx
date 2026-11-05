import Link from "next/link";
import { ArrowRight, Info, Leaf, MessageSquare, Users } from "lucide-react";
import { Button } from "@truvexa/ui";
import { fetchSafe, serverApi } from "@/lib/server-api";
import { TrendingRow, type TrendItem } from "./trending-row";

/** Real data only: latest directory entries and latest published community experiences. No views, no verdicts. */
export async function RecentResearch() {
  const [s, c] = await Promise.all([fetchSafe(serverApi.listSupplements()), fetchSafe(serverApi.listCommunityFeed())]);
  const items: TrendItem[] = [
    ...(s.data?.items.slice(0, 4) ?? []).map((x): TrendItem => ({ kind: "supplement", id: x.slug, title: x.name, href: `/supplements/${x.slug}`, meta: x.category ?? "Supplement", badge: x.last_evidence_review ? "Evidence review available" : "Evidence review not yet run", reviewed: Boolean(x.last_evidence_review) })),
    ...(c.data?.items.slice(0, 4) ?? []).map((x): TrendItem => ({ kind: "experience", id: x.id, title: `${x.supplement_name}: personal experience`, href: `/community`, meta: `${x.author_display}`, badge: "Personal testimonial", reviewed: false })),
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section aria-labelledby="trend-h">
        <TrendingRow items={items} failed={s.failed && c.failed} />
      </section>
      <aside aria-labelledby="rp-h" className="self-start rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 to-white p-6">
        <h2 id="rp-h" className="text-xl font-bold leading-snug text-navy-900">Real People. Real Experiences. Real Research.</h2>
        <div className="mt-4 flex items-center gap-4">
          <div className="flex -space-x-2" aria-hidden>
            {[Users, MessageSquare, Leaf].map((I, i) => <span key={i} className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-teal-100 text-teal-800"><I className="h-5 w-5" /></span>)}
          </div>
          <p className="text-sm text-navy-800">Read what people report, see what the research says, and make informed choices.</p>
        </div>
        <Button asChild className="mt-5 w-full"><Link href="/community">Explore the Community <ArrowRight className="h-4 w-4" aria-hidden /></Link></Button>
        <p className="mt-3 flex items-start gap-1.5 text-xs text-navy-700"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Stories are personal and self-selected, not evidence or medical advice.</p>
      </aside>
    </div>
  );
}
