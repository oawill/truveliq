"use client";
import { useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck } from "lucide-react";
import type { AnalysisJob, Paginated } from "@truvexa/shared";
import { Badge, Button } from "@truvexa/ui";
import { api, errMsg, useAsync } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { PLATFORM_LABEL } from "@/lib/platforms";
import { Empty, ErrorBox, Loading } from "./states";

const STATUS_LABEL: Record<AnalysisJob["status"], string> = {
  queued: "Queued", ingesting: "In progress", needs_transcript: "Needs transcript", extracting: "In progress",
  retrieving: "In progress", evaluating: "In progress", completed: "Completed", failed: "Failed",
};
function statusVariant(s: AnalysisJob["status"]): "success" | "danger" | "warning" | "info" {
  return s === "completed" ? "success" : s === "failed" ? "danger" : s === "needs_transcript" ? "warning" : "info";
}

export function JobRow({ job, onToggleSave }: { job: AnalysisJob; onToggleSave?: (j: AnalysisJob) => void }) {
  const href = job.status === "completed" ? `/report/${job.id}` : `/analyzing/${job.id}`;
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-navy-100 bg-white p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <Link href={href} className="block truncate text-sm font-semibold text-teal-900 hover:underline">{job.url}</Link>
        <p className="mt-1 text-xs text-navy-600">{job.platform ? PLATFORM_LABEL[job.platform] : "Unknown platform"} · {fmtDate(job.created_at, true)}</p>
        {job.status === "failed" && job.error_message && <p className="mt-1 text-xs text-red-800">{job.error_message}</p>}
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={statusVariant(job.status)}>{STATUS_LABEL[job.status]}</Badge>
        {onToggleSave && (
          <Button variant="ghost" size="icon" onClick={() => onToggleSave(job)} aria-label={job.is_saved ? "Remove from saved" : "Save report"} aria-pressed={job.is_saved}>
            {job.is_saved ? <BookmarkCheck className="h-4 w-4 text-teal-800" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
          </Button>
        )}
        <Button asChild size="sm" variant="outline"><Link href={href}>{job.status === "completed" ? "Open" : "View"}</Link></Button>
      </div>
    </li>
  );
}

/** Paginated list of the current user's jobs. */
export function PagedJobs({ kind }: { kind: "history" | "saved" }) {
  const fetcher = (cursor?: string) => (kind === "history" ? api.listAnalyses(cursor) : api.listSaved(cursor));
  const { data, error, loading, reload, setData } = useAsync<Paginated<AnalysisJob>>(() => fetcher(), [kind]);
  const [more, setMore] = useState(false);
  const [moreErr, setMoreErr] = useState<string | null>(null);

  async function loadMore() {
    if (!data?.next_cursor) return;
    setMore(true); setMoreErr(null);
    try {
      const next = await fetcher(data.next_cursor);
      setData({ items: [...data.items, ...next.items], next_cursor: next.next_cursor });
    } catch (e) { setMoreErr(errMsg(e)); } finally { setMore(false); }
  }
  async function toggle(j: AnalysisJob) {
    try {
      if (j.is_saved) await api.unsaveReport(j.id); else await api.saveReport(j.id);
      if (data) {
        const items = kind === "saved" && j.is_saved ? data.items.filter((x) => x.id !== j.id) : data.items.map((x) => (x.id === j.id ? { ...x, is_saved: !x.is_saved } : x));
        setData({ ...data, items });
      }
    } catch (e) { setMoreErr(errMsg(e)); }
  }

  if (loading) return <Loading label="Loading…" />;
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  if (data.items.length === 0) {
    return kind === "saved" ? (
      <Empty title="No saved reports yet" action={<Button asChild><Link href="/history">Browse your history</Link></Button>}>Save a report from its page to find it here later.</Empty>
    ) : (
      <Empty title="No checks yet" action={<Button asChild><Link href="/check">Check a health claim</Link></Button>}>Your analyses will appear here.</Empty>
    );
  }
  return (
    <div>
      <ul className="space-y-3">{data.items.map((j) => <JobRow key={j.id} job={j} onToggleSave={toggle} />)}</ul>
      {moreErr && <p role="alert" className="mt-3 text-sm text-red-700">{moreErr}</p>}
      {data.next_cursor && <div className="mt-4"><Button variant="outline" onClick={loadMore} disabled={more}>{more ? "Loading…" : "Load more"}</Button></div>}
    </div>
  );
}
