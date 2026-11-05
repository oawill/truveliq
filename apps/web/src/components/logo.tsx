import Link from "next/link";
import { BRAND } from "@truvexa/shared";
import { cn } from "@truvexa/ui";

/** Truveliq shield-check mark (same geometry as brand/logo-icon*.svg). Decorative; the wordmark carries the name. */
export function ShieldMark({ className, variant = "light" }: { className?: string; variant?: "light" | "dark" }) {
  const id = variant === "dark" ? "tvq-gd" : "tvq-gl";
  const [from, to] = variant === "dark" ? [BRAND.colors.teal, BRAND.colors.emerald] : [BRAND.colors.navy, BRAND.colors.teal];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="10" y1="4" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <path d="M32 3.5 56.5 12v18.2c0 15-10 25.3-24.5 30.3C17.5 55.5 7.5 45.2 7.5 30.2V12Z" fill={`url(#${id})`} />
      <path d="M32 3.5 56.5 12v18.2c0 15-10 25.3-24.5 30.3V3.5Z" fill="#fff" fillOpacity=".07" />
      <path d="M19.5 32.5 28 41l16.5-18.5" fill="none" stroke="#fff" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Icon plus live-text wordmark (uses the site font). `variant="dark"` is for dark backgrounds. */
export function Logo({ className, href = "/", variant = "light" }: { className?: string; href?: string | null; variant?: "light" | "dark" }) {
  const inner = (
    <>
      <ShieldMark className="h-8 w-8" variant={variant} />
      <span className={cn("text-xl font-bold tracking-tight", variant === "dark" ? "text-white" : "text-brand-navy")}>{BRAND.name}</span>
    </>
  );
  const cls = cn("inline-flex items-center gap-2 rounded-lg", className);
  return href === null ? <span className={cls}>{inner}</span> : <Link href={href} className={cls} aria-label={`${BRAND.name} home`}>{inner}</Link>;
}
