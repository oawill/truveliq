import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { Button, Chip, Input, Loading, Notice, Screen, Text } from "../../../src/ui";
import { AlertCard } from "../../../src/ui/Watch";
import { useAuth } from "../../../src/lib/auth";
import { usePaged } from "../../../src/lib/usePaged";

const STATUSES = ["active", "superseded", "expired", "withdrawn"] as const;
export default function Alerts() {
  const { api } = useAuth();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState<string | null>("active");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [followedOnly, setFollowedOnly] = useState(false);
  const fetchPage = useCallback((c?: string) => api.listSafetyAlerts({ q: term || undefined, status: status ?? undefined, sort, followed_only: followedOnly || undefined, cursor: c }), [api, term, status, sort, followedOnly]);
  const list = usePaged(fetchPage);
  return (
    <Screen keyboard>
      <Notice tone="warn">Alerts come from official authorities. A match to a product you follow may be uncertain; always check the official notice and your product label.</Notice>
      <Input label="Search alerts" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={() => setTerm(q.trim())} autoCapitalize="none" />
      <Button title="Search" icon="search" onPress={() => setTerm(q.trim())} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="Any status" selected={!status} onPress={() => setStatus(null)} />
        {STATUSES.map((s) => <Chip key={s} label={s} selected={status === s} onPress={() => setStatus(s)} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="Newest first" selected={sort === "newest"} onPress={() => setSort("newest")} />
        <Chip label="Oldest first" selected={sort === "oldest"} onPress={() => setSort("oldest")} />
        <Chip label="Only what I follow" selected={followedOnly} onPress={() => setFollowedOnly((v) => !v)} />
      </View>
      {list.error && <Notice tone="error">{list.error}</Notice>}
      {list.items.map((a) => <AlertCard key={a.id} alert={a} />)}
      {list.loading && <Loading />}
      {!list.loading && !list.error && list.items.length === 0 && <Text muted center>No safety alerts match.</Text>}
      {!list.loading && list.cursor && <Button title="Load more" variant="secondary" onPress={list.more} />}
    </Screen>
  );
}
