import type { Metadata } from "next";
import { UpdatesList } from "@/components/watch-lists";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Research Updates", robots: { index: false } };
export default function Page() {
  return <PageShell title="Research updates" width="max-w-4xl" intro="Newly published research matched to supplements. Showing a study here is not a verdict on any supplement."><UpdatesList /></PageShell>;
}
