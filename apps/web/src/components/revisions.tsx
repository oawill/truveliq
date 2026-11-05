"use client";
import type { ExperienceRevision } from "@truvexa/shared";
import { DURATION_LABEL } from "@/lib/community";
import { fmtDate } from "@/lib/format";

export function RevisionTimeline({ revisions }: { revisions: ExperienceRevision[] }) {
  const list = [...revisions].sort((a, b) => a.revision_no - b.revision_no);
  if (list.length === 0) return <p className="text-sm text-navy-700">No history to show.</p>;
  return (
    <ol className="space-y-3 border-l-2 border-teal-200 pl-4" aria-label="Edit and follow-up history">
      {list.map((r) => (
        <li key={r.id} className="relative">
          <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-teal-600" aria-hidden />
          <p className="text-xs font-semibold text-navy-700">{r.revision_no === 0 ? "Original submission (preserved)" : `Follow-up ${r.revision_no}`} · {fmtDate(r.created_at, true)}</p>
          <dl className="mt-1 space-y-0.5 text-sm text-navy-800">
            {r.duration && <div><dt className="inline font-semibold">Duration: </dt><dd className="inline">{DURATION_LABEL[r.duration]}</dd></div>}
            {r.reported_changes && <div><dt className="inline font-semibold">Reported changes: </dt><dd className="inline">{r.reported_changes}</dd></div>}
            {r.new_side_effects && <div><dt className="inline font-semibold">Newly noticed side effects: </dt><dd className="inline">{r.new_side_effects}</dd></div>}
            {r.stopped_using != null && <div><dt className="inline font-semibold">Stopped using: </dt><dd className="inline">{r.stopped_using ? "Yes" : "No"}</dd></div>}
            {r.comments && <div><dt className="inline font-semibold">Comments: </dt><dd className="inline">{r.comments}</dd></div>}
          </dl>
          <p className="mt-1 text-xs text-navy-600">{r.notice}</p>
        </li>
      ))}
    </ol>
  );
}
