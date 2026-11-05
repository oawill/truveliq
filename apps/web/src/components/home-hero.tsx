import Link from "next/link";
import { CheckCircle2, Sparkles } from "lucide-react";
import { CLASSIFICATION_LABEL, type Classification } from "@truvexa/shared";
import { HeroUrlForm } from "./url-form";
import { HeroImage } from "./hero-image";
import { CLASS_STYLE } from "./claim-badges";

const LEGEND_ORDER: Classification[] = ["supported", "partially_supported", "unsupported_insufficient", "contradicted", "misleading", "unable_to_assess"];
const ICON_COLOR: Record<Classification, string> = {
  supported: "text-emerald-600", partially_supported: "text-lime-600", unsupported_insufficient: "text-amber-600",
  contradicted: "text-red-600", misleading: "text-orange-600", unable_to_assess: "text-slate-600",
};

function Leaves() {
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1440 640" preserveAspectRatio="xMidYMid slice" fill="none">
      <path d="M-40 520C160 380 300 560 520 430S900 250 1100 330s280 170 420 60V700H-40Z" fill="#00A88E" fillOpacity=".16" />
      <path d="M-60 300C100 180 260 260 380 120S560-40 700 20" stroke="#4ADE80" strokeOpacity=".22" strokeWidth="2" />
      <path d="M980 700C1040 520 1180 470 1300 360s160-210 200-300" stroke="#fff" strokeOpacity=".12" strokeWidth="2" />
      <path d="M1120 120c80-60 170-70 250-30-60 80-160 110-250 30Z" fill="#16A34A" fillOpacity=".22" />
      <path d="M60 80c70-50 150-50 215-10-50 70-140 90-215 10Z" fill="#00A88E" fillOpacity=".25" />
      <path d="M880 560c60-70 150-90 230-60-40 80-140 120-230 60Z" fill="#4ADE80" fillOpacity=".12" />
    </svg>
  );
}

export function HomeHero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-gradient-to-br from-[#0B1F3B] via-[#0A4A5C] to-[#007A68] text-white">
      <Leaves />
      <HeroImage />
      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:px-8 lg:pb-16 lg:pt-14">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4" aria-hidden />AI-Powered Health Truth Checker
          </span>
          <h1 id="hero-title" className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Question the Claim.<br />Trust the <span className="text-emerald-400">Evidence.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/90">
            Analyze health claims from YouTube, TikTok, Instagram, and beyond. Get unbiased, research-backed answers, verify medical credentials, explore supplements, and learn from real experiences.
          </p>
          <HeroUrlForm onDark />
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
            {["Analyze Claims", "Check Evidence", "Verify Doctors", "Review Supplements"].map((t) => (
              <li key={t} className="inline-flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden />{t}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm"><Link href="/#how-it-works" className="font-semibold text-white underline underline-offset-4">See how it works</Link></p>
        </div>

        <aside aria-labelledby="legend-h" className="mx-auto w-full max-w-sm lg:mx-0 lg:justify-self-end">
          <div className="rounded-3xl border border-white/30 bg-[#0B1F3B]/70 p-4 shadow-2xl backdrop-blur-md lg:[transform:perspective(900px)_rotateY(-6deg)_rotateZ(1.5deg)]">
            <h2 id="legend-h" className="text-sm font-bold uppercase tracking-wide text-white">Claim classification legend</h2>
            <p className="mt-1 text-xs text-white">How Truveliq labels each claim. This is a legend, not a result.</p>
            <ul className="mt-3 space-y-2">
              {LEGEND_ORDER.map((c) => { const Icon = CLASS_STYLE[c].icon; return (
                <li key={c} className="flex items-center gap-2.5 rounded-xl bg-white/95 px-3 py-2.5 text-sm font-semibold text-navy-900 shadow-sm"><Icon className={`h-5 w-5 shrink-0 ${ICON_COLOR[c]}`} aria-hidden />{CLASSIFICATION_LABEL[c]}</li>
              ); })}
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
}
