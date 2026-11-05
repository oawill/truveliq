"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import { useSessionEmail } from "@/lib/auth";

/** Bell with unread count (real value from the API; hidden if it can't be loaded). */
export function NotificationBell({ onNavigate }: { onNavigate?: () => void }) {
  const { email } = useSessionEmail();
  const pathname = usePathname();
  const [count, setCount] = useState<{ n: number; more: boolean } | null>(null);
  useEffect(() => {
    if (!email) { setCount(null); return; }
    let live = true;
    api.listNotifications(true).then((p) => live && setCount({ n: p.items.length, more: Boolean(p.next_cursor) })).catch(() => live && setCount(null));
    return () => { live = false; };
  }, [email, pathname]);
  if (!email) return null;
  const label = count ? `${count.n}${count.more ? "+" : ""}` : null;
  return (
    <Link href="/notifications" onClick={onNavigate} className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-navy-900 hover:bg-navy-50" aria-label={count ? `Notifications, ${count.n}${count.more ? " or more" : ""} unread` : "Notifications"}>
      <Bell className="h-5 w-5" aria-hidden />
      {count && count.n > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-700 px-1 text-[10px] font-bold text-white" aria-hidden>{label}</span>}
    </Link>
  );
}
