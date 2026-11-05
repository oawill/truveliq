"use client";
import type { EvidenceSourceStatus } from "@truvexa/shared";
import { Badge } from "@truvexa/ui";
import { api, useAsync } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import { ErrorBox, Loading } from "./states";

const V = { operational: "success", degraded: "warning", down: "danger", unknown: "neutral" } as const;

export function EvidenceSources() {
  const { data, error, loading, reload } = useAsync<EvidenceSourceStatus[]>(() => api.evidenceSources(), []);
  if (loading) return <Loading label="Checking source health…" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || data.length === 0) return <p className="text-sm text-navy-700">No source status is available right now.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.map((s) => (
        <li key={s.id} className="rounded-xl border border-navy-100 bg-white p-4">
          <div className="flex items-center justify-between gap-2"><span className="font-semibold text-navy-900">{s.name}</span><Badge variant={V[s.status]}>{s.status}</Badge></div>
          <p className="mt-1 text-xs text-navy-600">Last checked {fmtDate(s.last_checked_at, true)}{s.latency_ms != null ? ` · ${s.latency_ms} ms` : ""}</p>
          {s.note && <p className="mt-1 text-xs text-navy-700">{s.note}</p>}
        </li>
      ))}
    </ul>
  );
}
