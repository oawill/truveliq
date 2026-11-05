import React, { useCallback, useState } from "react";
import { Alert, Platform, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { DurationBucket, ExperienceRevision, MyExperience } from "@truvexa/shared";
import { Badge, Bullets, Button, Card, Chip, Input, Loading, Notice, Screen, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { DURATION_LABEL, DURATION_ORDER, OUTCOME_LABEL, STATUS_LABEL } from "../../src/lib/community";
import { errMsg, fmtDate, fmtDateTime } from "../../src/lib/format";

const statusStyle = (s: MyExperience["status"]) =>
  s === "published" ? { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" }
  : s === "pending_review" ? { icon: "time", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" }
  : { icon: "close-circle", fg: "#A11D1D", bg: "#FDE8E8", border: "#F0A8A8" };

function FollowUps({ e }: { e: MyExperience }) {
  const { api } = useAuth();
  const router = useRouter();
  const [revs, setRevs] = useState<ExperienceRevision[] | null>(null);
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState<DurationBucket | undefined>();
  const [changes, setChanges] = useState("");
  const [sideFx, setSideFx] = useState("");
  const [stopped, setStopped] = useState<boolean | undefined>();
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  const loadRevs = useCallback(async () => { try { setRevs(await api.experienceRevisions(e.id)); } catch (x) { setMsg({ tone: "error", text: errMsg(x) }); } }, [api, e.id]);

  async function submit() {
    const t = (v: string) => (v.trim() ? v.trim() : undefined);
    if (!duration && !t(changes) && !t(sideFx) && stopped === undefined && !t(comments)) return setMsg({ tone: "error", text: "Add at least one detail to your follow-up." });
    setBusy(true); setMsg(null);
    try {
      await api.addExperienceFollowUp(e.id, { duration, reported_changes: t(changes), new_side_effects: t(sideFx), stopped_using: stopped, comments: t(comments) });
      setMsg({ tone: "info", text: "Follow-up added. It is screened like any new content and may be held for review." });
      setOpen(false); setChanges(""); setSideFx(""); setComments(""); setDuration(undefined); setStopped(undefined);
      await loadRevs();
    } catch (x) { setMsg({ tone: "error", text: errMsg(x) }); } finally { setBusy(false); }
  }

  return (
    <View style={{ gap: 8 }}>
      <Button title={open ? "Cancel follow-up" : "Add a follow-up"} variant="secondary" icon="add-circle-outline" onPress={() => setOpen((v) => !v)} />
      {open && (
        <Card tint>
          <Notice>A follow-up is a personal report, not proof that the supplement caused any change.</Notice>
          <Text variant="label">How long have you used it now? (optional)</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {DURATION_ORDER.map((d) => <Chip key={d} label={DURATION_LABEL[d]} selected={duration === d} onPress={() => setDuration(d)} />)}
          </View>
          <Input label="Changes you notice (optional)" value={changes} onChangeText={setChanges} multiline />
          <Input label="New side effects (optional)" value={sideFx} onChangeText={setSideFx} multiline />
          {sideFx.trim() ? <Button title="Had a serious reaction? Go to Safety" variant="ghost" icon="medkit" onPress={() => router.push("/safety")} /> : null}
          <Text variant="label">Have you stopped using it?</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="Yes" selected={stopped === true} onPress={() => setStopped(true)} />
            <Chip label="No" selected={stopped === false} onPress={() => setStopped(false)} />
          </View>
          <Input label="Comments (optional)" value={comments} onChangeText={setComments} multiline hint="Please don't include names, diagnoses, or medication lists." />
          <Button title="Submit follow-up" onPress={submit} loading={busy} />
        </Card>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Button title={revs ? "Refresh history" : "Show history"} variant="ghost" icon="time-outline" onPress={loadRevs} />
      {revs && (revs.length === 0 ? <Text variant="small" muted>No history yet.</Text> : revs.map((r) => (
        <Card key={r.id}>
          <Text variant="label">{r.revision_no === 0 ? "Original submission (preserved)" : `Follow-up ${r.revision_no}`} · {fmtDateTime(r.created_at)}</Text>
          {r.duration ? <Text variant="small">Time used: {DURATION_LABEL[r.duration]}</Text> : null}
          {r.reported_changes ? <Text variant="small">Changes: {r.reported_changes}</Text> : null}
          {r.new_side_effects ? <Text variant="small">New side effects: {r.new_side_effects}</Text> : null}
          {r.stopped_using != null ? <Text variant="small">Stopped using: {r.stopped_using ? "Yes" : "No"}</Text> : null}
          {r.comments ? <Text variant="small">Comments: {r.comments}</Text> : null}
          <Text variant="caption" muted>{r.notice}</Text>
        </Card>
      )))}
    </View>
  );
}

export default function MySubmissions() {
  const { api } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<MyExperience[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { setError(null); try { setItems(await api.myExperiences()); } catch (e) { setError(errMsg(e)); } }, [api]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function remove(id: string) {
    const run = async () => { try { await api.deleteExperience(id); await load(); } catch (e) { setError(errMsg(e)); } };
    if (Platform.OS === "web") { if (confirm("Delete this submission? Its content will be removed.")) void run(); return; }
    Alert.alert("Delete submission?", "Its content will be removed. This cannot be undone.", [
      { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => { void run(); } },
    ]);
  }
  return (
    <Screen>
      {error && <Notice tone="error">{error}</Notice>}
      {!items ? (error ? null : <Loading />) : items.length === 0 ? <Text muted center>You haven{"’"}t shared any experiences yet.</Text> : items.map((e) => (
        <Card key={e.id}>
          <Text variant="heading">{e.supplement_name}</Text>
          <Badge label={STATUS_LABEL[e.status]} treatment={statusStyle(e.status)} prefix="Status" />
          <Text variant="caption" muted>{OUTCOME_LABEL[e.outcome]} · {fmtDate(e.created_at)}</Text>
          <Text variant="small" numberOfLines={3}>{e.description}</Text>
          {e.moderation_note ? <Notice icon="person-circle">{`Moderator note: ${e.moderation_note}`}</Notice> : null}
          {e.screening_flags.length > 0 && <><Text variant="label">Why it was held</Text><Bullets items={e.screening_flags} /></>}
          {e.status !== "removed" && (
            <>
              {e.status === "published" && <FollowUps e={e} />}
              <Button title="Edit" variant="secondary" icon="create-outline" onPress={() => router.push({ pathname: "/share", params: { id: e.id } })} />
              <Button title="Delete" variant="danger" icon="trash-outline" onPress={() => remove(e.id)} />
            </>
          )}
        </Card>
      ))}
      <Button title="Share a new experience" icon="add" onPress={() => router.push("/share")} />
    </Screen>
  );
}
