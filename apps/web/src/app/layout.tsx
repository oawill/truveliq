import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SITE_URL } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "TRUVEXA — Question the Claim. Trust the Evidence.", template: "%s | TRUVEXA" },
  description:
    "TRUVEXA is an AI-powered health claim verification platform. Paste a YouTube, TikTok, Instagram, or Facebook link and see which claims are supported, misleading, or potentially harmful.",
  applicationName: "TRUVEXA",
  openGraph: {
    title: "TRUVEXA — Question the Claim. Trust the Evidence.",
    description: "Investigate health claims in online videos against the scientific evidence.",
    siteName: "TRUVEXA",
    type: "website",
  },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { themeColor: "#0b1f3a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#main" className="skip-link">Skip to main content</a>
        <SiteHeader />
        <main id="main" className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
