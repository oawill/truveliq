"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@truvexa/ui";
import { Logo } from "./logo";
import { NotificationBell } from "./notification-bell";
import { signOut, useSessionEmail } from "@/lib/auth";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/supplements", label: "Supplements" },
  { href: "/community", label: "Community" },
  { href: "/evidence-watch", label: "Evidence Watch" },
  { href: "/evidence", label: "Evidence Sources" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/search", label: "Search" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { email, ready } = useSessionEmail();

  async function logout() {
    await signOut();
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  const authButtons = !ready ? null : email ? (
    <>
      <Button asChild variant="outline" size="sm"><Link href="/dashboard" onClick={() => setOpen(false)}>Dashboard</Link></Button>
      <Button variant="ghost" size="sm" onClick={logout}>Log out</Button>
    </>
  ) : (
    <>
      <Button asChild variant="outline" size="sm"><Link href="/login" onClick={() => setOpen(false)}>Log In</Link></Button>
      <Button asChild size="sm"><Link href="/signup" onClick={() => setOpen(false)}>Get Started Free</Link></Button>
    </>
  );

  return (
    <header className="no-print sticky top-0 z-40 border-b border-navy-100 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav aria-label="Primary" className="hidden items-center gap-1 xl:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={pathname === n.href ? "page" : undefined}
              className="rounded-lg px-2.5 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50 hover:text-teal-800 aria-[current=page]:text-teal-800"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 xl:flex"><NotificationBell />{authButtons}</div>
        <span className="ml-auto xl:hidden"><NotificationBell /></span>
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-navy-900 hover:bg-navy-50 xl:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-6 w-6" aria-hidden /> : <Menu className="h-6 w-6" aria-hidden />}
        </button>
      </div>
      {open && (
        <div id="mobile-nav" className="border-t border-navy-100 bg-white px-4 pb-4 xl:hidden">
          <nav aria-label="Mobile primary" className="flex flex-col py-2">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-base font-medium text-navy-800 hover:bg-navy-50">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-2">{authButtons}</div>
        </div>
      )}
    </header>
  );
}
