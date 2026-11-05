import React, { useCallback, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { FollowRequest, MonitoredSource, ResearchUpdate, SafetyAlert, SourceMonitorStatus } from "@truvexa/shared";
import { Badge, Button, Card, Icon, Notice, Text } from "./index";
import { useAuth } from "../lib/auth";
import { useSubscriptions } from "../lib/subscriptions";
import { CHANGE_LABEL, CHANGE_STYLE, MATCH_LABEL, MATCH_STYLE, REASON_LABEL, SOURCE_LABEL, SOURCE_STATUS_STYLE } from "../lib/watch";
import { errMsg, fmtDate, fmtDateTime } from "../lib/format";
import { colors } from "../theme";

export function FollowButton({ request, label, unfollowLabel }: { request: FollowRequest; label: string; unfollowLabel?: string }) {
  const { find, follow, unfollow } = useSubscriptions();
  const existing = find(request);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function toggle() {
    setBusy(true); setError(null);
    try { if (existing) await unfollow(existing.id); else await follow(request); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <View style={{ gap: 4 }}>
      <Button title={existing ? (unfollowLabel ?? `Following: ${label} (tap to unfollow)`) : label} variant={existing ? "secondary" : "ghost"}
        icon={existing ? "notifications" : "notifications-outline"} onPress={toggle} loading={busy} />
      {error && <Text variant="caption" color={colors.danger}>{error}</Text>}
    </View>
  );
}

export function NotificationBell() {
  const { api } = useAuth();
  const router = useRouter();
  const [n, setN] = useState(0);
  useFocusEffect(useCallback(() => {
    let alive = true;
    api.watchDashboard().then((d) => { if (alive) setN(d.unread_notifications); }).catch(() => undefined);
    return () => { alive = false; };
  }, [api]));
  return (
    <Pressable onPress={() => router.push("/notifications")} accessibilityRole="button"
      accessibilityLabel={n > 0 ? `Notifications, ${n} unread` : "Notifications"}
      style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
      <Icon name={n > 0 ? "notifications" : "notifications-outline"} size={24} color={colors.navy} />
      {n > 0 && (
        <View style={{ position: "absolute", top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
          <Text variant="caption" color="#fff" style={{ fontSize: 11, lineHeight: 14, fontWeight: "800" }}>{n > 99 ? "99+" : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function SourceLink({ url, label }: { url: string; label: string }) {
  return <Button title={label} variant="ghost" icon="open-outline" onPress={() => { void Linking.openURL(url); }} accessibilityHint="Opens in your browser" />;
}

export function AlertCard({ alert, detail }: { alert: SafetyAlert; detail?: boolean }) {
  const router = useRouter();
  const possible = alert.match_confidence === "possible_name_match";
  const body = (
    <Card style={{ borderColor: "#F2B982", borderWidth: 2 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Badge label={REASON_LABEL[alert.reason]} treatment={{ icon: "warning", fg: "#8A4300", bg: "#FFEDDA", border: "#F2B982" }} prefix="Reason" />
        <Badge label={MATCH_LABEL[alert.match_confidence]} treatment={MATCH_STYLE[alert.match_confidence]} prefix="Match confidence" />
      </View>
      <Text variant="heading">{alert.title}</Text>
      {possible && <Notice tone="warn">This is an unverified possible match based on a similar name. It is not confirmed to be the same product as the one in the official notice. Check the notice and the product label yourself.</Notice>}
      <Text variant="small" muted>{alert.authority} · {alert.jurisdiction} · {fmtDate(alert.published_date)} · Status: {alert.status}</Text>
      {detail && (
        <>
          {alert.product_names.length > 0 && <Text variant="small">Products named in the notice: {alert.product_names.join(", ")}</Text>}
          {alert.ingredients.length > 0 && <Text variant="small">Ingredients: {alert.ingredients.join(", ")}</Text>}
          {alert.affected_product_details ? <Text variant="small">{alert.affected_product_details}</Text> : null}
          <Text variant="caption" muted>Retrieved {fmtDateTime(alert.retrieved_at)}</Text>
          <SourceLink url={alert.notice_url} label="Read the official notice" />
        </>
      )}
    </Card>
  );
  if (detail) return body;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${alert.title}, ${REASON_LABEL[alert.reason]}, ${MATCH_LABEL[alert.match_confidence]}`} onPress={() => router.push(`/alerts/${alert.id}`)}>{body}</Pressable>;
}

export function UpdateCard({ u, highlight }: { u: ResearchUpdate; highlight?: boolean }) {
  return (
    <Card style={highlight ? { borderColor: colors.teal, borderWidth: 2 } : undefined}>
      <Badge label={CHANGE_LABEL[u.change_type]} treatment={CHANGE_STYLE[u.change_type]} prefix="Change type" />
      <Text variant="heading">{u.title}</Text>
      <Text variant="caption" muted>
        {[SOURCE_LABEL[u.source], fmtDate(u.published_date), u.doi ? `DOI ${u.doi}` : `ID ${u.source_id}`, u.study_type, u.population === "human" ? "Human study" : u.population === "animal" ? "Animal study" : u.population === "in_vitro" ? "Laboratory (in vitro)" : u.population === "mixed" ? "Human and non-human" : "Population unknown"].filter(Boolean).join(" · ")}
      </Text>
      {u.authors_or_org ? <Text variant="caption" muted>{u.authors_or_org}</Text> : null}
      <Text variant="small">{u.note}</Text>
      <Text variant="caption" muted>Retrieved {fmtDateTime(u.retrieved_at)}</Text>
      <SourceLink url={u.url} label="Open source" />
    </Card>
  );
}

export function SourceStatusRow({ s }: { s: SourceMonitorStatus }) {
  const st = SOURCE_STATUS_STYLE[s.status];
  return (
    <View style={{ gap: 4, paddingVertical: 6 }} accessible accessibilityLabel={`${s.name}: ${st.label}. ${s.note ?? ""}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text variant="label" style={{ flex: 1 }}>{s.name}</Text>
        <Badge label={st.label} treatment={st} />
      </View>
      <Text variant="caption" muted>{s.method} · last success {s.last_success_at ? fmtDateTime(s.last_success_at) : "never"} · {s.items_ingested_total} items ingested</Text>
      {s.note ? <Text variant="caption" muted>{s.note}</Text> : null}
    </View>
  );
}
export type { MonitoredSource };
