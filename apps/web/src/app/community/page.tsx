import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@truvexa/ui";
import { CommunityFeed } from "@/components/community-feed";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Community Experiences", description: "Personal experiences with supplements, shown separately from scientific evidence." };

export default function Page() {
  return (
    <PageShell title="Community experiences" width="max-w-4xl" intro="What people report about supplements, in their own words. Read alongside, never instead of, the research.">
      <div className="mb-6 flex flex-wrap gap-2">
        <Button asChild><Link href="/community/share">Share your experience</Link></Button>
        <Button asChild variant="outline"><Link href="/community/my-stories">My stories</Link></Button>
        <Button asChild variant="outline"><Link href="/community/guidelines">Community guidelines</Link></Button>
        <Button asChild variant="outline"><Link href="/community/safety">Report a safety concern</Link></Button>
      </div>
      <CommunityFeed />
    </PageShell>
  );
}
