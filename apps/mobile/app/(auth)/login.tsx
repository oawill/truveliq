import React, { useState } from "react";
import { useRouter } from "expo-router";
import { Logo, Button, Input, Notice, Screen, Text, Card } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { errMsg } from "../../src/lib/format";
import { DEV_AUTH_ENABLED } from "../../src/lib/config";
import { colors } from "../../src/theme";

export default function Login() {
  const { signIn, devSignIn, mode } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (!password) return setError("Enter your password.");
    setBusy(true);
    try { await signIn(email, password); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  async function dev() {
    if (!email.includes("@")) return setError("Enter an email for the dev account.");
    setBusy(true);
    try { await devSignIn(email); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Screen keyboard>
      <Logo size={36} />
      <Text variant="title">Welcome back</Text>
      {mode === "unconfigured" && <Notice tone="warn">This build has no authentication configured (missing Supabase settings).</Notice>}
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      {mode === "supabase" && (
        <>
          <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
          {error && <Notice tone="error">{error}</Notice>}
          <Button title="Sign in" onPress={submit} loading={busy} />
          <Button title="Forgot password?" variant="ghost" onPress={() => router.push("/forgot")} />
          <Button title="Create an account" variant="secondary" onPress={() => router.push("/register")} />
        </>
      )}
      {DEV_AUTH_ENABLED && (
        <Card tint>
          <Text variant="label" color={colors.tealDark}>Developer sign-in (dev builds only)</Text>
          <Text variant="small" muted>Uses a local dev token against a development API. Not available in release builds.</Text>
          {error && mode !== "supabase" && <Notice tone="error">{error}</Notice>}
          <Button title="Continue as dev user" onPress={dev} loading={busy} />
        </Card>
      )}
    </Screen>
  );
}
