import Link from "next/link";
import { ArrowRight, BadgeCheck, BookOpenCheck, ClipboardList, FileSearch, FlaskConical, HeartPulse, Link2, Pill, ScanSearch, ShieldCheck, Stethoscope, Users } from "lucide-react";
import { Button, Card } from "@truvexa/ui";
import { CLASSIFICATION_LABEL, type Classification } from "@truvexa/shared";
import { ClassificationBadge, CLASS_DEFINITION } from "./claim-badges";

export function PlatformsStrip() {
  const items = ["YouTube", "TikTok", "Instagram", "Facebook"];
  return (
    <div className="mt-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-navy-600">Works with</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((p) => (
          <li key={p} className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1.5 text-sm font-medium text-navy-800">
            <Link2 className="h-3.5 w-3.5 text-teal-700" aria-hidden />{p}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EvidenceStrip() {
  const names = ["NIH", "PubMed", "WHO", "FDA", "Cochrane", "ClinicalTrials.gov"];
  return (
    <section aria-labelledby="evidence-strip" className="border-y border-navy-100 bg-navy-50/60">
      <div className="mx-auto max-w-7xl px-4 py-10 text-center sm:px-6 lg:px-8">
        <h2 id="evidence-strip" className="text-sm font-semibold uppercase tracking-wide text-navy-600">Evidence sources</h2>
        <p className="mx-auto mt-2 max-w-2xl text-base text-navy-800">TRUVEXA references publications and records from public sources including:</p>
        <ul className="mt-4 flex flex-wrap justify-center gap-x-8 gap-y-2 text-lg font-semibold text-navy-900">
          {names.map((n) => <li key={n}>{n}</li>)}
          <li className="text-navy-600">and others</li>
        </ul>
        <p className="mx-auto mt-5 max-w-2xl text-sm text-navy-700">
          Referenced as public sources. TRUVEXA is not affiliated with, endorsed by, or partnered with these organizations.
        </p>
      </div>
    </section>
  );
}

const STEPS = [
  { icon: Link2, title: "Paste a link", body: "Share a YouTube, TikTok, Instagram, or Facebook link that makes health claims." },
  { icon: ScanSearch, title: "We investigate", body: "TRUVEXA extracts the specific claims, retrieves published evidence, and checks any stated credentials." },
  { icon: FileSearch, title: "Read the report", body: "See each claim classified, with a separate harm indicator, uncertainty, citations, and questions to ask a clinician." },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <h2 id="how-title" className="text-3xl font-bold tracking-tight text-navy-900">How it works</h2>
      <p className="mt-2 max-w-2xl text-navy-700">Three steps from a confusing claim to a clear, evidence-based explanation.</p>
      <ol className="mt-8 grid gap-5 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <Card className="h-full p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><s.icon className="h-5 w-5" aria-hidden /></span>
                <span className="text-sm font-semibold text-teal-800">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-navy-900">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-700">{s.body}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}

const FEATURES = [
  { icon: BookOpenCheck, title: "Video Claim Checker", body: "Extracts individual health claims from a video and evaluates each against retrieved evidence.", href: "/check" },
  { icon: Stethoscope, title: "Doctor Credential Checker", body: "Looks up public medical registers. A missing record is never treated as proof someone isn’t a doctor.", href: "/verify-doctor" },
  { icon: Pill, title: "Supplement & Herbal Checker", body: "Reviews ingredients, claimed benefits, regulatory warnings, and interaction cautions.", href: "/supplements/check" },
  { icon: HeartPulse, title: "Separate Harm Indicator", body: "Potential harm is assessed independently from scientific accuracy, so risky claims stand out.", href: "/evidence" },
  { icon: FlaskConical, title: "Inspectable Citations", body: "Every citation links to its source with study type, human or animal, and when it was retrieved.", href: "/evidence" },
  { icon: Users, title: "Human Review & Corrections", body: "High-risk claims can be reviewed by people, and anyone can request a correction or removal.", href: "/corrections" },
  { icon: ClipboardList, title: "History, Saved & Sharing", body: "Keep past checks, save reports, and share a read-only link only when you choose to.", href: "/dashboard" },
  { icon: ShieldCheck, title: "Honest About Limits", body: "No “truth percentage”. Reports state uncertainty, assumptions and what we couldn’t verify.", href: "/evidence" },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 bg-gradient-to-b from-white to-teal-50/50">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 id="features-title" className="text-3xl font-bold tracking-tight text-navy-900">The Complete Health Truth Checker</h2>
        <p className="mt-2 max-w-2xl text-navy-700">Everything you need to question a health claim before you act on it.</p>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <Link href={f.href} className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2">
                <Card className="h-full p-5 transition-shadow group-hover:shadow-glow">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><f.icon className="h-5 w-5" aria-hidden /></span>
                  <h3 className="mt-3 font-semibold text-navy-900">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-navy-700">{f.body}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function ClassificationLegend() {
  const keys = Object.keys(CLASSIFICATION_LABEL) as Classification[];
  return (
    <section aria-labelledby="legend-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <h2 id="legend-title" className="text-3xl font-bold tracking-tight text-navy-900">How claims are classified</h2>
      <p className="mt-2 max-w-3xl text-navy-700">
        Each claim gets one evidence classification and, separately, a potential-harm level. There is no single “truth score”.
      </p>
      <dl className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {keys.map((k) => (
          <div key={k} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
            <dt><ClassificationBadge value={k} /></dt>
            <dd className="mt-3 text-sm leading-relaxed text-navy-700">{CLASS_DEFINITION[k]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
      <div className="rounded-3xl bg-gradient-to-br from-navy-900 to-navy-800 px-6 py-12 text-center text-white sm:px-12">
        <BadgeCheck className="mx-auto h-8 w-8 text-emerald-300" aria-hidden />
        <h2 className="mt-3 text-3xl font-bold tracking-tight">Question the claim before you act on it.</h2>
        <p className="mx-auto mt-2 max-w-xl text-navy-100">Create a free account and run your first check in a minute.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg"><Link href="/signup">Get Started Free <ArrowRight className="h-4 w-4" aria-hidden /></Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/evidence">Read our methodology</Link></Button>
        </div>
      </div>
    </section>
  );
}

export function CommunityHome() {
  return (
    <section aria-labelledby="community-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-8 text-center sm:p-12">
        <Users className="mx-auto h-8 w-8 text-teal-800" aria-hidden />
        <h2 id="community-title" className="mt-3 text-3xl font-bold tracking-tight text-navy-900">Real People. Real Experiences. Real Research.</h2>
        <p className="mx-auto mt-2 max-w-2xl text-lg text-navy-700">Discover what people report about supplements and explore what independent scientific research actually shows.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg"><Link href="/supplements">Explore Supplements</Link></Button>
          <Button asChild size="lg" variant="outline"><Link href="/community/share">Share Your Experience</Link></Button>
        </div>
        <p className="mx-auto mt-4 max-w-xl text-xs text-navy-600">Personal stories are self-selected and are not evidence or medical advice.</p>
      </div>
    </section>
  );
}
