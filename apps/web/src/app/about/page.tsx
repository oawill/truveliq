import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@truvexa/ui";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "About TRUVEXA", description: "Why TRUVEXA exists and how we think about health claims." };

export default function Page() {
  return (
    <PageShell title="About TRUVEXA" width="max-w-3xl" intro="Question the Claim. Trust the Evidence.">
      <div className="space-y-5 text-base leading-relaxed text-navy-800">
        <p>Health videos spread faster than the evidence behind them. TRUVEXA helps people slow down: paste a link, and we extract the specific claims, retrieve published evidence, and explain what is supported, what is misleading, and what could cause harm.</p>
        <h2 className="pt-2 text-xl font-bold text-navy-900">What we believe</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Evidence over verdicts.</strong> We show our sources, their study type, and when we retrieved them. We never reduce a claim to a single “truth percentage”.</li>
          <li><strong>Harm is separate from accuracy.</strong> A claim can be unproven and low-risk, or partly true and dangerous. We show both.</li>
          <li><strong>Honest about uncertainty.</strong> If we couldn’t find evidence, we say so, and that is not the same as “false”.</li>
          <li><strong>Fair to people.</strong> A credential check that finds no record is not an accusation. Anyone can <Link href="/corrections" className="underline">request a correction or removal</Link>.</li>
          <li><strong>Humans in the loop.</strong> High-risk claims can be reviewed by people, and corrections and retractions are recorded.</li>
        </ul>
        <h2 className="pt-2 text-xl font-bold text-navy-900">Who we are</h2>
        <p>TRUVEXA™ is a product of Cicerah Technologies Limited. We are not a medical provider, and we are not affiliated with the public evidence sources we reference.</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button asChild><Link href="/signup">Get Started Free</Link></Button>
          <Button asChild variant="outline"><Link href="/evidence">Read our methodology</Link></Button>
        </div>
      </div>
    </PageShell>
  );
}
