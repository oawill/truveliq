import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Community Guidelines", description: "The rules for sharing experiences on Truveliq." };

export default function Page() {
  return (
    <LegalPage title="Community guidelines" updated="November 2026" sections={[
      { title: "Stories are not evidence", body: <p>Experiences shared here are personal, self-selected accounts. They can’t show that a supplement works or is safe, because many other things may explain what a person noticed. Truveliq shows them separately from research evidence and never ranks them.</p> },
      { title: "No medical advice", body: <p>Describe what happened to you. Don’t tell others what to take, how much, or what to do about their health.</p> },
      { title: "Never advise abandoning medication", body: <p>Content that tells people to stop, skip, or replace prescribed medication or treatment will be rejected. If you changed treatment, talk about it with your clinician, not as advice to others.</p> },
      { title: "Disclose any relationship", body: <p>If you were paid, sponsored, given free product, use an affiliate link or promo code, or have any financial interest, say so in the disclosure section. Undisclosed promotion is removed.</p> },
      { title: "No personal attacks", body: <p>Criticise products or claims, not people. Harassment, hate, and threats are removed.</p> },
      { title: "No identifying or private information", body: <p>Don’t include names, contact details, diagnoses, or medication lists, yours or anyone else’s. You never need to. We may remove or ask you to edit stories containing them.</p> },
      { title: "No cure claims", body: <p>Claims that a supplement cures, reverses, or prevents a disease are held for review and usually not published.</p> },
      { title: "How moderation works", body: <p>Stories are screened automatically for risky content (dangerous advice, cure claims, undisclosed promotion, personal attacks, private information, duplicates, and spam). Flagged stories are held for review by a person, who can approve, reject, remove, or restore them with a recorded note. Anyone can report a story from its card.</p> },
      { title: "Safety concerns", body: <p>If something harmful happened, use <Link href="/community/safety" className="underline">Report a safety concern</Link>, and seek medical help first if needed.</p> },
      { title: "Appeals", body: <p>If your story was rejected or removed and you think that was wrong, see the moderator note on <Link href="/community/my-stories" className="underline">My stories</Link>, edit it, or send us an appeal through the <Link href="/corrections" className="underline">corrections form</Link> (choose “dispute”).</p> },
    ]} />
  );
}
