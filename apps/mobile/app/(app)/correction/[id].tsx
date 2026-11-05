import React, { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button, Input, Notice, Screen, Text } from "../../../src/ui";
import { useAuth } from "../../../src/lib/auth";
import { errMsg } from "../../../src/lib/format";

export default function Correction() {
  const { id, claimId } = useLocalSearchParams<{ id: string; claimId?: string }>();
  const { api, email } = useAuth();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState(email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  async function submit() {
    if (message.trim().length < 10) return setError("Please describe the problem in a sentence or more.");
    setBusy(true); setError(null);
    try {
      await api.submitCorrection(id, { target: claimId ? "claim" : "report", ...(claimId ? { claim_id: claimId } : {}), message: message.trim(), ...(contact.trim() ? { contact_email: contact.trim() } : {}) });
      setSent(true);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  if (sent) return (
    <Screen>
      <Notice>Thank you. A human reviewer will look at your report. We may contact you if we need more detail.</Notice>
      <Button title="Done" onPress={() => router.back()} />
    </Screen>
  );
  return (
    <Screen keyboard>
      <Text muted>Tell us what is inaccurate, missing, or unfair in this report. A human reviews every correction request.</Text>
      <Input label="What should be corrected?" value={message} onChangeText={setMessage} multiline error={error} />
      <Input label="Contact email (optional)" value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" />
      <Button title="Submit correction" onPress={submit} loading={busy} />
    </Screen>
  );
}
