import type { Metadata } from "next";
import { NotificationSettings } from "@/components/notification-settings";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Notification Settings", robots: { index: false } };
export default function Page() {
  return <PageShell title="Notification settings" width="max-w-3xl"><NotificationSettings /></PageShell>;
}
