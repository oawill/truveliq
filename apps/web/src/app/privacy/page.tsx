import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy Policy", description: "How Truveliq collects, uses and protects your information." };

export default function Page() {
  return (
    <LegalPage title="Privacy Policy" updated="November 2026" sections={[
      { title: "Who we are", body: <p>Truveliq™ is operated by Cicerah Technologies Limited (“we”, “us”). This policy explains what personal information we handle when you use the Truveliq website and apps.</p> },
      { title: "Information we collect", body: <ul className="list-disc space-y-1 pl-5"><li><strong>Account data:</strong> email address, optional display name, and authentication details handled by our authentication provider.</li><li><strong>Content you submit:</strong> video links, pasted transcripts or claim text, supplement details, optional label photos, and the optional medication list you enter for interaction cautions.</li><li><strong>Reports and activity:</strong> analyses we generate for you, saved and shared status, corrections you submit.</li><li><strong>Technical data:</strong> basic logs (e.g. IP address, device and browser type, errors) used for security and reliability.</li></ul> },
      { title: "How we use it", body: <p>To run the service (analyze content, retrieve evidence, show your history), keep it secure, prevent abuse, improve quality, respond to corrections and requests, and comply with law. We do not sell your personal information.</p> },
      { title: "Sensitive health information", body: <p>You may enter health-related details such as medications. Please enter only what you are comfortable sharing. This information is used to produce your result and is not used for advertising. Do not submit information about other people unless you have a right to.</p> },
      { title: "AI and third-party processors", body: <p>To generate analysis we send relevant content to AI model providers and retrieve records from public evidence sources and public medical registers. Hosting, authentication and database providers process data on our behalf under contract. Public sources named on Truveliq are referenced only; Truveliq is not affiliated with them.</p> },
      { title: "Sharing", body: <p>Reports are private by default. If you create a share link, anyone with the link can view that report until you stop sharing. We may disclose information if required by law or to protect rights and safety.</p> },
      { title: "Retention", body: <p>We keep account data and reports while your account is active. You can delete your account in Settings, which deletes your account and data, subject to limited backups and legal obligations.</p> },
      { title: "Your rights", body: <p>Depending on where you live, you may have rights to access, export, correct, delete, or object to processing of your data. You can export your data and delete your account in <Link href="/settings" className="underline">Settings</Link>, or contact us using the form below.</p> },
      { id: "disputes", title: "People mentioned in reports: corrections, disputes and removal", body: <p>Truveliq reports may mention public figures, practitioners or products named in third-party videos. If you are named and believe something is inaccurate, unfair, or should be removed, submit a request via our <Link href="/corrections" className="underline">corrections form</Link>. A person will review it. A credential check that finds no record is not a statement that someone is not a qualified professional.</p> },
      { title: "Security", body: <p>We use encryption in transit, access controls and server-side handling of secrets. No system is perfectly secure; please use a strong, unique password.</p> },
      { title: "Children", body: <p>Truveliq is not directed to children under 16 and we do not knowingly collect their data.</p> },
      { title: "Changes and contact", body: <p>We may update this policy and will post the new date here. Questions: use the <Link href="/corrections" className="underline">contact form</Link>.</p> },
    ]} />
  );
}
