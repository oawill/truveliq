import type { Metadata } from "next";
import { AdminCommunity } from "@/components/admin-community";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Community Moderation", robots: { index: false, follow: false } };
export default function Page() {
  return <PageShell title="Community moderation" width="max-w-7xl"><AdminCommunity /></PageShell>;
}
