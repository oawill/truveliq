import type { Metadata } from "next";
import { AlertDetail } from "@/components/watch-lists";

export const metadata: Metadata = { title: "Safety Alert", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6"><AlertDetail id={id} /></div>;
}
