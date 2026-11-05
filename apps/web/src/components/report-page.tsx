"use client";
import { useAsync, api } from "@/lib/api";
import { TruveliqApiError } from "@truvexa/shared";
import Link from "next/link";
import { ErrorBox, Loading, Notice } from "./states";
import { ReportView } from "./report-view";
import { Button } from "@truvexa/ui";

export function ReportPage({ id }: { id: string }) {
  const { data, error, loading, reload } = useAsync(() => api.getReport(id), [id]);
  if (loading) return <Loading label="Loading report…" />;
  if (error instanceof TruveliqApiError && error.status === 409) {
    return (
      <Notice>
        This report isn’t ready yet. <Link href={`/analyzing/${id}`} className="font-semibold underline">View progress</Link>.
      </Notice>
    );
  }
  if (error instanceof TruveliqApiError && error.status === 404) {
    return <Notice tone="warn">We couldn’t find that report. <Button asChild variant="link" className="h-auto p-0"><Link href="/history">Go to your history</Link></Button></Notice>;
  }
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  return <ReportView report={data} />;
}

export function SharedReportPage({ token }: { token: string }) {
  const { data, error, loading, reload } = useAsync(() => api.getSharedReport(token), [token]);
  if (loading) return <Loading label="Loading shared report…" />;
  if (error instanceof TruveliqApiError && error.status === 404) {
    return <Notice tone="warn">This shared link isn’t available. The owner may have stopped sharing it, or the link is incorrect.</Notice>;
  }
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />;
  return <ReportView report={data} readOnly />;
}
