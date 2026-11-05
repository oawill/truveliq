"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Input, Label } from "@truvexa/ui";
import { authConfigured, oauth, sendPasswordReset, signIn, signUp, updatePassword } from "@/lib/auth";
import { DEV_AUTH_ENABLED, SOCIAL_AUTH } from "@/lib/env";
import { Notice } from "./states";
import { Logo } from "./logo";

function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

function Shell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <div className="mb-5 flex justify-center"><Logo /></div>
      <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">{title}</h1>
        {sub && <p className="mt-1 text-sm text-navy-700">{sub}</p>}
        <div className="mt-6 space-y-4">{children}</div>
      </div>
    </div>
  );
}

function Social() {
  const [err, setErr] = useState<string | null>(null);
  if (!SOCIAL_AUTH) return null;
  const go = async (p: "google" | "apple") => { try { await oauth(p); } catch (e) { setErr((e as Error).message); } };
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full" onClick={() => go("google")}>Continue with Google</Button>
      <Button type="button" variant="outline" className="w-full" onClick={() => go("apple")}>Continue with Apple</Button>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <p className="text-center text-xs text-navy-600">or use email</p>
    </div>
  );
}

function ConfigNotice() {
  if (authConfigured) return DEV_AUTH_ENABLED ? <Notice tone="warn">Local development sign-in: any email works; no real password is checked.</Notice> : null;
  return <Notice tone="warn">Sign-in isn’t configured on this deployment yet (Supabase keys missing). Please check back soon.</Notice>;
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(params.get("error") ? "Sign-in link could not be completed. Please try again." : null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await signIn(email, password); router.push(safeNext(params.get("next"))); router.refresh(); }
    catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  }
  const next = params.get("next");
  return (
    <Shell title="Log in" sub="Welcome back to Truveliq.">
      <ConfigNotice />
      <Social />
      <form onSubmit={submit} className="space-y-4">
        <div><Label htmlFor="li-email">Email</Label><Input id="li-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label htmlFor="li-pw">Password</Label><Input id="li-pw" type="password" required={!DEV_AUTH_ENABLED} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
        <Button type="submit" className="w-full" disabled={busy || !authConfigured}>{busy ? "Signing in…" : "Log in"}</Button>
      </form>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-teal-800 underline">Forgot password?</Link>
        <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-teal-800 underline">Create an account</Link>
      </div>
    </Shell>
  );
}
export function LoginForm() { return <Suspense fallback={null}><LoginInner /></Suspense>; }

function SignupInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!DEV_AUTH_ENABLED && password.length < 8) return setErr("Use a password of at least 8 characters.");
    if (!agree) return setErr("Please accept the Terms and Privacy policy to continue.");
    setBusy(true); setErr(null);
    try {
      const immediate = await signUp(email, password);
      if (immediate) { router.push(safeNext(params.get("next"))); router.refresh(); } else { setConfirm(true); setBusy(false); }
    } catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  }
  if (confirm) return <Shell title="Check your email"><Notice tone="ok">We sent a confirmation link to <strong>{email}</strong>. Open it to finish creating your account.</Notice></Shell>;
  return (
    <Shell title="Create your free account" sub="Check health claims against the evidence.">
      <ConfigNotice />
      <Social />
      <form onSubmit={submit} className="space-y-4">
        <div><Label htmlFor="su-email">Email</Label><Input id="su-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label htmlFor="su-pw">Password</Label><Input id="su-pw" type="password" required={!DEV_AUTH_ENABLED} minLength={DEV_AUTH_ENABLED ? undefined : 8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="su-pw-h" /><p id="su-pw-h" className="mt-1 text-xs text-navy-600">At least 8 characters.</p></div>
        <label className="flex items-start gap-2 text-sm text-navy-800">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 rounded border-navy-300 accent-teal-700" />
          <span>I agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>, and understand Truveliq is not medical advice.</span>
        </label>
        {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
        <Button type="submit" className="w-full" disabled={busy || !authConfigured}>{busy ? "Creating account…" : "Get Started Free"}</Button>
      </form>
      <p className="text-sm">Already have an account? <Link href="/login" className="text-teal-800 underline">Log in</Link></p>
    </Shell>
  );
}
export function SignupForm() { return <Suspense fallback={null}><SignupInner /></Suspense>; }

export function ForgotForm() {
  const [email, setEmail] = useState(""); const [done, setDone] = useState(false); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await sendPasswordReset(email); setDone(true); } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <Shell title="Reset your password" sub="Enter your email and we’ll send a reset link.">
      <ConfigNotice />
      {done ? <Notice tone="ok">If an account exists for that email, a reset link is on its way.</Notice> : (
        <form onSubmit={submit} className="space-y-4">
          <div><Label htmlFor="fp-email">Email</Label><Input id="fp-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
          <Button type="submit" className="w-full" disabled={busy || !authConfigured}>{busy ? "Sending…" : "Send reset link"}</Button>
        </form>
      )}
      <p className="text-sm"><Link href="/login" className="text-teal-800 underline">Back to log in</Link></p>
    </Shell>
  );
}

export function ResetForm() {
  const router = useRouter();
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  useEffect(() => { if (done) { const t = setTimeout(() => router.push("/dashboard"), 1500); return () => clearTimeout(t); } }, [done, router]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setErr("Use a password of at least 8 characters.");
    if (pw !== pw2) return setErr("Passwords don’t match.");
    setBusy(true); setErr(null);
    try { await updatePassword(pw); setDone(true); } catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  }
  return (
    <Shell title="Choose a new password" sub="Open this page from the link in your reset email.">
      {done ? <Notice tone="ok">Password updated. Redirecting…</Notice> : (
        <form onSubmit={submit} className="space-y-4">
          <div><Label htmlFor="rp1">New password</Label><Input id="rp1" type="password" required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          <div><Label htmlFor="rp2">Confirm new password</Label><Input id="rp2" type="password" required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Update password"}</Button>
        </form>
      )}
    </Shell>
  );
}
