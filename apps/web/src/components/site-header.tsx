"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, BookOpen, Home, Leaf, Menu, PlayCircle, Search, Users, X, type LucideIcon } from "lucide-react";
import { Button } from "@truvexa/ui";
import { Logo } from "./logo";
import { NotificationBell } from "./notification-bell";
import { signOut, useSessionEmail } from "@/lib/auth";

type NavItem = { href: string; label: string; icon: LucideIcon; soon?: boolean };
// Videos and Courses have no real content yet: shown as visible, non-interactive "Soon" entries (not links).
const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/videos", label: "Videos", icon: PlayCircle, soon: true },
  { href: "/courses", label: "Courses", icon: BookOpen, soon: true },
  { href: "/supplements", label: "Supplements", icon: Leaf },
  { href: "/community", label: "Community", icon: Users },
  { href: "/evidence-watch", label: "Evidence Watch", icon: Bell },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function Soon() {
  return <span className="ml-1 rounded-full bg-navy-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-navy-700">Soon</span>;
}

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
          {NAV.map((n) => {
            const Icon = n.icon;
            if (n.soon) return (
              <span key={n.href} aria-disabled="true" title="Coming soon" className="inline-flex cursor-not-allowed items-center gap-1.5 px-2.5 py-2 text-sm font-medium text-navy-500"><Icon className="h-4 w-4" aria-hidden />{n.label}<Soon /></span>
            );
            const active = isActive(pathname, n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-sm font-medium hover:text-teal-800 ${active ? "border-teal-700 text-navy-900" : "border-transparent text-navy-800"}`}>
                <Icon className="h-4 w-4" aria-hidden />{n.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden items-center gap-2 xl:flex"><Link href="/search" aria-label="Search" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-navy-200 text-navy-900 hover:bg-navy-50"><Search className="h-5 w-5" aria-hidden /></Link><NotificationBell />{authButtons}</div>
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
            {NAV.map((n) => {
              const Icon = n.icon;
              if (n.soon) return <span key={n.href} aria-disabled="true" className="flex cursor-not-allowed items-center gap-2 rounded-lg px-3 py-3 text-base font-medium text-navy-500"><Icon className="h-5 w-5" aria-hidden />{n.label}<Soon /></span>;
              return <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={isActive(pathname, n.href) ? "page" : undefined} className="flex items-center gap-2 rounded-lg px-3 py-3 text-base font-medium text-navy-800 hover:bg-navy-50 aria-[current=page]:text-teal-800"><Icon className="h-5 w-5" aria-hidden />{n.label}</Link>;
            })}
            <Link href="/search" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-3 text-base font-medium text-navy-800 hover:bg-navy-50"><Search className="h-5 w-5" aria-hidden />Search</Link>
          </nav>
          <div className="flex flex-col gap-2">{authButtons}</div>
        </div>
      )}
    </header>
  );
}
