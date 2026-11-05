import type { Metadata } from "next";
import { ExperienceForm } from "@/components/experience-form";
import { PageShell } from "@/components/states";

export const metadata: Metadata = { title: "Share Your Experience", robots: { index: false } };
export default function Page() {
  return <PageShell title="Share your experience" width="max-w-3xl" intro="Tell others what happened when you used a supplement. Your story is a personal testimonial, not evidence."><ExperienceForm /></PageShell>;
}
