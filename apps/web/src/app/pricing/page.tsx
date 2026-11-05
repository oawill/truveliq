import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { Badge, Button, Card } from "@truvexa/ui";
import { PageShell, Notice } from "@/components/states";

export const metadata: Metadata = { title: "Pricing", description: "Truveliq plans. Start free; paid plans are coming soon." };

const PLANS = [
  { name: "Free", price: "Free", available: true, cta: "Get Started Free", href: "/signup", features: ["Check video links and pasted claims", "Full evidence-based reports with citations", "Doctor credential and supplement checkers", "Save reports, history, and optional share links", "Corrections and data export"], note: "Fair-use limits may apply." },
  { name: "Plus", price: "Pricing to be announced", available: false, cta: "Start free for now", href: "/signup", features: ["Everything in Free", "Planned: higher usage allowance", "Planned: faster processing priority", "Planned: richer report exports"], note: "Billing coming soon. Not available to purchase yet." },
  { name: "Pro", price: "Pricing to be announced", available: false, cta: "Start free for now", href: "/signup", features: ["Everything in Plus", "Planned: highest usage allowance", "Planned: batch checks and team features", "Planned: priority support"], note: "Billing coming soon. Not available to purchase yet." },
];

export default function Page() {
  return (
    <PageShell title="Pricing" width="max-w-6xl" intro="Start free. Paid plans are planned, and we’ll be clear about what they include before anything is charged.">
      <div className="grid gap-5 md:grid-cols-3">
        {PLANS.map((p) => (
          <Card key={p.name} className={`flex flex-col p-6 ${p.available ? "ring-2 ring-teal-600" : ""}`}>
            <div className="flex items-center justify-between"><h2 className="text-xl font-bold text-navy-900">{p.name}</h2>{p.available ? <Badge variant="success">Available now</Badge> : <Badge variant="neutral">Coming soon</Badge>}</div>
            <p className="mt-2 text-lg font-semibold text-navy-800">{p.price}</p>
            <ul className="mt-4 flex-1 space-y-2">{p.features.map((f) => <li key={f} className="flex gap-2 text-sm text-navy-800"><Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden />{f}</li>)}</ul>
            <p className="mt-4 text-xs text-navy-600">{p.note}</p>
            <Button asChild className="mt-4 w-full" variant={p.available ? "default" : "outline"}><Link href={p.href}>{p.cta}</Link></Button>
          </Card>
        ))}
      </div>
      <Notice className="mt-8">Billing coming soon. Plans and features marked “Planned” are intentions, not commitments. Already have an account? Manage it in <Link href="/settings" className="font-semibold underline">Settings</Link>.</Notice>
    </PageShell>
  );
}
