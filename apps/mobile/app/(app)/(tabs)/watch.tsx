import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { WatchDashboard } from "@truvexa/shared";
import { Badge, Button, Card, Loading, Notice, Screen, Section, Text } from "../../../src/ui";
import { AlertCard, SourceStatusRow, UpdateCard } from "../../../src/ui/Watch";
import { useAuth } from "../../../src/lib/auth";
import { STRENGTH_LABEL, STRENGTH_STYLE } from "../../../src/lib/community";
import { errMsg, fmtDate, fmtDateTime } from "../../../src/lib/format";
import { NEUTRAL_UPDATE_NOTE } from "../../../src/lib/watch";

export default function WatchHome() {
  const { api } = useAuth();
  const router = useRouter();
  const [d, setD] = useState<WatchDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { setError(null); try { setD(await api.watchDashboard()); } catch (e) { setError(errMsg(e)); } }, [api]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!d) return <Screen>{error ? <><Notice tone="error">{error}</Notice><Button title="Retry" onPress={load} /></> : <Loading label="Loading Evidence Watch" />}</Screen>;
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">Evidence Watch</Text>
      <Text variant="small" muted>Following {d.followed_count} {d.followed_count === 1 ? "item" : "items"} · Last checked {d.last_checked_at ? fmtDateTime(d.last_checked_at) : "not yet"} · {d.unread_notifications} unread</Text>
      {error && <Notice tone="warn">{error}</Notice>}

      <Section title="Official safety alerts">
        {d.active_alerts.length === 0 ? <Text variant="small" muted>No active official safety alerts matched to what you follow. This is not a guarantee that a product is safe.</Text>
          : d.active_alerts.map((a) => <AlertCard key={a.id} alert={a} />)}
        <Button title="All safety alerts" variant="secondary" icon="warning" onPress={() => router.push("/alerts")} />
      </Section>

      <Section title="Latest research">
        <Notice>{NEUTRAL_UPDATE_NOTE}</Notice>
        {d.latest_updates.length === 0 ? <Text variant="small" muted>No research updates yet.</Text> : d.latest_updates.slice(0, 3).map((u) => <UpdateCard key={u.id} u={u} />)}
        <Button title="All research updates" variant="secondary" icon="newspaper" onPress={() => router.push("/updates")} />
      </Section>

      <Section title="Assessment changes">
        {d.assessment_changes.length === 0 ? <Text variant="small" muted>No published assessment changes yet.</Text> : d.assessment_changes.map((a) => (
          <Card key={a.id}>
            <Text variant="label">{a.outcome} (version {a.version})</Text>
            <Badge label={STRENGTH_LABEL[a.strength]} treatment={STRENGTH_STYLE[a.strength]} />
            <Text variant="small">{a.summary}</Text>
            <Text variant="caption" muted>Published {fmtDate(a.approved_at)}</Text>
            <Button title="View supplement" variant="ghost" onPress={() => router.push(`/supplements/${a.supplement_slug}`)} />
          </Card>
        ))}
      </Section>

      <Section title="Source status">
        <Card>
          {d.sources.length === 0 ? <Text variant="small" muted>No source information available.</Text> : d.sources.map((s) => <SourceStatusRow key={s.source} s={s} />)}
        </Card>
        <Text variant="caption" muted>A source is shown as connected only after a real successful check.</Text>
      </Section>

      <View style={{ gap: 8 }}>
        <Button title="Manage what I follow" icon="notifications" onPress={() => router.push("/following")} />
        <Button title="Notifications and settings" variant="secondary" icon="settings" onPress={() => router.push("/notifications")} />
      </View>
    </Screen>
  );
}
