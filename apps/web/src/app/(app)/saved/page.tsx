import type { Metadata } from "next";
import { PagedJobs } from "@/components/job-list";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Saved reports", robots: { index: false } };
export default function Page() {
  return <PageShell title="Saved reports" intro="Reports you’ve bookmarked." width="max-w-4xl"><PagedJobs kind="saved" /></PageShell>;
}
