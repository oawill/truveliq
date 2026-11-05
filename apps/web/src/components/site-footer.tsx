import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="no-print border-t border-navy-100 bg-navy-50/60">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-sm text-navy-700">Question the Claim. Trust the Evidence.</p>
          </div>
          <FooterCol title="Product" links={[["/check", "Check a claim"], ["/verify-doctor", "Doctor credential checker"], ["/supplements/check", "Supplement checker"], ["/supplements", "Supplement directory"], ["/community", "Community experiences"], ["/evidence-watch", "Evidence Watch"], ["/pricing", "Pricing"]]} />
          <FooterCol title="Learn" links={[["/evidence", "Evidence & methodology"], ["/community/guidelines", "Community guidelines"], ["/community/safety", "Report a safety concern"], ["/#how-it-works", "How it works"], ["/about", "About"], ["/corrections", "Corrections & removal"]]} />
          <FooterCol title="Legal" links={[["/privacy", "Privacy"], ["/terms", "Terms"], ["/medical-disclaimer", "Medical Disclaimer"]]} />
        </div>
        <p className="mt-8 rounded-xl border border-navy-100 bg-white p-4 text-xs leading-relaxed text-navy-700">
          Truveliq is an educational fact-checking tool, not medical advice. AI-generated analysis has not been independently clinically verified. Talk to a qualified healthcare professional before changing any treatment or medication.
        </p>
        <p className="mt-6 text-xs text-navy-600">
          © {new Date().getFullYear()} Truveliq™ is a product of Cicerah Technologies Limited. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-navy-900">{title}</h2>
      <ul className="mt-3 space-y-2">
        {links.map(([href, label]) => (
          <li key={href}><Link href={href} className="text-sm text-navy-700 hover:text-teal-800 hover:underline">{label}</Link></li>
        ))}
      </ul>
    </div>
  );
}
