import type { Metadata } from "next";
import { AlertsList } from "@/components/watch-lists";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Official Safety Alerts", robots: { index: false } };
export default function Page() {
  return <PageShell title="Official safety alerts" width="max-w-4xl" intro="Notices published by health authorities, matched conservatively to supplements. Always check the official notice and your own product."><AlertsList /></PageShell>;
}
