import type { Metadata } from "next";
import { Analyzing } from "@/components/analyzing";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Analyzing…", robots: { index: false } };

export default async function AnalyzingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PageShell title="Investigating the claims" width="max-w-3xl">
      <Analyzing id={id} />
    </PageShell>
  );
}
