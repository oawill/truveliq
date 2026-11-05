import type { Metadata } from "next";
import { SupplementProfileView } from "@/components/supplement-profile";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Supplement: ${slug.replace(/-/g, " ")}`, description: "Research evidence, safety cautions and community experiences for this supplement." };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6"><SupplementProfileView slug={slug} /></div>;
}
