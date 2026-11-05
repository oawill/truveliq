import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { MEDICAL_DISCLAIMER, type ClaimCheckResponse } from "@truvexa/shared";
import { Button, Chip, Input, Notice, Screen, Section, Text } from "../../src/ui";
import { AiLabel, ClaimCard } from "../../src/ui/ClaimCard";
import { useAuth } from "../../src/lib/auth";
import { detectPlatform, PLATFORM_LABEL } from "../../src/lib/platform";
import { takePendingUrl } from "../../src/lib/pending";
import { errMsg } from "../../src/lib/format";

export default function Submit() {
  const params = useLocalSearchParams<{ url?: string }>();
  const { api } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"link" | "claim">("link");
  const [url, setUrl] = useState("");
  const [transcript, setTranscript] = useState("");
  const [claimText, setClaimText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ClaimCheckResponse | null>(null);

  useEffect(() => {
    const p = Array.isArray(params.url) ? params.url[0] : params.url;
    const u = p ?? takePendingUrl();
    if (u) { setUrl(u); setMode("link"); }
  }, [params.url]);

  const detected = url.trim() ? detectPlatform(url) : null;

  async function submitLink() {
    const r = detectPlatform(url);
    if (!r.ok) return setError(r.error);
    setError(null); setBusy(true);
    try {
      const res = await api.createAnalysis({ url: r.url, ...(transcript.trim() ? { transcript: transcript.trim() } : {}) });
      router.replace(`/analysis/${res.id}`);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  async function submitClaim() {
    if (claimText.trim().length < 10) return setError("Paste a longer claim (at least a sentence).");
    setError(null); setBusy(true); setResult(null);
    try { setResult(await api.checkClaim({ claim_text: claimText.trim() })); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Screen keyboard>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label="Video link" selected={mode === "link"} onPress={() => { setMode("link"); setError(null); }} />
        <Chip label="Paste a claim" selected={mode === "claim"} onPress={() => { setMode("claim"); setError(null); }} />
      </View>
      {mode === "link" ? (
        <>
          <Input label="Link" value={url} onChangeText={(t) => { setUrl(t); setError(null); }} autoCapitalize="none" autoCorrect={false} keyboardType="url"
            placeholder="Paste a YouTube, TikTok, Instagram, or Facebook link..." error={error}
            hint={detected?.ok ? `Detected: ${PLATFORM_LABEL[detected.platform]}` : undefined} />
          <Button title="Paste from clipboard" variant="secondary" icon="clipboard" onPress={async () => { const t = await Clipboard.getStringAsync(); if (t) setUrl(t.trim()); }} />
          <Input label="Transcript (optional)" value={transcript} onChangeText={setTranscript} multiline
            placeholder="If you have the spoken text or captions, paste them here."
            hint="Some platforms don't let us fetch transcripts. Pasting one makes the analysis possible." />
          <Button title="Analyze" icon="search" onPress={submitLink} loading={busy} />
        </>
      ) : (
        <>
          <Input label="Claim or ad copy" value={claimText} onChangeText={(t) => { setClaimText(t); setError(null); }} multiline numberOfLines={6}
            placeholder="Paste the health claim you want checked..." error={error} />
          <Button title="Check claim" icon="search" onPress={submitClaim} loading={busy} />
          {result && (
            <Section title="Result">
              <AiLabel />
              {result.claims.length === 0 && <Notice>No checkable health claims were identified in that text.</Notice>}
              {result.claims.map((c) => <ClaimCard key={c.id} claim={c} citations={result.citations} />)}
              {result.limitations.map((l, i) => <Text key={i} variant="small" muted>{l}</Text>)}
              <Notice>{result.disclaimer || MEDICAL_DISCLAIMER}</Notice>
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}
