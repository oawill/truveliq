import type { Metadata } from "next";
import { SearchPage } from "@/components/search-page";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Search", description: "Search the Truveliq supplement directory.", alternates: { canonical: "/search" } };
export default function Page() {
  return <PageShell title="Search" width="max-w-4xl" intro="Search supplements by name, alias or ingredient, then explore research, community experiences and safety alerts."><SearchPage /></PageShell>;
}
