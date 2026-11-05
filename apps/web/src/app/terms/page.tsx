import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using Truveliq." };

export default function Page() {
  return (
    <LegalPage title="Terms of Service" updated="November 2026" sections={[
      { title: "Agreement", body: <p>By creating an account or using Truveliq™ (operated by Cicerah Technologies Limited) you agree to these terms and to our <Link href="/privacy" className="underline">Privacy Policy</Link> and <Link href="/medical-disclaimer" className="underline">Medical Disclaimer</Link>.</p> },
      { title: "What Truveliq is — and is not", body: <p>Truveliq is an educational fact-checking tool that uses AI and public sources to assess health claims. It is not a medical service, does not provide medical advice, diagnosis or treatment, and does not create a clinician–patient relationship. AI output can be wrong or incomplete.</p> },
      { title: "Your account", body: <p>You must provide accurate information, keep your credentials secure, and be responsible for activity under your account. You must be at least 16 years old.</p> },
      { title: "Acceptable use", body: <ul className="list-disc space-y-1 pl-5"><li>Don’t use Truveliq to harass, defame, or target individuals, or to misrepresent a report’s findings.</li><li>Don’t attempt to disrupt, scrape at scale, or reverse engineer the service.</li><li>Don’t submit unlawful content or others’ private data without a right to.</li><li>Respect the terms of the platforms whose links you submit.</li></ul> },
      { title: "Your content and reports", body: <p>You keep rights to what you submit. You grant us a limited licence to process it to provide the service. Reports are generated for you; if you share one, you are responsible for sharing it accurately and in full, including its limitations and disclaimer.</p> },
      { title: "Third-party content and sources", body: <p>Videos and posts belong to their creators and platforms. Evidence sources are referenced as public sources; Truveliq is not affiliated with, endorsed by, or partnered with them.</p> },
      { title: "Plans and billing", body: <p>Paid plans are not yet available. Billing coming soon; we will describe prices and terms before any charge is made.</p> },
      { id: "disputes", title: "Corrections, disputes and removal", body: <p>If a report or credential check about you or your product is inaccurate or unfair, submit a request via the <Link href="/corrections" className="underline">corrections form</Link>. We review requests through a human-led process and may correct, annotate, retract, or remove content. Reviewer decisions are recorded in an audit trail. We aim to respond within a reasonable time but cannot promise a specific outcome or timeline.</p> },
      { title: "Disclaimer of warranties", body: <p>The service is provided “as is” and “as available”, without warranties of accuracy, completeness, or fitness for a particular purpose, to the extent permitted by law.</p> },
      { title: "Limitation of liability", body: <p>To the extent permitted by law, Cicerah Technologies Limited is not liable for indirect or consequential losses, or for decisions you make relying on Truveliq output. Nothing limits liability that cannot be limited by law.</p> },
      { title: "Suspension and changes", body: <p>We may suspend accounts that breach these terms and may update the terms; continued use means acceptance of the updated terms. You may delete your account at any time in Settings.</p> },
    ]} />
  );
}
