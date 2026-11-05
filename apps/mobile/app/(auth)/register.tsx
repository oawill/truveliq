import React, { useState } from "react";
import { useRouter } from "expo-router";
import { Logo, Button, Input, Notice, Screen, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { errMsg } from "../../src/lib/format";
import { DEV_AUTH_ENABLED } from "../../src/lib/config";

export default function Register() {
  const { signUp, devSignIn, mode } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    setError(null);
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Use a password of at least 8 characters.");
    setBusy(true);
    try {
      if (mode === "supabase") { const r = await signUp(email, password); if (r.needsConfirmation) setDone(true); }
      else if (DEV_AUTH_ENABLED) await devSignIn(email);
      else setError("Sign-up is not configured for this build.");
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <Screen>
        <Text variant="title">Check your email</Text>
        <Notice>We sent a confirmation link to {email}. Open it, then sign in.</Notice>
        <Button title="Go to sign in" onPress={() => router.replace("/login")} />
      </Screen>
    );
  }
  return (
    <Screen keyboard>
      <Logo size={36} />
      <Text variant="title">Create your account</Text>
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      {mode === "supabase" && <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" hint="At least 8 characters." />}
      {mode !== "supabase" && DEV_AUTH_ENABLED && <Notice tone="warn">Dev mode: no password needed. Creates a local dev user.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Button title="Create account" onPress={submit} loading={busy} />
      <Text variant="caption" muted>By creating an account you agree to the Terms and acknowledge the Privacy Policy and Medical Disclaimer (see Profile after signing in, or our website).</Text>
    </Screen>
  );
}
