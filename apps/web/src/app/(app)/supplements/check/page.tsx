import type { Metadata } from "next";
import { Supplements } from "@/components/supplements";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Supplement & Herbal Checker", description: "Review supplement ingredients, claims and interaction cautions.", robots: { index: false } };
export default function Page() {
  return <PageShell title="Supplement & herbal checker" intro="Review a product’s ingredients and claimed benefits against published evidence, with cautions about regulatory warnings and possible interactions." width="max-w-6xl"><Supplements /></PageShell>;
}
