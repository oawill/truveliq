import type { Metadata } from "next";
import { CommunityExperiences, SupplementResearch, WatchAlerts } from "@/components/home-sections";
import { HomeHero } from "@/components/home-hero";
import { FeatureStrip, PopularTopics } from "@/components/home-strip";
import { RecentResearch } from "@/components/home-trending";
import { SampleReport } from "@/components/sample-report";
import { ClassificationLegend, EvidenceStrip, Features, FinalCta, HowItWorks } from "@/components/landing";

export const metadata: Metadata = {
  title: { absolute: "Truveliq | AI Health Claim Checker & Evidence Research" },
  alternates: { canonical: "/" },
};

// Sections fetch public API data on the server; refresh at most once a minute.
export const revalidate = 60;

export default function HomePage() {
  return (
    <>
      <HomeHero />
      <FeatureStrip />
      <PopularTopics />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><RecentResearch /></div>
      <EvidenceStrip />
      <SupplementResearch />
      <CommunityExperiences />
      <WatchAlerts />
      <HowItWorks />
      <section aria-labelledby="demo-h" className="mx-auto max-w-2xl px-4 pb-16 sm:px-6">
        <h2 id="demo-h" className="mb-4 text-center text-2xl font-bold text-navy-900">What a report looks like</h2>
        <SampleReport />
      </section>
      <Features />
      <ClassificationLegend />
      <FinalCta />
    </>
  );
}
