import type { Metadata } from "next";
import { NotificationsPage } from "@/components/notifications-page";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };
export default function Page() {
  return <PageShell title="Notifications" width="max-w-3xl"><NotificationsPage /></PageShell>;
}
