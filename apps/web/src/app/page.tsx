import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@truvexa/ui";
import { CommunityExperiences, SupplementResearch, WatchAlerts } from "@/components/home-sections";
import { HeroUrlForm } from "@/components/url-form";
import { SampleReport } from "@/components/sample-report";
import { ClassificationLegend, EvidenceStrip, Features, FinalCta, HowItWorks, PlatformsStrip } from "@/components/landing";

export const metadata: Metadata = {
  title: { absolute: "Truveliq | AI Health Claim Checker & Evidence Research" },
  alternates: { canonical: "/" },
};

// Sections fetch public API data on the server; refresh at most once a minute.
export const revalidate = 60;

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-teal-200/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-24 top-20 h-96 w-96 rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-900">
              <Sparkles className="h-4 w-4" aria-hidden />AI-Powered Health Claim Verification
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-navy-900 sm:text-5xl lg:text-6xl">
              Question the Claim.<br />Trust the <span className="text-emerald-600">Evidence.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-navy-700">
              Analyze health claims from YouTube, TikTok, Instagram, and beyond. Explore scientific research, investigate supplement claims, check medical credentials, and learn from real community experiences.
            </p>
            <HeroUrlForm />
            <div className="mt-4">
              <Button asChild variant="outline" size="lg"><Link href="/#how-it-works">See How It Works</Link></Button>
            </div>
            <PlatformsStrip />
          </div>
          <SampleReport />
        </div>
      </section>
      <EvidenceStrip />
      <SupplementResearch />
      <CommunityExperiences />
      <WatchAlerts />
      <HowItWorks />
      <Features />
      <ClassificationLegend />
      <FinalCta />
    </>
  );
}
