import React, { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { AnalysisJob, JobStatus } from "@truvexa/shared";
import { Button, Card, Icon, Input, Notice, Screen, Text } from "../../../src/ui";
import { useAuth } from "../../../src/lib/auth";
import { errMsg } from "../../../src/lib/format";
import { colors } from "../../../src/theme";

const STEPS: { key: JobStatus[]; label: string }[] = [
  { key: ["queued", "ingesting", "needs_transcript"], label: "Fetching the video" },
  { key: ["extracting"], label: "Finding health claims" },
  { key: ["retrieving"], label: "Retrieving evidence" },
  { key: ["evaluating"], label: "Evaluating claims" },
  { key: ["completed"], label: "Report ready" },
];

export default function Progress() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useAuth();
  const router = useRouter();
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const failures = useRef(0);

  const done = job?.status === "completed";
  const stop = job?.status === "failed" || job?.status === "needs_transcript";

  useEffect(() => {
    if (done) { router.replace(`/report/${id}`); }
  }, [done, id, router]);

  useEffect(() => {
    if (stop || done) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const j = await api.getAnalysisStatus(id);
        if (!alive) return;
        failures.current = 0; setError(null); setJob(j);
        if (j.status === "completed" || j.status === "failed" || j.status === "needs_transcript") return;
      } catch (e) {
        if (!alive) return;
        failures.current += 1;
        setError(failures.current >= 3 ? errMsg(e) : null);
      }
      timer = setTimeout(tick, 2500);
    };
    void tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [api, id, stop, done, nonce]);

  const sendTranscript = useCallback(async () => {
    if (transcript.trim().length < 20) return setError("Paste a longer transcript (at least a couple of sentences).");
    setBusy(true); setError(null);
    try { setJob(await api.submitTranscript(id, transcript.trim())); setNonce((n) => n + 1); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }, [api, id, transcript]);

  async function retry() {
    if (!job) return;
    setBusy(true); setError(null);
    try { const r = await api.createAnalysis({ url: job.url }); router.replace(`/analysis/${r.id}`); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  if (job?.status === "needs_transcript") {
    return (
      <Screen keyboard>
        <Notice tone="warn" icon="document-text">We couldn{"’"}t get a transcript for this video automatically. That is common, because some platforms don{"’"}t allow it. This isn{"’"}t an error: paste the spoken text or captions below and we{"’"}ll continue.</Notice>
        <Input label="Transcript" value={transcript} onChangeText={setTranscript} multiline numberOfLines={8} placeholder="Paste the transcript or captions..." error={error} />
        <Button title="Continue analysis" onPress={sendTranscript} loading={busy} />
      </Screen>
    );
  }
  if (job?.status === "failed") {
    return (
      <Screen>
        <Notice tone="error">{job.error_message ?? "The analysis could not be completed."}</Notice>
        {job.error_code === "ai_unavailable" && <Text variant="small" muted>The AI service is unavailable right now, so no analysis was produced. We don{"’"}t guess when that happens.</Text>}
        {error && <Notice tone="error">{error}</Notice>}
        <Button title="Try again" icon="refresh" onPress={retry} loading={busy} />
        <Button title="Back to home" variant="ghost" onPress={() => router.replace("/")} />
      </Screen>
    );
  }
  const currentIdx = job ? Math.max(0, STEPS.findIndex((s) => s.key.includes(job.status))) : 0;
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">Analyzing...</Text>
      <Text muted accessibilityLiveRegion="polite">{job?.stage_message ?? "Starting"}</Text>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: job?.progress ?? 0 }} style={{ height: 8, borderRadius: 4, backgroundColor: colors.tint, overflow: "hidden" }}>
        <View style={{ width: `${Math.max(4, job?.progress ?? 0)}%`, height: 8, backgroundColor: colors.teal }} />
      </View>
      <Card>
        {STEPS.map((s, i) => {
          const state = i < currentIdx ? "done" : i === currentIdx ? "active" : "todo";
          return (
            <View key={s.label} accessible accessibilityLabel={`${s.label}, ${state === "done" ? "complete" : state === "active" ? "in progress" : "pending"}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 }}>
              <Icon name={state === "done" ? "checkmark-circle" : state === "active" ? "ellipse" : "ellipse-outline"} color={state === "todo" ? colors.textMuted : colors.tealDark} size={22} />
              <Text style={{ fontWeight: state === "active" ? "700" : "400" }} muted={state === "todo"}>{s.label}</Text>
            </View>
          );
        })}
      </Card>
      {error && <Notice tone="warn">{`Having trouble reaching the server: ${error}. Still trying...`}</Notice>}
      <Text variant="caption" muted>You can leave this screen; the analysis continues and appears in History.</Text>
    </Screen>
  );
}
