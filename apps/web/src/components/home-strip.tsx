import Link from "next/link";
import { Bell, BookOpen, Dumbbell, Droplets, HeartPulse, Leaf, Moon, PlayCircle, Ribbon, Scale, ShieldCheck, Users, type LucideIcon } from "lucide-react";

type Feature = { icon: LucideIcon; title: string; body: string; href?: string };
// Watch & Learn and Take Courses have no real content yet: shown honestly as "Coming soon", not linked.
const FEATURES: Feature[] = [
  { icon: PlayCircle, title: "Watch & Learn", body: "Expert videos that explain the evidence." },
  { icon: BookOpen, title: "Take Courses", body: "Build your health knowledge with short, practical courses." },
  { icon: Users, title: "Share Experiences", body: "Join a trusted community and learn from real people.", href: "/community" },
  { icon: Bell, title: "Stay Informed", body: "Get alerts on new research, recalls, and safety updates.", href: "/evidence-watch" },
];

export function FeatureStrip() {
  return (
    <section aria-label="What you can do" className="border-b border-navy-100 bg-white">
      <ul className="mx-auto grid max-w-7xl gap-y-5 px-4 py-6 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        {FEATURES.map((f, i) => {
          const body = (
            <>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-800 ring-1 ring-teal-100"><f.icon className="h-6 w-6" aria-hidden /></span>
              <span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold text-navy-900">{f.title}{!f.href && <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-navy-700">Coming soon</span>}</span>
                <span className="mt-0.5 block text-sm text-navy-700">{f.body}</span>
              </span>
            </>
          );
          return (
            <li key={f.title} className={`px-2 lg:px-6 ${i > 0 ? "lg:border-l lg:border-navy-100" : ""}`}>
              {f.href ? <Link href={f.href} className="flex items-start gap-3 rounded-xl hover:opacity-90">{body}</Link> : <div aria-disabled="true" className="flex items-start gap-3">{body}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Navigation only: each tile opens a directory search. No claims are made about any topic.
const TOPICS: { label: string; q: string; icon: LucideIcon; tint: string; ink: string }[] = [
  { label: "Supplements & Herbs", q: "herbal", icon: Leaf, tint: "bg-emerald-50 border-emerald-100", ink: "text-emerald-700" },
  { label: "Weight Management", q: "weight", icon: Scale, tint: "bg-amber-50 border-amber-100", ink: "text-amber-700" },
  { label: "Heart Health", q: "heart", icon: HeartPulse, tint: "bg-rose-50 border-rose-100", ink: "text-rose-600" },
  { label: "Diabetes & Blood Sugar", q: "blood sugar", icon: Droplets, tint: "bg-sky-50 border-sky-100", ink: "text-sky-700" },
  { label: "Immunity & Wellness", q: "immune", icon: ShieldCheck, tint: "bg-lime-50 border-lime-100", ink: "text-lime-700" },
  { label: "Energy & Performance", q: "energy", icon: Dumbbell, tint: "bg-slate-100 border-slate-200", ink: "text-slate-700" },
  { label: "Sleep & Stress", q: "sleep", icon: Moon, tint: "bg-indigo-50 border-indigo-100", ink: "text-indigo-700" },
  { label: "Cancer Insights", q: "cancer", icon: Ribbon, tint: "bg-purple-50 border-purple-100", ink: "text-purple-700" },
];

export function PopularTopics() {
  return (
    <section aria-labelledby="topics-h" className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
      <h2 id="topics-h" className="text-2xl font-bold text-navy-900">Explore Popular Topics</h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {TOPICS.map((t) => (
          <li key={t.label}>
            <Link href={`/search?q=${encodeURIComponent(t.q)}`} className={`flex h-full min-h-[7rem] flex-col justify-between rounded-2xl border p-3 transition-shadow hover:shadow-card ${t.tint}`}>
              <span className="text-sm font-bold leading-tight text-navy-900">{t.label}</span>
              <t.icon className={`mt-3 h-9 w-9 ${t.ink}`} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-navy-600">Topic tiles open a search of the supplement directory.</p>
    </section>
  );
}
