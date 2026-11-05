import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SITE_URL } from "@/lib/env";

const TITLE = "Truveliq | AI Health Claim Checker & Evidence Research";
const DESCRIPTION = "Truveliq helps you investigate health claims, evaluate supplements, explore medical research, and make better-informed health decisions.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s | Truveliq" },
  description: DESCRIPTION,
  applicationName: "Truveliq",
  alternates: { canonical: "./" },
  icons: {
    icon: [{ url: "/favicon.ico" }, { url: "/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/favicon-16.png", sizes: "16x16", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon-180.png", sizes: "180x180" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: "Truveliq", type: "website", url: "./", images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Truveliq: Question the Claim. Trust the Evidence." }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og-image.png"] },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: "#0B1F3B", width: "device-width", initialScale: 1 };

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Truveliq", url: SITE_URL, logo: `${SITE_URL}/logo-icon.svg`, parentOrganization: { "@type": "Organization", name: "Cicerah Technologies Limited" } },
    { "@type": "WebSite", name: "Truveliq", url: SITE_URL, potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/search?q={search_term_string}`, "query-input": "required name=search_term_string" } },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
        <a href="#main" className="skip-link">Skip to main content</a>
        <SiteHeader />
        <main id="main" className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
