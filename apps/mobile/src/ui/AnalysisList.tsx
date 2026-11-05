import React, { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import type { AnalysisJob, JobStatus, Paginated } from "@truvexa/shared";
import { Badge, Button, Card, Icon, Loading, Notice, Text } from "./index";
import { colors, spacing, type Treatment } from "../theme";
import { fmtDate, errMsg } from "../lib/format";
import { PLATFORM_LABEL } from "../lib/platform";

export const STATUS_LABEL: Record<JobStatus, string> = {
  queued: "Queued", ingesting: "Fetching video", needs_transcript: "Transcript needed", extracting: "Finding claims",
  retrieving: "Retrieving evidence", evaluating: "Evaluating", completed: "Report ready", failed: "Failed",
};
const STATUS_STYLE = (s: JobStatus): Treatment =>
  s === "completed" ? { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" }
  : s === "failed" ? { icon: "close-circle", fg: "#A11D1D", bg: "#FDE8E8", border: "#F0A8A8" }
  : s === "needs_transcript" ? { icon: "document-text", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" }
  : { icon: "time", fg: "#1F4E8C", bg: "#E6EFFA", border: "#9DBBE3" };

export function AnalysisRow({ job }: { job: AnalysisJob }) {
  const router = useRouter();
  const done = job.status === "completed";
  const host = (() => { try { return new URL(job.url).hostname.replace(/^www\./, ""); } catch { return job.url; } })();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${job.platform ? PLATFORM_LABEL[job.platform] : "Link"} ${host}, ${STATUS_LABEL[job.status]}, ${fmtDate(job.created_at)}`}
      onPress={() => router.push(done ? `/report/${job.id}` : `/analysis/${job.id}`)}
    >
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={job.is_saved ? "bookmark" : "link"} color={colors.teal} />
          <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>{job.platform ? PLATFORM_LABEL[job.platform] : "Link"} · {host}</Text>
          <Text variant="caption" muted>{fmtDate(job.created_at)}</Text>
        </View>
        <Text variant="small" muted numberOfLines={2}>{job.url}</Text>
        <Badge label={STATUS_LABEL[job.status]} treatment={STATUS_STYLE(job.status)} />
      </Card>
    </Pressable>
  );
}

/** Paginated list of jobs (History / Saved / Home recents). */
export function useJobs(fetchPage: (cursor?: string) => Promise<Paginated<AnalysisJob>>) {
  const [items, setItems] = useState<AnalysisJob[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (more = false, from: string | null = null) => {
    setLoading(true); setError(null);
    try {
      const p = await fetchPage(more ? from ?? undefined : undefined);
      setItems((prev) => (more ? [...prev, ...p.items] : p.items));
      setCursor(p.next_cursor);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [fetchPage]);
  useEffect(() => { void load(); }, [load]);
  return { items, cursor, loading, error, refresh: () => load(), more: () => load(true, cursor) };
}

export function JobList({ state, emptyText }: { state: ReturnType<typeof useJobs>; emptyText: string }) {
  const { items, loading, error, cursor, refresh, more } = state;
  return (
    <View style={{ gap: spacing.md }}>
      {error && <Notice tone="error">{error}</Notice>}
      {items.map((j) => <AnalysisRow key={j.id} job={j} />)}
      {loading && <Loading />}
      {!loading && !error && items.length === 0 && <Text muted center>{emptyText}</Text>}
      {!loading && cursor && <Button title="Load more" variant="secondary" onPress={more} />}
      {!loading && <Button title="Refresh" variant="ghost" icon="refresh" onPress={refresh} />}
    </View>
  );
}
