import React, { useState } from "react";
import { Linking } from "react-native";
import { useRouter } from "expo-router";
import { CREDENTIAL_LABEL, type CredentialCheckResponse } from "@truvexa/shared";
import { Badge, Button, Card, Input, Notice, Screen, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { errMsg, fmtDateTime } from "../../src/lib/format";
import { CREDENTIAL_STYLE } from "../../src/theme";

const CAVEAT = "Absence of a record does not mean someone is not a doctor. Registers can be incomplete, use different names, or be temporarily unavailable.";

export default function Credential() {
  const { api } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ name: "", country: "", jurisdiction: "", specialty: "", reg: "" });
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<CredentialCheckResponse | null>(null);

  async function submit() {
    if (!f.name.trim()) return setError("Enter the person's name.");
    if (!/^[A-Za-z]{2}$/.test(f.country.trim())) return setError("Enter a 2-letter country code, such as US, GB, or NG.");
    setBusy(true); setError(null); setRes(null);
    try {
      setRes(await api.checkCredential({
        name: f.name.trim(), country: f.country.trim().toUpperCase(),
        ...(f.jurisdiction.trim() ? { jurisdiction: f.jurisdiction.trim() } : {}),
        ...(f.specialty.trim() ? { specialty: f.specialty.trim() } : {}),
        ...(f.reg.trim() ? { registration_number: f.reg.trim() } : {}),
      }));
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Screen keyboard>
      <Input label="Name" value={f.name} onChangeText={set("name")} autoCapitalize="words" />
      <Input label="Country code" value={f.country} onChangeText={set("country")} autoCapitalize="characters" maxLength={2} placeholder="US" hint="ISO 2-letter code, e.g. US, GB, NG" />
      <Input label="State / jurisdiction (optional)" value={f.jurisdiction} onChangeText={set("jurisdiction")} />
      <Input label="Specialty (optional)" value={f.specialty} onChangeText={set("specialty")} />
      <Input label="Registration number (optional)" value={f.reg} onChangeText={set("reg")} autoCapitalize="characters" />
      {error && <Notice tone="error">{error}</Notice>}
      <Button title="Check register" icon="search" onPress={submit} loading={busy} />
      {res && (
        <Card>
          <Badge label={CREDENTIAL_LABEL[res.status]} treatment={CREDENTIAL_STYLE[res.status]} prefix="Credential status" />
          <Text>{res.explanation}</Text>
          <Text variant="caption" muted>Register: {res.register_name} · checked {fmtDateTime(res.checked_at)}</Text>
          {res.matches.map((m, i) => (
            <Card key={i} tint>
              <Text variant="label">{m.name}</Text>
              <Text variant="small">{[m.registration_number, m.specialty, m.status_text].filter(Boolean).join(" · ")}</Text>
            </Card>
          ))}
          {res.register_url ? <Button title="Open official register" variant="secondary" icon="open-outline" onPress={() => { void Linking.openURL(res.register_url!); }} /> : null}
        </Card>
      )}
      <Notice tone="warn">{res?.caveat ?? CAVEAT}</Notice>
      <Button title="Request a correction or removal" variant="ghost" icon="create-outline" onPress={() => router.push({ pathname: "/data-request", params: { name: f.name } })} />
    </Screen>
  );
}
