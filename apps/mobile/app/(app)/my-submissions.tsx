import React, { useCallback, useState } from "react";
import { Alert, Platform } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { MyExperience } from "@truvexa/shared";
import { Badge, Bullets, Button, Card, Loading, Notice, Screen, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { OUTCOME_LABEL, STATUS_LABEL } from "../../src/lib/community";
import { errMsg, fmtDate } from "../../src/lib/format";

const statusStyle = (s: MyExperience["status"]) =>
  s === "published" ? { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" }
  : s === "pending_review" ? { icon: "time", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" }
  : { icon: "close-circle", fg: "#A11D1D", bg: "#FDE8E8", border: "#F0A8A8" };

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
