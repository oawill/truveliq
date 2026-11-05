import type { Metadata } from "next";
import { AdminWatch } from "@/components/admin-watch";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Evidence Watch Admin", robots: { index: false, follow: false } };
export default function Page() {
  return <PageShell title="Evidence Watch administration" width="max-w-7xl"><AdminWatch /></PageShell>;
}
