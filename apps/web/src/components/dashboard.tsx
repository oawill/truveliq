"use client";
import Link from "next/link";
import { ArrowRight, FileSearch, Pill, Stethoscope } from "lucide-react";
import { Badge, Button, Card } from "@truvexa/ui";
import { api, useAsync } from "@/lib/api";
import { ErrorBox, Loading, Empty } from "./states";
import { JobRow } from "./job-list";

export function Dashboard() {
  const me = useAsync(() => api.me(), []);
  const recent = useAsync(() => api.listAnalyses(), []);
  const saved = useAsync(() => api.listSaved(), []);

  return (
    <div className="space-y-8">
      {me.loading ? <Loading label="Loading your profile…" /> : me.error ? <ErrorBox error={me.error} onRetry={me.reload} /> : me.data && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-lg text-navy-800">Welcome back, <span className="font-semibold">{me.data.display_name || me.data.email}</span></p>
          <Badge variant="neutral">Plan: {me.data.plan}</Badge>
          {me.data.role !== "user" && <Button asChild size="sm" variant="secondary"><Link href="/admin">Open admin</Link></Button>}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Tool href="/check" icon={FileSearch} title="Check a video claim" body="Paste a link and get an evidence-based report." />
        <Tool href="/verify-doctor" icon={Stethoscope} title="Verify a doctor" body="Look up a practitioner in public registers." />
        <Tool href="/supplements/check" icon={Pill} title="Check a supplement" body="Ingredients, claims, and interaction cautions." />
      </div>

      <section aria-labelledby="recent-h">
        <div className="flex items-center justify-between">
          <h2 id="recent-h" className="text-xl font-bold text-navy-900">Recent checks</h2>
          <Link href="/history" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline">All history <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <div className="mt-3">
          {recent.loading ? <Loading /> : recent.error ? <ErrorBox error={recent.error} onRetry={recent.reload} /> : recent.data && recent.data.items.length === 0 ? (
            <Empty title="No checks yet" action={<Button asChild><Link href="/check">Check a health claim</Link></Button>}>Run your first analysis to see it here.</Empty>
          ) : <ul className="space-y-3">{recent.data?.items.slice(0, 5).map((j) => <JobRow key={j.id} job={j} />)}</ul>}
        </div>
      </section>

      <section aria-labelledby="saved-h">
        <div className="flex items-center justify-between">
          <h2 id="saved-h" className="text-xl font-bold text-navy-900">Saved reports</h2>
          <Link href="/saved" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-800 hover:underline">All saved <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <div className="mt-3">
          {saved.loading ? <Loading /> : saved.error ? <ErrorBox error={saved.error} onRetry={saved.reload} /> : saved.data && saved.data.items.length === 0 ? (
            <p className="text-sm text-navy-700">Nothing saved yet.</p>
          ) : <ul className="space-y-3">{saved.data?.items.slice(0, 3).map((j) => <JobRow key={j.id} job={j} />)}</ul>}
        </div>
      </section>
    </div>
  );
}

function Tool({ href, icon: Icon, title, body }: { href: string; icon: typeof FileSearch; title: string; body: string }) {
  return (
    <Link href={href} className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2">
      <Card className="h-full p-5 transition-shadow group-hover:shadow-glow">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Icon className="h-5 w-5" aria-hidden /></span>
        <h3 className="mt-3 font-semibold text-navy-900">{title}</h3>
        <p className="mt-1 text-sm text-navy-700">{body}</p>
      </Card>
    </Link>
  );
}
