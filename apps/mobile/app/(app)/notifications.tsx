import React, { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, Switch, View } from "react-native";
import { useRouter } from "expo-router";
import type { DeliveryFrequency, Notification, WatchNotificationPreferences } from "@truvexa/shared";
import { Button, Card, Chip, Loading, Notice, Screen, Section, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { usePaged } from "../../src/lib/usePaged";
import { enablePush, disablePush, hasRegisteredPushToken } from "../../src/lib/push";
import { CATEGORIES, CATEGORY_LABEL, FREQ_LABEL, hrefForDeepLink } from "../../src/lib/watch";
import { errMsg, fmtDateTime } from "../../src/lib/format";
import { colors } from "../../src/theme";

export default function Notifications() {
  const { api } = useAuth();
  const router = useRouter();
  const [prefs, setPrefs] = useState<WatchNotificationPreferences | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pushMsg, setPushMsg] = useState<{ tone: "info" | "warn" | "error"; text: string } | null>(null);
  const [pushOn, setPushOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const fetchPage = useCallback((c?: string) => api.listNotifications(false, c), [api]);
  const inbox = usePaged<Notification>(fetchPage);

  useEffect(() => {
    api.getWatchPreferences().then(setPrefs).catch((e) => setError(errMsg(e)));
    void hasRegisteredPushToken().then(setPushOn);
  }, [api]);

  async function save(next: WatchNotificationPreferences) {
    const prev = prefs;
    setPrefs(next); setError(null);
    try { setPrefs(await api.updateWatchPreferences(next)); } catch (e) { setPrefs(prev); setError(errMsg(e)); }
  }
  const setCat = (c: (typeof CATEGORIES)[number], patch: Partial<WatchNotificationPreferences["categories"][typeof c]>): void => {
    if (prefs) void save({ ...prefs, categories: { ...prefs.categories, [c]: { ...prefs.categories[c], ...patch } } });
  };

  async function onEnable() {
    setBusy(true); setPushMsg(null);
    const r = await enablePush(api);
    setBusy(false);
    if (r.ok) { setPushOn(true); setPushMsg({ tone: "info", text: "This device is registered for push. Delivery has not been verified; confirm on your device." }); }
    else setPushMsg({ tone: r.reason === "denied" ? "warn" : "error", text: r.message });
  }
  async function onDisable() { setBusy(true); await disablePush(api); setPushOn(false); setBusy(false); setPushMsg({ tone: "info", text: "This device will no longer receive push notifications." }); }

  async function open(n: Notification) {
    if (!n.read_at) { try { await api.markNotificationRead(n.id); } catch { /* non-fatal */ } }
    const href = hrefForDeepLink(n.deep_link.kind, n.deep_link.ref);
    if (href) router.push(href as never);
    void inbox.reload();
  }
  async function markAll() { try { await api.markAllNotificationsRead(); await inbox.reload(); } catch (e) { setError(errMsg(e)); } }

  return (
    <Screen>
      {error && <Notice tone="error">{error}</Notice>}
      <Section title="Inbox">
        {inbox.items.length > 0 && <Button title="Mark all as read" variant="secondary" icon="checkmark-done" onPress={markAll} />}
        {inbox.error && <Notice tone="error">{inbox.error}</Notice>}
        {inbox.items.map((n) => (
          <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.read_at ? "" : "Unread. "}${n.title}. ${n.body}`} onPress={() => open(n)}>
            <Card style={n.read_at ? undefined : { borderColor: colors.teal, borderWidth: 2 }}>
              <Text variant="label">{n.read_at ? "" : "● New · "}{n.title}</Text>
              <Text variant="small">{n.body}</Text>
              <Text variant="caption" muted>{CATEGORY_LABEL[n.category]} · {fmtDateTime(n.created_at)}</Text>
            </Card>
          </Pressable>
        ))}
        {inbox.loading && <Loading />}
        {!inbox.loading && !inbox.error && inbox.items.length === 0 && <Text muted center>No notifications yet.</Text>}
        {!inbox.loading && inbox.cursor && <Button title="Load more" variant="secondary" onPress={inbox.more} />}
      </Section>

      <Section title="Push notifications">
        <Text variant="small" muted>Push asks for your device{"’"}s permission only when you tap the button below.</Text>
        {pushOn ? <Button title="Turn off push on this device" variant="secondary" icon="notifications-off-outline" onPress={onDisable} loading={busy} />
          : <Button title="Enable push notifications" icon="notifications" onPress={onEnable} loading={busy} />}
        {pushMsg && <Notice tone={pushMsg.tone === "info" ? "info" : pushMsg.tone}>{pushMsg.text}</Notice>}
        {pushMsg?.tone === "warn" && <Button title="Open device settings" variant="ghost" onPress={() => { void Linking.openSettings(); }} />}
      </Section>

      <Section title="Notification settings">
        {!prefs ? (error ? null : <Loading />) : (
          <>
            <Text variant="small" muted>Time zone: {prefs.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}</Text>
            {prefs.timezone == null && (
              <Button title="Use this device's time zone" variant="ghost" onPress={() => save({ ...prefs, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })} />
            )}
            {CATEGORIES.map((c) => {
              const p = prefs.categories[c];
              return (
                <Card key={c}>
                  <Text variant="heading">{CATEGORY_LABEL[c]}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
                    <Text style={{ flex: 1 }}>In-app</Text>
                    <Switch value={p.in_app} onValueChange={(v) => setCat(c, { in_app: v })} accessibilityLabel={`${CATEGORY_LABEL[c]}: in-app`} trackColor={{ true: colors.teal, false: colors.border }} />
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
                    <Text style={{ flex: 1 }}>Push</Text>
                    <Switch value={p.push} onValueChange={(v) => setCat(c, { push: v })} accessibilityLabel={`${CATEGORY_LABEL[c]}: push`} trackColor={{ true: colors.teal, false: colors.border }} />
                  </View>
                  <Text variant="label">Email</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {(Object.keys(FREQ_LABEL) as DeliveryFrequency[]).map((f) => <Chip key={f} label={FREQ_LABEL[f]} selected={p.email === f} onPress={() => setCat(c, { email: f })} />)}
                  </View>
                </Card>
              );
            })}
          </>
        )}
      </Section>
    </Screen>
  );
}
