import React, { useCallback, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import type { ChangeType, MonitoredSource } from "@truvexa/shared";
import { Button, Chip, Input, Loading, Notice, Screen, Text } from "../../src/ui";
import { UpdateCard } from "../../src/ui/Watch";
import { useAuth } from "../../src/lib/auth";
import { usePaged } from "../../src/lib/usePaged";
import { CHANGE_LABEL, NEUTRAL_UPDATE_NOTE, SOURCE_LABEL } from "../../src/lib/watch";

export default function Updates() {
  const { highlight } = useLocalSearchParams<{ highlight?: string }>();
  const { api } = useAuth();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [source, setSource] = useState<MonitoredSource | null>(null);
  const [change, setChange] = useState<ChangeType | null>(null);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [followedOnly, setFollowedOnly] = useState(false);
  const fetchPage = useCallback((c?: string) => api.listResearchUpdates({ q: term || undefined, source: source ?? undefined, change_type: change ?? undefined, sort, followed_only: followedOnly || undefined, cursor: c }), [api, term, source, change, sort, followedOnly]);
  const list = usePaged(fetchPage);
  return (
    <Screen keyboard>
      <Notice>{NEUTRAL_UPDATE_NOTE}</Notice>
      <Input label="Search research updates" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={() => setTerm(q.trim())} autoCapitalize="none" />
      <Button title="Search" icon="search" onPress={() => setTerm(q.trim())} />
      <Text variant="label">Source</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="All" selected={!source} onPress={() => setSource(null)} />
        {(Object.keys(SOURCE_LABEL) as MonitoredSource[]).map((s) => <Chip key={s} label={SOURCE_LABEL[s]} selected={source === s} onPress={() => setSource(s)} />)}
      </View>
      <Text variant="label">Change type</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="All" selected={!change} onPress={() => setChange(null)} />
        {(Object.keys(CHANGE_LABEL) as ChangeType[]).map((c) => <Chip key={c} label={CHANGE_LABEL[c]} selected={change === c} onPress={() => setChange(c)} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="Newest first" selected={sort === "newest"} onPress={() => setSort("newest")} />
        <Chip label="Oldest first" selected={sort === "oldest"} onPress={() => setSort("oldest")} />
        <Chip label="Only what I follow" selected={followedOnly} onPress={() => setFollowedOnly((v) => !v)} />
      </View>
      {list.error && <Notice tone="error">{list.error}</Notice>}
      {list.items.map((u) => <UpdateCard key={u.id} u={u} highlight={u.id === highlight} />)}
      {list.loading && <Loading />}
      {!list.loading && !list.error && list.items.length === 0 && <Text muted center>No research updates match yet.</Text>}
      {!list.loading && list.cursor && <Button title="Load more" variant="secondary" onPress={list.more} />}
    </Screen>
  );
}
