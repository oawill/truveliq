import type { Metadata } from "next";
import { CLASSIFICATION_LABEL, HARM_LABEL, type Classification, type HarmLevel } from "@truvexa/shared";
import { ClassificationBadge, CLASS_DEFINITION } from "@/components/claim-badges";
import { EvidenceSources } from "@/components/evidence-sources";
import { Notice, PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Evidence & Methodology", description: "How Truveliq analyzes health claims, and the public sources it references." };

const STAGES = [
  ["Ingesting", "We fetch the video’s details and, where the platform allows, its transcript. If we can’t, we ask you to paste one rather than guess."],
  ["Extracting claims", "AI identifies specific, checkable health claims and keeps their original wording and timestamps."],
  ["Retrieving evidence", "We search public sources for relevant studies and records. A citation is marked “retrieved” only if we actually fetched it from the source."],
  ["Evaluating", "AI weighs the retrieved evidence, states its uncertainty, separates verified facts from assumptions, and rates potential harm."],
  ["Human review", "High-risk claims can be reviewed by people. Reviewer corrections and retractions are shown on the report and recorded in an audit trail."],
];

export default function Page() {
  const classes = Object.keys(CLASSIFICATION_LABEL) as Classification[];
  const harms = Object.keys(HARM_LABEL) as HarmLevel[];
  return (
    <PageShell title="Evidence & methodology" width="max-w-4xl" intro="How Truveliq turns a video claim into a report, and where its limits are.">
      <div className="space-y-12">
        <section aria-labelledby="pipe"><h2 id="pipe" className="text-2xl font-bold text-navy-900">The pipeline</h2>
          <ol className="mt-4 space-y-3">{STAGES.map(([t, d], i) => <li key={t} className="rounded-xl border border-navy-100 bg-white p-4"><p className="font-semibold text-navy-900">{i + 1}. {t}</p><p className="mt-1 text-sm text-navy-800">{d}</p></li>)}</ol></section>

        <section aria-labelledby="cls"><h2 id="cls" className="text-2xl font-bold text-navy-900">Classification definitions</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">{classes.map((k) => <div key={k} className="rounded-xl border border-navy-100 bg-white p-4"><dt><ClassificationBadge value={k} /></dt><dd className="mt-2 text-sm text-navy-800">{CLASS_DEFINITION[k]}</dd></div>)}</dl>
          <p className="mt-3 text-sm text-navy-700">Without retrieved evidence, a claim can only be “unsupported / insufficient evidence” or “unable to assess”, never “contradicted”.</p></section>

        <section aria-labelledby="harm"><h2 id="harm" className="text-2xl font-bold text-navy-900">Harm is separate from accuracy</h2>
          <p className="mt-2 text-sm text-navy-800">A claim’s evidence classification answers “is it supported?”. Its harm level answers “what could go wrong if someone acted on it?”. A harmless claim can be unsupported; a partly accurate claim can still be risky. Levels: {harms.map((h) => HARM_LABEL[h]).join(", ")}.</p>
          <p className="mt-2 text-sm text-navy-800">We deliberately do not give a single “truth percentage”.</p></section>

        <section aria-labelledby="lim"><h2 id="lim" className="text-2xl font-bold text-navy-900">Limits</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy-800">
            <li>AI can misunderstand speech, sarcasm, or context, and can miss relevant studies.</li>
            <li>We only see sources we can reach; absence of evidence here is not proof of absence.</li>
            <li>Animal and lab studies are labelled as such and do not establish effects in people.</li>
            <li>Credential results reflect public registers, which may be incomplete. No record is not proof that someone is not a doctor.</li>
            <li>Analyses are not independently clinically verified and are not medical advice.</li>
          </ul></section>

        <section aria-labelledby="src"><h2 id="src" className="text-2xl font-bold text-navy-900">Sources and live status</h2>
          <p className="mt-2 text-sm text-navy-800">Truveliq references publications and records from public sources such as NIH, PubMed, WHO, FDA, Cochrane, and ClinicalTrials.gov. Live health of the connections Truveliq uses:</p>
          <div className="mt-4"><EvidenceSources /></div>
          <Notice className="mt-4">Referenced as public sources. Truveliq is not affiliated with, endorsed by, or partnered with these organizations.</Notice></section>
      </div>
    </PageShell>
  );
}
