import React, { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { AssessmentVersion, DurationBucket, SupplementProfile } from "@truvexa/shared";
import { FollowButton } from "../../../src/ui/Watch";
import { Badge, Bullets, Button, Card, Loading, Notice, Screen, Section, Text } from "../../../src/ui";
import { CitationLink } from "../../../src/ui/ClaimCard";
import { useAuth } from "../../../src/lib/auth";
import { DURATION_LABEL, DURATION_ORDER, STRENGTH_LABEL, STRENGTH_STYLE } from "../../../src/lib/community";
import { errMsg, fmtDate } from "../../../src/lib/format";
import { colors } from "../../../src/theme";

function Stat({ label, n }: { label: string; n: number }) {
  return <View style={{ minWidth: 90 }} accessible accessibilityLabel={`${label}: ${n}`}><Text variant="title">{n}</Text><Text variant="caption" muted>{label}</Text></View>;
}

export default function SupplementDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { api } = useAuth();
  const router = useRouter();
  const [p, setP] = useState<SupplementProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AssessmentVersion[] | null>(null);
  const [histError, setHistError] = useState<string | null>(null);
  const load = useCallback(async () => { setError(null); try { setP(await api.getSupplement(slug)); } catch (e) { setError(errMsg(e)); } }, [api, slug]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { api.assessmentHistory(slug).then(setHistory).catch((e) => setHistError(errMsg(e))); }, [api, slug]);

  if (!p) return <Screen>{error ? <><Notice tone="error">{error}</Notice><Button title="Retry" onPress={load} /></> : <Loading />}</Screen>;
  const c = p.community;
  const noReview = p.last_evidence_review == null || p.review_status === "none";
  const maxDur = Math.max(1, ...DURATION_ORDER.map((k) => c.by_duration[k] ?? 0));
  return (
    <Screen>
      <Text variant="title" accessibilityRole="header">{p.name}</Text>
      {p.aliases.length > 0 && <Text variant="small" muted>Also known as: {p.aliases.join(", ")}</Text>}
      {p.review_status !== "human_reviewed" && (
        <Notice icon="sparkles">AI-generated, not independently clinically verified.</Notice>
      )}
      {noReview ? <Notice tone="warn">Evidence review not yet run for this supplement. There is no research summary to show yet, and nothing below should be read as evidence it works or is safe.</Notice>
        : <Text variant="caption" muted>Last evidence review: {fmtDate(p.last_evidence_review)}</Text>}

      <Section title="Evidence Watch">
        <FollowButton request={{ target_type: "ingredient", supplement_slug: p.slug }} label="Follow as ingredient" unfollowLabel="Following as ingredient (tap to unfollow)" />
        <FollowButton request={{ target_type: "product", supplement_slug: p.slug }} label="Follow as product" unfollowLabel="Following as product (tap to unfollow)" />
      </Section>

      {p.ingredients.length > 0 && <Section title="Ingredients"><Bullets items={p.ingredients} /></Section>}
      {p.common_products.length > 0 && (
        <Section title="Common products">
          <Bullets items={p.common_products} />
          <Text variant="caption" muted>Brands, doses and formulations are not interchangeable. Evidence about an ingredient does not automatically apply to a specific product.</Text>
        </Section>
      )}
      {p.typical_marketed_uses.length > 0 && <Section title="Typical marketed uses"><Bullets items={p.typical_marketed_uses} /><Text variant="caption" muted>Marketed uses are what is advertised, not what is proven.</Text></Section>}

      <Section title="Evidence by outcome">
        {p.evidence_by_outcome.length === 0 ? <Text variant="small" muted>{noReview ? "No evidence review yet." : "No outcome-level evidence was recorded."}</Text>
          : p.evidence_by_outcome.map((o, i) => {
            const refs = o.citation_ids.map((id) => p.citations.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x);
            return (
              <Card key={i}>
                <Text variant="label">{o.outcome}</Text>
                <Badge label={STRENGTH_LABEL[o.strength]} treatment={STRENGTH_STYLE[o.strength]} prefix="Research evidence strength" />
                <Text variant="small">{o.summary}</Text>
                {o.applicability_note ? <Text variant="caption" muted>Applicability: {o.applicability_note}</Text> : null}
                <FollowButton request={{ target_type: "benefit_claim", benefit: o.outcome, supplement_slug: p.slug }} label="Follow this benefit" unfollowLabel="Following this benefit (tap to unfollow)" />
                {refs.map((r) => <CitationLink key={r.id} c={r} />)}
              </Card>
            );
          })}
      </Section>

      <Section title="Assessment history">
        {histError ? <Notice tone="warn">{histError}</Notice> : !history ? <Loading /> : history.length === 0
          ? <Text variant="small" muted>No published assessment versions yet. Assessments change only after a human reviewer approves an update.</Text>
          : history.map((h) => (
            <Card key={h.id}>
              <Text variant="label">{h.outcome} · version {h.version}</Text>
              <Badge label={STRENGTH_LABEL[h.strength]} treatment={STRENGTH_STYLE[h.strength]} />
              <Text variant="small">{h.summary}</Text>
              <Text variant="caption" muted>{h.status} · {h.approved_at ? `approved ${fmtDate(h.approved_at)}` : `created ${fmtDate(h.created_at)}`} · drafted by {h.created_by === "ai" ? "AI" : "a reviewer"}</Text>
              {h.reviewer_note ? <Text variant="caption" muted>Reviewer note: {h.reviewer_note}</Text> : null}
            </Card>
          ))}
      </Section>

      {p.safety_concerns.length > 0 && <Section title="Safety concerns"><Bullets items={p.safety_concerns} /></Section>}
      {p.medication_interactions.length > 0 && (
        <Section title="Medication interaction cautions">
          <Bullets items={p.medication_interactions} />
          <Text variant="caption" muted>Cautions only. Talk to a pharmacist or doctor before combining; never stop a prescribed medicine on your own.</Text>
        </Section>
      )}
      {p.regulatory_warnings.length > 0 && <Section title="Regulatory warnings"><Bullets items={p.regulatory_warnings} /></Section>}

      <Section title="What people report">
        {c.total === 0 ? <Text variant="small" muted>No published community experiences yet.</Text> : (
          <Card>
            <Text variant="caption" muted>Published experiences: {c.total}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
              <Stat label="Improved" n={c.improved} /><Stat label="No change" n={c.no_change} />
              <Stat label="Worsened" n={c.worsened} /><Stat label="Unsure" n={c.unsure} />
              <Stat label="Side effects" n={c.with_side_effects} />
            </View>
            {c.small_sample && <Text variant="caption" muted>Small sample: shown as counts only, not percentages.</Text>}
            <Text variant="label">Time used (number of stories)</Text>
            {DURATION_ORDER.map((k: DurationBucket) => {
              const n = c.by_duration[k] ?? 0;
              return (
                <View key={k} accessible accessibilityLabel={`${DURATION_LABEL[k]}: ${n} ${n === 1 ? "story" : "stories"}`} style={{ gap: 2 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text variant="caption">{DURATION_LABEL[k]}</Text><Text variant="caption">{n}</Text></View>
                  <View style={{ height: 10, backgroundColor: colors.tint, borderRadius: 5 }}><View style={{ height: 10, width: `${(n / maxDur) * 100}%`, backgroundColor: colors.teal, borderRadius: 5 }} /></View>
                </View>
              );
            })}
          </Card>
        )}
        <Notice tone="warn">{c.caveat || "These are self-selected personal reports, not clinical success rates."}</Notice>
        <Button title="Read community experiences" variant="secondary" icon="people" onPress={() => router.push({ pathname: "/feed", params: { slug: p.slug, name: p.name } })} />
        <Button title="Share your experience" variant="secondary" icon="create" onPress={() => router.push({ pathname: "/share", params: { name: p.name } })} />
      </Section>

      {p.citations.length > 0 && (
        <Section title="Sources">
          {p.citations.map((x) => (
            <View key={x.id}><CitationLink c={x} /><Text variant="caption" muted style={{ marginLeft: 24 }}>Retrieved {fmtDate(x.retrieved_at)}</Text></View>
          ))}
        </Section>
      )}
      {p.limitations.length > 0 && <Section title="Limitations"><Bullets items={p.limitations} /></Section>}
      <Notice>{p.disclaimer}</Notice>
    </Screen>
  );
}
