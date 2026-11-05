import type { Metadata } from "next";
import { VerifyDoctor } from "@/components/verify-doctor";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Doctor Credential Checker", description: "Look up a practitioner in public medical registers.", robots: { index: false } };
export default function Page() {
  return <PageShell title="Doctor credential checker" intro="Look up a practitioner in public medical registers. Results describe what a register shows, nothing more."><VerifyDoctor /></PageShell>;
}
