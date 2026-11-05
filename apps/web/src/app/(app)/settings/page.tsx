import type { Metadata } from "next";
import { Settings } from "@/components/settings";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };
export default function Page() {
  return <PageShell title="Settings" width="max-w-3xl"><Settings /></PageShell>;
}
