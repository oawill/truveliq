import type { Metadata } from "next";
import { SafetyReport } from "@/components/safety-report";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Report a Safety Concern", description: "Report an adverse event and find official reporting links." };
export default function Page() {
  return <PageShell title="Report a safety concern" width="max-w-6xl" intro="If a supplement may have harmed you or someone you know, get medical help first, then tell us and report officially."><SafetyReport /></PageShell>;
}
