import React, { useCallback, useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { SafetyAlert } from "@truvexa/shared";
import { Button, Loading, Notice, Screen } from "../../../src/ui";
import { AlertCard } from "../../../src/ui/Watch";
import { useAuth } from "../../../src/lib/auth";
import { errMsg } from "../../../src/lib/format";

export default function AlertDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useAuth();
  const router = useRouter();
  const [a, setA] = useState<SafetyAlert | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { setError(null); try { setA(await api.getSafetyAlert(id)); } catch (e) { setError(errMsg(e)); } }, [api, id]);
  useEffect(() => { void load(); }, [load]);
  if (!a) return <Screen>{error ? <><Notice tone="error">{error}</Notice><Button title="Retry" onPress={load} /></> : <Loading />}</Screen>;
  return (
    <Screen>
      <AlertCard alert={a} detail />
      {a.matched_supplement_slugs.map((s) => <Button key={s} title={`View supplement: ${s}`} variant="secondary" onPress={() => router.push(`/supplements/${s}`)} />)}
      <Notice>Truveliq reports what official authorities published. It does not confirm whether the product you own is affected.</Notice>
    </Screen>
  );
}
