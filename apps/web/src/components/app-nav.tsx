"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@truvexa/ui";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/check", label: "Check a claim" },
  { href: "/evidence-watch", label: "Evidence Watch" },
  { href: "/notifications", label: "Notifications" },
  { href: "/history", label: "History" },
  { href: "/saved", label: "Saved" },
  { href: "/verify-doctor", label: "Doctor check" },
  { href: "/supplements/check", label: "Supplement checker" },
  { href: "/supplements", label: "Supplements" },
  { href: "/community", label: "Community" },
  { href: "/settings", label: "Settings" },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="no-print border-b border-navy-100 bg-navy-50/50">
      <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
        {LINKS.map((l) => {
          const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn("block whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium", active ? "bg-white text-teal-900 shadow-sm" : "text-navy-700 hover:bg-white/70")}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
