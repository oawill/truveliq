import type { Metadata } from "next";
import { WatchDashboard } from "@/components/watch-dashboard";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Evidence Watch", robots: { index: false } };
export default function Page() {
  return <PageShell title="Evidence Watch" width="max-w-5xl" intro="Official safety alerts and relevant new research for the supplements and claims you follow. Educational, not medical advice."><WatchDashboard /></PageShell>;
}
