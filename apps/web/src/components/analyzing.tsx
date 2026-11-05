"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, Circle, AlertTriangle, FileText } from "lucide-react";
import type { AnalysisJob, JobStatus } from "@truvexa/shared";
import { Button, Label, Textarea, cn } from "@truvexa/ui";
import { api, errMsg } from "@/lib/api";
import { ErrorBox, Loading, Notice } from "./states";

const STEPS: { key: JobStatus; label: string; desc: string }[] = [
  { key: "ingesting", label: "Ingesting", desc: "Fetching the video details and transcript" },
  { key: "extracting", label: "Extracting claims", desc: "Identifying the specific health claims made" },
  { key: "retrieving", label: "Retrieving evidence", desc: "Searching published studies and public records" },
  { key: "evaluating", label: "Evaluating", desc: "Weighing the evidence and assessing potential harm" },
];

function stepIndex(status: JobStatus): number {
  if (status === "queued") return -1;
  if (status === "needs_transcript") return 0;
  if (status === "completed") return STEPS.length;
  const i = STEPS.findIndex((s) => s.key === status);
  return i;
}

export function Analyzing({ id }: { id: string }) {
  const router = useRouter();
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [pollErrors, setPollErrors] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const stopped = useRef(false);

  const poll = useCallback(async () => {
    try {
      const j = await api.getAnalysisStatus(id);
      if (stopped.current) return;
      setJob(j);
      setError(null);
      setPollErrors(0);
      if (j.status === "completed") router.replace(`/report/${id}`);
    } catch (e) {
      if (stopped.current) return;
      setPollErrors((n) => n + 1);
      setError(e);
    }
  }, [id, router]);

  useEffect(() => {
    stopped.current = false;
    void poll();
    const t = setInterval(() => {
      if (!jobIsTerminal(jobRef.current)) void poll();
    }, 2500);
    return () => { stopped.current = true; clearInterval(t); };
  }, [poll]);

  const jobRef = useRef<AnalysisJob | null>(null);
  jobRef.current = job;

  async function sendTranscript(e: React.FormEvent) {
    e.preventDefault();
    if (transcript.trim().length < 20) return setSubmitErr("Please paste a longer transcript (at least a few sentences).");
    setSubmitErr(null);
    setSubmitting(true);
    try {
      setJob(await api.submitTranscript(id, transcript.trim()));
      setTranscript("");
    } catch (e2) {
      setSubmitErr(errMsg(e2));
    } finally {
      setSubmitting(false);
    }
  }

  async function retry() {
    if (!job) return;
    setRetrying(true);
    try {
      const r = await api.createAnalysis({ url: job.url });
      router.push(`/analyzing/${r.id}`);
    } catch (e) {
      setError(e);
      setRetrying(false);
    }
  }

  if (!job && !error) return <Loading label="Loading your analysis…" />;
  if (!job && error) return <ErrorBox error={error} onRetry={poll} />;
  if (!job) return null;

  const current = stepIndex(job.status);
  const needsTranscript = job.status === "needs_transcript";
  const failed = job.status === "failed";

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
        <p className="text-xs font-semibold uppercase tracking-wide text-navy-600">Analyzing</p>
        <p className="mt-1 break-all text-sm text-navy-800">{job.url}</p>

        <ol className="mt-5 space-y-3" aria-label="Analysis progress">
          {STEPS.map((s, i) => {
            const done = i < current;
            const active = i === current && !failed && !needsTranscript;
            const paused = i === current && needsTranscript;
            return (
              <li key={s.key} className="flex items-start gap-3" aria-current={active ? "step" : undefined}>
                <span className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", done ? "border-emerald-600 bg-emerald-600 text-white" : active ? "border-teal-600 text-teal-700" : paused ? "border-amber-500 text-amber-700" : failed && i === Math.max(current, 0) ? "border-red-500 text-red-700" : "border-navy-200 text-navy-300")}>
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : active ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : paused ? <FileText className="h-3.5 w-3.5" aria-hidden /> : <Circle className="h-2.5 w-2.5" aria-hidden />}
                </span>
                <div>
                  <p className={cn("text-sm font-semibold", done || active ? "text-navy-900" : "text-navy-600")}>{s.label}{done && <span className="sr-only"> (done)</span>}{active && <span className="sr-only"> (in progress)</span>}</p>
                  <p className="text-xs text-navy-600">{s.desc}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <div role="status" aria-live="polite" className="mt-5 text-sm text-navy-700">
          {!failed && !needsTranscript && (job.stage_message || "Working on it…")}
          {job.status === "queued" && " Waiting in the queue."}
        </div>
        {!failed && !needsTranscript && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-navy-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.progress)} aria-label="Overall progress (not a truth score)">
            <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${Math.min(100, Math.max(4, job.progress))}%` }} />
          </div>
        )}
      </div>

      {pollErrors >= 2 && !failed && <ErrorBox error={error} onRetry={poll} />}

      {needsTranscript && (
        <form onSubmit={sendTranscript} className="rounded-2xl border border-amber-300 bg-amber-50 p-5" aria-labelledby="need-tr">
          <h2 id="need-tr" className="flex items-center gap-2 text-lg font-semibold text-amber-950"><FileText className="h-5 w-5" aria-hidden />We need the transcript to continue</h2>
          <p className="mt-2 text-sm leading-relaxed text-amber-950">
            {job.error_message || "This platform doesn’t let us read the spoken content automatically."} This isn’t an error. If you can copy the transcript or captions from the video, paste them below and we’ll pick up where we left off.
          </p>
          <Label htmlFor="tr" className="mt-4">Transcript</Label>
          <Textarea id="tr" rows={9} value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="Paste the transcript or captions here…" className="bg-white" />
          {submitErr && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{submitErr}</p>}
          <Button type="submit" className="mt-3" disabled={submitting}>{submitting ? "Submitting…" : "Submit transcript and continue"}</Button>
        </form>
      )}

      {failed && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-950">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><AlertTriangle className="h-5 w-5" aria-hidden />This analysis couldn’t be completed</h2>
          <p className="mt-2 text-sm leading-relaxed">{job.error_message || "The analysis failed for an unknown reason."}</p>
          {job.error_code && <p className="mt-1 text-xs text-red-800">Reference: {job.error_code}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={retry} disabled={retrying}>{retrying ? "Retrying…" : "Retry"}</Button>
            <Button asChild variant="outline"><Link href="/check">Try a different link</Link></Button>
          </div>
        </div>
      )}

      {!failed && !needsTranscript && (
        <Notice>You can leave this page: this analysis is saved in your <Link href="/history" className="font-medium underline">History</Link> and will be ready when it finishes.</Notice>
      )}
    </div>
  );
}

function jobIsTerminal(j: AnalysisJob | null) {
  return !!j && (j.status === "completed" || j.status === "failed" || j.status === "needs_transcript");
}
