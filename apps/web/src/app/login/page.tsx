import type { Metadata } from "next";
import { LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Log In", robots: { index: false } };
export default function Page() {
  return <LoginForm />;
}
