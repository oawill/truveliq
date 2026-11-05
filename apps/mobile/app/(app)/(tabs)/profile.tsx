import React, { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Platform, Share, Switch, View } from "react-native";
import type { NotificationPreferences, UserProfile } from "@truvexa/shared";
import Constants from "expo-constants";
import { MEDICAL_DISCLAIMER } from "@truvexa/shared";
import { Button, Card, Loading, Notice, Screen, Section, Text } from "../../../src/ui";
import { useAuth } from "../../../src/lib/auth";
import { SITE_URL } from "../../../src/lib/config";
import { errMsg } from "../../../src/lib/format";
import { colors } from "../../../src/theme";

const PREFS: { key: keyof NotificationPreferences; label: string }[] = [
  { key: "push_report_ready", label: "Push: report ready" },
  { key: "email_report_ready", label: "Email: report ready" },
  { key: "email_product_updates", label: "Email: product updates" },
];

export default function Profile() {
  const { api, signOut, email } = useAuth();
  const [me, setMe] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { try { setMe(await api.me()); } catch (e) { setError(errMsg(e)); } }, [api]);
  useEffect(() => { void load(); }, [load]);

  async function toggle(key: keyof NotificationPreferences, v: boolean) {
    setError(null);
    try { setMe(await api.updatePreferences({ [key]: v })); } catch (e) { setError(errMsg(e)); }
  }
  async function exportData() {
    setBusy(true); setError(null);
    try {
      const data = JSON.stringify(await api.exportMyData(), null, 2);
      await Share.share({ message: data, title: "Truveliq data export" });
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  function confirmDelete() {
    const run = async () => { try { await api.deleteMe(); await signOut(); } catch (e) { setError(errMsg(e)); } };
    if (Platform.OS === "web") { if (typeof confirm === "function" && confirm("Permanently delete your account and data?")) void run(); return; }
    Alert.alert("Delete account?", "This permanently deletes your account, saved reports, and history. This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete permanently", style: "destructive", onPress: () => { void run(); } },
    ]);
  }
  const legal = (path: string) => { void Linking.openURL(`${SITE_URL}${path}`); };

  return (
    <Screen>
      <Card tint>
        <Text variant="heading">{me?.display_name ?? email}</Text>
        <Text variant="small" muted>{me?.email ?? email}{me ? ` · ${me.plan} plan` : ""}</Text>
      </Card>
      {error && <Notice tone="error">{error}</Notice>}
      <Section title="Notifications">
        {!me ? <Loading /> : PREFS.map((p) => (
          <View key={p.key} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
            <Text style={{ flex: 1 }}>{p.label}</Text>
            <Switch value={me.preferences[p.key]} onValueChange={(v) => { void toggle(p.key, v); }} accessibilityLabel={p.label} trackColor={{ true: colors.teal, false: colors.border }} />
          </View>
        ))}
      </Section>
      <Section title="Your data">
        <Button title="Export my data (JSON)" variant="secondary" icon="download-outline" onPress={exportData} loading={busy} />
        <Button title="Delete account" variant="danger" icon="trash-outline" onPress={confirmDelete} />
      </Section>
      <Section title="Legal">
        <Button title="Privacy Policy" variant="ghost" onPress={() => legal("/privacy")} />
        <Button title="Terms of Service" variant="ghost" onPress={() => legal("/terms")} />
        <Button title="Medical Disclaimer" variant="ghost" onPress={() => legal("/medical-disclaimer")} />
      </Section>
      <Section title="About Truveliq">
        <Card>
          <Text variant="label">Truveliq AI · version {Constants.expoConfig?.version ?? "dev"}</Text>
          <Text variant="small">Question the Claim. Trust the Evidence.</Text>
          <Text variant="small" muted>Built by Cicerah Technologies Limited.</Text>
          <Text variant="caption" muted>{MEDICAL_DISCLAIMER}</Text>
        </Card>
      </Section>
      <Button title="Sign out" variant="secondary" icon="log-out-outline" onPress={() => { void signOut(); }} />
      <Text variant="caption" muted center>Truveliq by Cicerah Technologies Limited</Text>
    </Screen>
  );
}
