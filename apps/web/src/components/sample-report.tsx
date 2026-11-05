"use client";
import { useState } from "react";
import { Info, Link2Off } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@truvexa/ui";
import { ClassificationBadge, CredentialBadge, HarmBadge } from "./claim-badges";

const SAMPLE_CLAIMS = [
  {
    id: "c1",
    text: "“This herbal tea cures diabetes in 7 days.”",
    classification: "unsupported_insufficient" as const,
    harm: "high" as const,
    explanation:
      "In this illustration, no reliable human studies were found showing that an herbal tea cures diabetes, let alone within a week. Some herbal ingredients have small studies on blood sugar markers, which is not the same as a cure.",
    missing: ["Which herb and what dose is meant", "Whether any human trials exist, and how large they were", "Whether the person is on diabetes medication"],
    questions: ["Is there good evidence for this for someone with my type of diabetes?", "Could this interact with my current medicines?", "How should I monitor my blood sugar safely?"],
    harmRationale: "Relying on an unproven cure instead of prescribed care can lead to dangerous blood-sugar swings.",
  },
  {
    id: "c2",
    text: "“Regular walking can help manage blood sugar.”",
    classification: "supported" as const,
    harm: "none" as const,
    explanation:
      "Illustration of a claim class that evidence commonly supports: physical activity is widely studied for blood-sugar management alongside medical care.",
    missing: ["Amount and intensity matter", "Individual medical limits"],
    questions: ["What level of activity is appropriate for me?"],
    harmRationale: "General activity advice carries low risk for most people; individual limits still apply.",
  },
];

export function SampleReport() {
  const [openId, setOpenId] = useState("c1");
  const claim = SAMPLE_CLAIMS.find((c) => c.id === openId) ?? SAMPLE_CLAIMS[0]!;

  return (
    <section aria-labelledby="sample-title" className="rounded-3xl border border-navy-100 bg-white p-4 shadow-glow sm:p-5">
      <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>Demonstration data — not a real analysis</span>
      </div>
      <h2 id="sample-title" className="mt-4 text-sm font-semibold uppercase tracking-wide text-navy-600">Sample report</h2>
      <p className="mt-1 text-base font-semibold text-navy-900">Illustrative video: “Natural diabetes reset” (fictional)</p>

      <div role="group" aria-label="Choose a sample claim" className="mt-3 flex flex-col gap-2">
        {SAMPLE_CLAIMS.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={openId === c.id}
            onClick={() => setOpenId(c.id)}
            className={`rounded-xl border p-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${openId === c.id ? "border-teal-600 bg-teal-50/60" : "border-navy-100 hover:bg-navy-50"}`}
          >
            <span className="block font-medium text-navy-900">{c.text}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2" aria-live="polite">
        <ClassificationBadge value={claim.classification} />
        <HarmBadge value={claim.harm} />
      </div>
      {claim.id === "c1" && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-navy-700">
          <CredentialBadge value="not_verified" />
          <span className="flex items-center gap-1"><Link2Off className="h-3.5 w-3.5" aria-hidden />Presenter’s credential: not verified (a missing record is not proof of anything).</span>
        </p>
      )}

      <Tabs defaultValue="why" key={claim.id}>
        <TabsList aria-label="Claim details">
          <TabsTrigger value="why">Why</TabsTrigger>
          <TabsTrigger value="missing">Missing context</TabsTrigger>
          <TabsTrigger value="ask">Ask your clinician</TabsTrigger>
        </TabsList>
        <TabsContent value="why" className="text-sm leading-relaxed text-navy-800">
          <p>{claim.explanation}</p>
          <p className="mt-2"><span className="font-semibold">Harm rationale:</span> {claim.harmRationale}</p>
        </TabsContent>
        <TabsContent value="missing">
          <ul className="list-disc space-y-1 pl-5 text-sm text-navy-800">{claim.missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </TabsContent>
        <TabsContent value="ask">
          <ul className="list-disc space-y-1 pl-5 text-sm text-navy-800">{claim.questions.map((m) => <li key={m}>{m}</li>)}</ul>
        </TabsContent>
      </Tabs>
      <p className="mt-4 border-t border-navy-100 pt-3 text-xs text-navy-600">
        Real reports list citations with study type, population and retrieval date. This sample contains none and is not attributed to any real person or video.
      </p>
    </section>
  );
}
