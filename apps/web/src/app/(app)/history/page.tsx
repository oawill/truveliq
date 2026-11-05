import type { Metadata } from "next";
import { PagedJobs } from "@/components/job-list";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "History", robots: { index: false } };
export default function Page() {
  return <PageShell title="Your history" intro="Every analysis you’ve run, newest first." width="max-w-4xl"><PagedJobs kind="history" /></PageShell>;
}
