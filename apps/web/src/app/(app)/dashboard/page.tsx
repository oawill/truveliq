import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };
export default function Page() {
  return <PageShell title="Dashboard"><Dashboard /></PageShell>;
}
