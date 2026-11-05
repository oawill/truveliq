import type { Metadata } from "next";
import { Following } from "@/components/following";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Following", robots: { index: false } };
export default function Page() {
  return <PageShell title="Following" width="max-w-4xl" intro="The supplements and claims you’re watching. We don’t ask for any medical history."><Following /></PageShell>;
}
