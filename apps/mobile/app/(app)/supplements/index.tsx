import React, { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import type { SupplementSummary } from "@truvexa/shared";
import { Button, Card, Input, Loading, Notice, Screen, Text } from "../../../src/ui";
import { useAuth } from "../../../src/lib/auth";
import { errMsg, fmtDate } from "../../../src/lib/format";

export default function Explore() {
  const { api } = useAuth();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [items, setItems] = useState<SupplementSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (t: string, more: string | null) => {
    setLoading(true); setError(null);
    try {
      const p = await api.listSupplements(t || undefined, more ?? undefined);
      // Server order is kept for searches (relevance); the unfiltered list is sorted alphabetically.
      const next = more ? [...items, ...p.items] : p.items;
      setItems(t ? next : [...next].sort((a, b) => a.name.localeCompare(b.name)));
      setCursor(p.next_cursor);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);
  useEffect(() => { void load(term, null); }, [load, term]);

  return (
    <Screen keyboard>
      <Input label="Search supplements" value={q} onChangeText={setQ} placeholder="Name, alias, or ingredient" returnKeyType="search" autoCapitalize="none"
        onSubmitEditing={() => setTerm(q.trim())} />
      <Button title="Search" icon="search" onPress={() => setTerm(q.trim())} />
      <Text variant="caption" muted>{term ? "Ordered by search relevance." : "Listed alphabetically. Truveliq does not rank supplements by popularity or positive reviews."}</Text>
      {error && <Notice tone="error">{error}</Notice>}
      {items.map((s) => (
        <Pressable key={s.slug} accessibilityRole="button" accessibilityLabel={`${s.name}, ${s.experience_count} published community experiences, ${s.last_evidence_review ? `evidence reviewed ${fmtDate(s.last_evidence_review)}` : "evidence review not yet run"}`}
          onPress={() => router.push(`/supplements/${s.slug}`)}>
          <Card>
            <Text variant="heading">{s.name}</Text>
            {s.aliases.length > 0 && <Text variant="small" muted>Also: {s.aliases.join(", ")}</Text>}
            <Text variant="caption" muted>{[s.category, `${s.experience_count} published experiences`, s.last_evidence_review ? `Evidence reviewed ${fmtDate(s.last_evidence_review)}` : "Evidence review not yet run"].filter(Boolean).join(" · ")}</Text>
          </Card>
        </Pressable>
      ))}
      {loading && <Loading />}
      {!loading && !error && items.length === 0 && <Text muted center>{term ? "No supplements matched your search." : "No supplements are listed yet."}</Text>}
      {!loading && cursor && <Button title="Load more" variant="secondary" onPress={() => load(term, cursor)} />}
      <View style={{ gap: 8 }}>
        <Notice>Looking at a specific product label? The supplement checker reviews a product and its claims.</Notice>
        <Button title="Open supplement checker" variant="secondary" icon="leaf" onPress={() => router.push("/supplement")} />
      </View>
    </Screen>
  );
}
