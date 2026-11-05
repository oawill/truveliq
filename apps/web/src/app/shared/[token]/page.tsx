import type { Metadata } from "next";
import { SharedReportPage } from "@/components/report-page";

export const metadata: Metadata = { title: "Shared Health Claim Report", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <div className="print-area mx-auto max-w-4xl px-4 py-8 sm:px-6"><SharedReportPage token={token} /></div>;
}
