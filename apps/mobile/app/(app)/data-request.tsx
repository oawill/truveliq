import React, { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { PersonalDataRequest } from "@truvexa/shared";
import { Button, Chip, Input, Notice, Screen, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { errMsg } from "../../src/lib/format";

export default function DataRequest() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  const { api, email } = useAuth();
  const router = useRouter();
  const [kind, setKind] = useState<PersonalDataRequest["kind"]>("correction");
  const [subject, setSubject] = useState(name ?? "");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState(email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  async function submit() {
    if (!subject.trim()) return setError("Enter the name this request is about.");
    if (details.trim().length < 10) return setError("Please add some detail.");
    if (!contact.includes("@")) return setError("Enter a contact email so we can reply.");
    setBusy(true); setError(null);
    try { await api.submitPersonalDataRequest({ kind, subject_name: subject.trim(), details: details.trim(), contact_email: contact.trim() }); setSent(true); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  if (sent) return (<Screen><Notice>Your request was received and will be reviewed by a person. We will reply by email.</Notice><Button title="Done" onPress={() => router.back()} /></Screen>);
  return (
    <Screen keyboard>
      <Text muted>If a Truveliq result about you is wrong, unfair, or should be removed, tell us. A human reviews every request.</Text>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Chip label="Correction" selected={kind === "correction"} onPress={() => setKind("correction")} />
        <Chip label="Removal" selected={kind === "removal"} onPress={() => setKind("removal")} />
        <Chip label="Dispute" selected={kind === "dispute"} onPress={() => setKind("dispute")} />
      </View>
      <Input label="Name concerned" value={subject} onChangeText={setSubject} />
      <Input label="Details" value={details} onChangeText={setDetails} multiline />
      <Input label="Contact email" value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" error={error} />
      <Button title="Submit request" onPress={submit} loading={busy} />
    </Screen>
  );
}
