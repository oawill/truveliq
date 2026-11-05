import type { Metadata } from "next";
import { CheckTabs } from "@/components/check-tabs";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Check a Health Claim", robots: { index: false } };

export default function CheckPage() {
  return (
    <PageShell title="Check a health claim" intro="Paste a video link or the text of a claim. Truveliq extracts the health claims, retrieves published evidence, and explains what holds up." width="max-w-3xl">
      <CheckTabs />
    </PageShell>
  );
}
