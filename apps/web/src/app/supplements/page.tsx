import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Button } from "@truvexa/ui";
import { SupplementDirectory } from "@/components/supplement-directory";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Supplement Directory", description: "Search supplements: what research shows, safety cautions, and what people report.", alternates: { canonical: "/supplements" } };

export default function Page() {
  return (
    <PageShell title="Supplement directory" width="max-w-6xl" intro="Search supplements to see what independent research shows, safety cautions, and what people report. Community stories are shown separately from evidence.">
      <div className="mb-8 flex flex-col gap-3 rounded-2xl border border-teal-200 bg-teal-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-6 w-6 text-teal-800" aria-hidden /><div><p className="font-semibold text-navy-900">Looking at a specific product?</p><p className="text-sm text-navy-800">Use the Supplement &amp; Herbal Checker to review a product’s ingredients and marketing claims.</p></div></div>
        <Button asChild><Link href="/supplements/check">Open the supplement checker</Link></Button>
      </div>
      <SupplementDirectory />
    </PageShell>
  );
}
