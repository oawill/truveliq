import React, { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import type { Experience, ExperienceOutcome, SupplementSummary } from "@truvexa/shared";
import { Button, Chip, Loading, Notice, Screen, Text } from "../../src/ui";
import { ExperienceCard } from "../../src/ui/Experience";
import { useAuth } from "../../src/lib/auth";
import { OUTCOME_LABEL } from "../../src/lib/community";
import { errMsg } from "../../src/lib/format";

export default function Feed() {
  const params = useLocalSearchParams<{ slug?: string; name?: string }>();
  const { api } = useAuth();
  const [slug, setSlug] = useState<string | null>(params.slug ?? null);
  const [slugName, setSlugName] = useState<string | null>(params.name ?? null);
  const [outcome, setOutcome] = useState<ExperienceOutcome | null>(null);
  const [items, setItems] = useState<Experience[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<SupplementSummary[] | null>(null);

  const load = useCallback(async (more: string | null, s: string | null, o: ExperienceOutcome | null, prev: Experience[]) => {
    setLoading(true); setError(null);
    try {
      const p = s ? await api.listSupplementExperiences(s, o ?? undefined, more ?? undefined) : await api.listCommunityFeed(more ?? undefined);
      setItems(more ? [...prev, ...p.items] : p.items); setCursor(p.next_cursor);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [api]);
  useEffect(() => { void load(null, slug, outcome, []); }, [load, slug, outcome]);

  async function openPicker() {
    try { setPicker((await api.listSupplements()).items); } catch (e) { setError(errMsg(e)); }
  }
  // The general feed has no server-side outcome filter, so filter what was loaded.
  const shown = !slug && outcome ? items.filter((i) => i.outcome === outcome) : items;

  return (
    <Screen>
      <Notice icon="chatbubble-ellipses">These are personal stories, not evidence. They are self-selected, unverified, and may be affected by other factors.</Notice>
      <View style={{ gap: 8 }}>
        <Text variant="label">Supplement</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip label="All supplements" selected={!slug} onPress={() => { setSlug(null); setSlugName(null); }} />
          {slug && <Chip label={slugName ?? slug} selected onPress={() => undefined} />}
          <Chip label="Choose..." selected={false} onPress={openPicker} />
        </View>
        {picker && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {picker.length === 0 && <Text variant="small" muted>No supplements listed yet.</Text>}
            {picker.map((s) => <Chip key={s.slug} label={s.name} selected={slug === s.slug} onPress={() => { setSlug(s.slug); setSlugName(s.name); setPicker(null); }} />)}
          </View>
        )}
        <Text variant="label">Reported outcome</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip label="Any" selected={!outcome} onPress={() => setOutcome(null)} />
          {(Object.keys(OUTCOME_LABEL) as ExperienceOutcome[]).map((o) => <Chip key={o} label={OUTCOME_LABEL[o]} selected={outcome === o} onPress={() => setOutcome(o)} />)}
        </View>
      </View>
      {error && <Notice tone="error">{error}</Notice>}
      {shown.map((e) => <ExperienceCard key={e.id} exp={e} />)}
      {loading && <Loading />}
      {!loading && !error && shown.length === 0 && <Text muted center>No published experiences match yet.</Text>}
      {!loading && cursor && <Button title="Load more" variant="secondary" onPress={() => load(cursor, slug, outcome, items)} />}
    </Screen>
  );
}
