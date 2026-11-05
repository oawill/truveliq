import type { Metadata } from "next";
import { MyStories } from "@/components/my-stories";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "My Stories", robots: { index: false } };
export default function Page() {
  return <PageShell title="My stories" width="max-w-3xl" intro="Everything you’ve shared, with its review status."><MyStories /></PageShell>;
}
