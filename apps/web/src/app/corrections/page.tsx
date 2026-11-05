import type { Metadata } from "next";
import Link from "next/link";
import { CorrectionsForm } from "@/components/corrections-form";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Corrections, Disputes & Removal", description: "Request a correction, dispute a result, or ask for personal information to be removed." };
export default function Page() {
  return (
    <PageShell title="Corrections, disputes & removal" width="max-w-3xl" intro={<>If a Truveliq report or credential check is wrong, unfair, or concerns you personally, tell us. No account is needed. See how we handle <Link href="/terms#disputes" className="underline">disputes</Link> and our <Link href="/privacy" className="underline">Privacy Policy</Link>.</>}>
      <CorrectionsForm />
    </PageShell>
  );
}
