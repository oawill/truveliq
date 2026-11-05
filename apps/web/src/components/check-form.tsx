"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Input, Label, Textarea } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { validatePlatformUrl, PLATFORM_LABEL } from "@/lib/platforms";
import { Notice } from "./states";

function Inner() {
  const router = useRouter();
  const params = useSearchParams();
  const [url, setUrl] = useState(params.get("url") ?? "");
  const [transcript, setTranscript] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const detected = (() => { const r = validatePlatformUrl(url); return r.ok ? PLATFORM_LABEL[r.platform] : null; })();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = validatePlatformUrl(url);
    if (!r.ok) return setErr(r.message);
    setErr(null);
    setBusy(true);
    try {
      const res = await api.createAnalysis({ url: r.url, ...(transcript.trim() ? { transcript: transcript.trim() } : {}) });
      router.push(`/analyzing/${res.id}`);
    } catch (e2) {
      setErr(errMsg(e2));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <Label htmlFor="check-url">Link to the video or post</Label>
        <Input
          id="check-url" name="url" type="url" inputMode="url" autoFocus value={url}
          onChange={(e) => { setUrl(e.target.value); setErr(null); }}
          placeholder="Paste a YouTube, TikTok, Instagram, or Facebook link..."
          aria-invalid={err ? true : undefined} aria-describedby="check-url-hint"
          className="h-12 text-base"
        />
        <p id="check-url-hint" className="mt-1.5 text-xs text-navy-600" aria-live="polite">
          {detected ? `Detected platform: ${detected}.` : "Supported: YouTube, TikTok, Instagram and Facebook."}
        </p>
      </div>
      {!showTranscript ? (
        <button type="button" onClick={() => setShowTranscript(true)} className="text-sm font-medium text-teal-800 underline underline-offset-4">
          I already have the transcript (optional)
        </button>
      ) : (
        <div>
          <Label htmlFor="check-transcript">Transcript (optional)</Label>
          <Textarea id="check-transcript" value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={6} placeholder="Paste the spoken words from the video. Used if the platform doesn’t let us read it automatically." />
        </div>
      )}
      {err && <p role="alert" className="text-sm font-medium text-red-700">{err}</p>}
      <Button type="submit" size="lg" disabled={busy}>{busy ? "Starting analysis…" : "Check a Health Claim"}</Button>
      <Notice>
        Analyses can take a minute or two. Results are AI-assisted and educational, not medical advice. Don’t submit private or sensitive personal information.
      </Notice>
    </form>
  );
}

export function CheckForm() {
  return <Suspense fallback={null}><Inner /></Suspense>;
}
