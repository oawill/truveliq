import React, { useState } from "react";
import { View } from "react-native";
import type { ClaimAssessment, FollowRequest, FollowTargetType, SupplementSummary, WatchSubscription } from "@truvexa/shared";
import { Button, Card, Chip, Input, Loading, Notice, Screen, Section, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { useSubscriptions } from "../../src/lib/subscriptions";
import { errMsg, fmtDate } from "../../src/lib/format";

const TYPE_LABEL: Record<FollowTargetType, string> = { ingredient: "Ingredient", product: "Product", benefit_claim: "Benefit", analyzed_claim: "Analyzed claim" };
const PAGE = 15;

function AddFollow() {
  const { api } = useAuth();
  const { follow } = useSubscriptions();
  const [mode, setMode] = useState<"supplement" | "benefit" | "history">("supplement");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SupplementSummary[] | null>(null);
  const [type, setType] = useState<"ingredient" | "product">("ingredient");
  const [benefit, setBenefit] = useState("");
  const [claims, setClaims] = useState<{ analysisId: string; claim: ClaimAssessment }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  async function run(fn: () => Promise<void>) { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ tone: "error", text: errMsg(e) }); } finally { setBusy(false); } }
  const add = (r: FollowRequest, name: string) => run(async () => { await follow(r); setMsg({ tone: "info", text: `Now following ${name}.` }); });

  const search = () => run(async () => setResults((await api.listSupplements(q.trim() || undefined)).items));
  const loadHistory = () => run(async () => {
    const jobs = (await api.listAnalyses()).items.filter((j) => j.status === "completed").slice(0, 5);
    const reports = await Promise.all(jobs.map((j) => api.getReport(j.id).catch(() => null)));
    setClaims(reports.flatMap((r) => (r ? r.claims.map((claim) => ({ analysisId: r.id, claim })) : [])));
  });

  return (
    <Card tint>
      <Text variant="heading">Follow something new</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="Supplement" selected={mode === "supplement"} onPress={() => setMode("supplement")} />
        <Chip label="Benefit claim" selected={mode === "benefit"} onPress={() => setMode("benefit")} />
        <Chip label="From my history" selected={mode === "history"} onPress={() => { setMode("history"); if (!claims) void loadHistory(); }} />
      </View>
      {mode === "supplement" && (
        <>
          <Input label="Search the supplement directory" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={search} autoCapitalize="none" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="As ingredient" selected={type === "ingredient"} onPress={() => setType("ingredient")} />
            <Chip label="As product" selected={type === "product"} onPress={() => setType("product")} />
          </View>
          <Button title="Search" icon="search" onPress={search} loading={busy} />
          {results && results.length === 0 && <Text variant="small" muted>No supplements matched.</Text>}
          {results?.map((s) => <Button key={s.slug} title={`Follow ${s.name}`} variant="secondary" icon="add" onPress={() => add({ target_type: type, supplement_slug: s.slug }, s.name)} />)}
        </>
      )}
      {mode === "benefit" && (
        <>
          <Input label="Benefit or claim to follow" value={benefit} onChangeText={setBenefit} placeholder="e.g. sleep quality" />
          <Button title="Follow this benefit" icon="add" onPress={() => (benefit.trim() ? add({ target_type: "benefit_claim", benefit: benefit.trim() }, benefit.trim()) : setMsg({ tone: "error", text: "Enter a benefit to follow." }))} loading={busy} />
        </>
      )}
      {mode === "history" && (
        <>
          {busy && !claims && <Loading />}
          {claims && claims.length === 0 && <Text variant="small" muted>No analyzed claims in your recent completed analyses.</Text>}
          {claims?.map(({ analysisId, claim }) => (
            <Card key={`${analysisId}-${claim.id}`}>
              <Text variant="small" numberOfLines={3}>{"“"}{claim.claim_text}{"”"}</Text>
              <Button title="Follow this claim" variant="secondary" icon="add" onPress={() => add({ target_type: "analyzed_claim", analysis_id: analysisId, claim_id: claim.id }, "this claim")} />
            </Card>
          ))}
        </>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </Card>
  );
}

export default function Following() {
  const { subs, loading, error, reload, unfollow } = useSubscriptions();
  const [q, setQ] = useState("");
  const [type, setType] = useState<FollowTargetType | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [err, setErr] = useState<string | null>(null);
  const filtered = subs.filter((s: WatchSubscription) => (!type || s.target_type === type) && (!q.trim() || s.label.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <Screen keyboard>
      <AddFollow />
      <Section title={`Following (${subs.length})`}>
        <Input label="Search what I follow" value={q} onChangeText={(t) => { setQ(t); setShown(PAGE); }} autoCapitalize="none" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip label="All" selected={!type} onPress={() => setType(null)} />
          {(Object.keys(TYPE_LABEL) as FollowTargetType[]).map((t) => <Chip key={t} label={TYPE_LABEL[t]} selected={type === t} onPress={() => setType(t)} />)}
        </View>
        {(error || err) && <Notice tone="error">{error ?? err}</Notice>}
        {loading && <Loading />}
        {!loading && !error && filtered.length === 0 && <Text muted center>{subs.length === 0 ? "You aren't following anything yet." : "Nothing matches that filter."}</Text>}
        {filtered.slice(0, shown).map((s) => (
          <Card key={s.id}>
            <Text variant="label">{s.label}</Text>
            <Text variant="caption" muted>{TYPE_LABEL[s.target_type]} · followed {fmtDate(s.created_at)} · last checked {s.last_checked_at ? fmtDate(s.last_checked_at) : "not yet"} · {s.new_update_count} new {s.new_update_count === 1 ? "update" : "updates"}</Text>
            <Button title="Unfollow" variant="secondary" icon="notifications-off-outline" onPress={async () => { setErr(null); try { await unfollow(s.id); } catch (e) { setErr(errMsg(e)); } }} />
          </Card>
        ))}
        {filtered.length > shown && <Button title="Show more" variant="secondary" onPress={() => setShown((n) => n + PAGE)} />}
        {error && <Button title="Retry" variant="ghost" onPress={reload} />}
      </Section>
    </Screen>
  );
}
