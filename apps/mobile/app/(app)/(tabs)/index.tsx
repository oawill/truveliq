import React, { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { Button, Card, Input, Loading, Notice, Screen, Text, Section } from "../../../src/ui";
import { AnalysisRow, useJobs } from "../../../src/ui/AnalysisList";
import { useAuth } from "../../../src/lib/auth";
import { detectPlatform } from "../../../src/lib/platform";
import { colors, spacing } from "../../../src/theme";
import { MEDICAL_DISCLAIMER } from "@truvexa/shared";

export default function Home() {
  const { api } = useAuth();
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fetchPage = React.useCallback((c?: string) => api.listAnalyses(c), [api]);
  const recents = useJobs(fetchPage);

  async function paste() {
    const t = await Clipboard.getStringAsync();
    if (t) { setUrl(t.trim()); setError(null); }
    else setError("Your clipboard is empty.");
  }
  function go() {
    const r = detectPlatform(url);
    if (!r.ok) return setError(r.error);
    setError(null);
    router.push({ pathname: "/submit", params: { url: r.url } });
  }

  return (
    <Screen keyboard>
      <View style={{ gap: 4 }}>
        <Text variant="display">Question the Claim.</Text>
        <Text variant="display" color={colors.tealDark}>Trust the Evidence.</Text>
      </View>
      <Card tint>
        <Input
          label="Link to check"
          value={url}
          onChangeText={(t) => { setUrl(t); setError(null); }}
          placeholder="Paste a YouTube, TikTok, Instagram, or Facebook link..."
          autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="go" onSubmitEditing={go}
          error={error}
        />
        <Button title="Paste from clipboard" variant="secondary" icon="clipboard" onPress={paste} />
        <Button title="Check this claim" icon="search" onPress={go} />
      </Card>
      <Card tint>
        <Text variant="heading" accessibilityRole="header">Real People. Real Experiences. Real Research.</Text>
        <Text>Discover what people report about supplements and explore what independent scientific research actually shows.</Text>
        <Button title="Explore Supplements" icon="leaf" onPress={() => router.push("/supplements")} />
        <Button title="Share Your Experience" variant="secondary" icon="create" onPress={() => router.push("/share")} />
      </Card>
      <Card tint>
        <Text variant="heading" accessibilityRole="header">Evidence Watch</Text>
        <Text variant="small" muted>Follow supplements and claims, and see official safety alerts and new research.</Text>
        <Button title="Open Evidence Watch" icon="eye" onPress={() => router.push("/watch")} />
      </Card>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button style={{ flex: 1 }} title="History" variant="secondary" icon="time" onPress={() => router.push("/history")} />
        <Button style={{ flex: 1 }} title="Saved" variant="secondary" icon="bookmark" onPress={() => router.push("/saved")} />
      </View>
      <Section title="Recent analyses">
        {recents.loading ? <Loading /> : recents.error ? <Notice tone="error">{recents.error}</Notice>
          : recents.items.length === 0 ? <Text muted>Nothing yet. Paste a link above to get started.</Text>
          : <View style={{ gap: spacing.md }}>{recents.items.slice(0, 5).map((j) => <AnalysisRow key={j.id} job={j} />)}</View>}
      </Section>
      <Notice>{MEDICAL_DISCLAIMER}</Notice>
    </Screen>
  );
}
