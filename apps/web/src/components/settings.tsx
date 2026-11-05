"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import type { NotificationPreferences, UserProfile } from "@truvexa/shared";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@truvexa/ui";
import { api, errMsg, useAsync } from "@/lib/api";
import { signOut, updatePassword } from "@/lib/auth";
import { HAS_SUPABASE } from "@/lib/env";
import { fmtDate } from "@/lib/format";
import { ErrorBox, Loading, Notice } from "./states";

export function Settings() {
  const { data, error, loading, reload, setData } = useAsync(() => api.me(), []);
  if (loading) return <Loading label="Loading settings…" />;
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <div className="space-y-6">
      <Profile me={data} />
      <Prefs me={data} onChange={setData} />
      <Card><CardHeader><CardTitle>Evidence Watch notifications</CardTitle><CardDescription>Choose which alerts and research updates you get, and how often.</CardDescription></CardHeader><CardContent><Button asChild variant="outline"><Link href="/settings/notifications">Manage notification settings</Link></Button></CardContent></Card>
      <Password />
      <ExportData />
      <DeleteAccount />
    </div>
  );
}

function Profile({ me }: { me: UserProfile }) {
  return (
    <Card><CardHeader><CardTitle>Profile</CardTitle><CardDescription>Your account details.</CardDescription></CardHeader>
      <CardContent>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="font-medium text-navy-600">Email</dt><dd className="text-navy-900">{me.email}</dd></div>
          <div><dt className="font-medium text-navy-600">Display name</dt><dd className="text-navy-900">{me.display_name || "Not set"}</dd></div>
          <div><dt className="font-medium text-navy-600">Plan</dt><dd><Badge variant="neutral">{me.plan}</Badge> <span className="text-xs text-navy-600">Billing coming soon</span></dd></div>
          <div><dt className="font-medium text-navy-600">Role</dt><dd className="text-navy-900">{me.role}</dd></div>
          <div><dt className="font-medium text-navy-600">Member since</dt><dd className="text-navy-900">{fmtDate(me.created_at)}</dd></div>
        </dl>
      </CardContent>
    </Card>
  );
}

const PREF_LABELS: Record<keyof NotificationPreferences, string> = {
  email_report_ready: "Email me when a report is ready",
  email_product_updates: "Email me about product updates",
  push_report_ready: "Push notification when a report is ready (mobile app)",
};

function Prefs({ me, onChange }: { me: UserProfile; onChange: (u: UserProfile) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function toggle(k: keyof NotificationPreferences, v: boolean) {
    setBusy(k); setErr(null); setMsg(null);
    try { onChange(await api.updatePreferences({ [k]: v })); setMsg("Preferences saved."); } catch (e) { setErr(errMsg(e)); } finally { setBusy(null); }
  }
  return (
    <Card><CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
      <CardContent>
        <fieldset className="space-y-3"><legend className="sr-only">Notification preferences</legend>
          {(Object.keys(PREF_LABELS) as (keyof NotificationPreferences)[]).map((k) => (
            <label key={k} className="flex items-center gap-3 text-sm text-navy-900">
              <input type="checkbox" className="h-4 w-4 rounded accent-teal-700" checked={me.preferences[k]} disabled={busy === k} onChange={(e) => toggle(k, e.target.checked)} />
              {PREF_LABELS[k]}
            </label>
          ))}
        </fieldset>
        <div role="status" aria-live="polite" className="mt-3 text-sm">{msg && <span className="text-emerald-800">{msg}</span>}{err && <span className="text-red-700">{err}</span>}</div>
      </CardContent>
    </Card>
  );
}

function Password() {
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (pw.length < 8) return setErr("Use at least 8 characters.");
    if (pw !== pw2) return setErr("Passwords don’t match.");
    setBusy(true); setErr(null);
    try { await updatePassword(pw); setMsg("Password updated."); setPw(""); setPw2(""); } catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card><CardHeader><CardTitle>Change password</CardTitle></CardHeader>
      <CardContent>
        {!HAS_SUPABASE ? <Notice>Password changes are handled by Supabase authentication, which isn’t active in this environment (e.g. local dev sessions).</Notice> : (
          <form onSubmit={submit} className="max-w-sm space-y-3">
            <div><Label htmlFor="np1">New password</Label><Input id="np1" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <div><Label htmlFor="np2">Confirm new password</Label><Input id="np2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
            <div role="status" aria-live="polite" className="text-sm">{msg && <span className="text-emerald-800">{msg}</span>}{err && <span className="text-red-700">{err}</span>}</div>
            <Button type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function ExportData() {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    try {
      const data = await api.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `truveliq-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <Card><CardHeader><CardTitle>Export your data</CardTitle><CardDescription>Download everything Truveliq holds about you as a JSON file.</CardDescription></CardHeader>
      <CardContent>
        <Button variant="outline" onClick={go} disabled={busy}><Download className="h-4 w-4" aria-hidden />{busy ? "Preparing…" : "Download JSON"}</Button>
        {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
      </CardContent>
    </Card>
  );
}

function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false); const [text, setText] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    try { await api.deleteMe(); await signOut(); router.push("/"); router.refresh(); } catch (e) { setErr(errMsg(e)); setBusy(false); }
  }
  return (
    <Card className="border-red-200"><CardHeader><CardTitle className="text-red-900">Delete account</CardTitle><CardDescription>Permanently deletes your account and all your data. This cannot be undone. Consider exporting your data first.</CardDescription></CardHeader>
      <CardContent>
        {!open ? <Button variant="destructive" onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" aria-hidden />Delete my account</Button> : (
          <div className="max-w-sm space-y-3">
            <Label htmlFor="del">Type DELETE to confirm</Label>
            <Input id="del" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
            {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
            <div className="flex gap-2">
              <Button variant="destructive" disabled={text !== "DELETE" || busy} onClick={go}>{busy ? "Deleting…" : "Permanently delete"}</Button>
              <Button variant="ghost" onClick={() => { setOpen(false); setText(""); }}>Cancel</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
