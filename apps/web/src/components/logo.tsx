import Link from "next/link";
import { cn } from "@truvexa/ui";

export function ShieldPlus({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="tvx-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#14b8a6" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <path d="M16 2.5 5 6.6v8.2c0 6.5 4.4 11.5 11 14.7 6.6-3.2 11-8.2 11-14.7V6.6L16 2.5Z" fill="url(#tvx-g)" />
      <path d="M16 9.5v9M11.5 14h9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-lg", className)} aria-label="TRUVEXA home">
      <ShieldPlus className="h-8 w-8" />
      <span className="text-xl font-bold tracking-tight text-navy-900">
        Truvexa<sup className="ml-0.5 align-super text-[0.55em] font-semibold text-navy-600">™</sup>
      </span>
    </Link>
  );
}
