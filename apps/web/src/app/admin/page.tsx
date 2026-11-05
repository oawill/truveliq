import type { Metadata } from "next";
import { AdminConsole } from "@/components/admin";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export default function Page() {
  return <PageShell title="Admin console" width="max-w-7xl"><AdminConsole /></PageShell>;
}
