import type { Metadata } from "next";
import { ReportPage } from "@/components/report-page";

export const metadata: Metadata = { title: "Health Claim Report", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className="print-area mx-auto max-w-4xl px-4 py-8 sm:px-6"><ReportPage id={id} /></div>;
}
