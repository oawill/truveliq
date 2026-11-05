import React, { useState } from "react";
import { Logo, Button, Input, Notice, Screen, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { errMsg } from "../../src/lib/format";

export default function Forgot() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    setError(null);
    if (!email.includes("@")) return setError("Enter a valid email address.");
    setBusy(true);
    try { await resetPassword(email); setSent(true); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <Screen keyboard>
      <Logo size={36} />
      <Text variant="title">Reset your password</Text>
      <Text muted>Enter your account email and we will send a reset link.</Text>
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      {sent && <Notice>If an account exists for that email, a reset link is on its way.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Button title="Send reset link" onPress={submit} loading={busy} />
    </Screen>
  );
}
