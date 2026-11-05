import React from "react";
import { Linking, Pressable, View } from "react-native";
import {
  CLASSIFICATION_LABEL, HARM_LABEL, type ClaimAssessment, type EvidenceCitation,
} from "@truvexa/shared";
import { Badge, Bullets, Card, Icon, Notice, Section, Text } from "./index";
import { CLASSIFICATION_STYLE, HARM_STYLE, colors, spacing } from "../theme";
import { fmtTimestamp } from "../lib/format";
import { FollowButton } from "./Watch";

export function HarmIndicator({ level, rationale }: { level: ClaimAssessment["harm_level"]; rationale: string }) {
  const s = HARM_STYLE[level];
  return (
    <View style={{ gap: 6, padding: spacing.md, borderRadius: 12, backgroundColor: s.bg, borderWidth: 1, borderColor: s.border }}
      accessible accessibilityLabel={`Potential harm, assessed separately from accuracy: ${HARM_LABEL[level]}. ${rationale}`}>
      <Text variant="caption" color={s.fg} style={{ textTransform: "uppercase", letterSpacing: 0.6, fontWeight: "700" }}>Potential harm (separate from accuracy)</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name={s.icon} color={s.fg} size={22} />
        <Text variant="label" color={s.fg} style={{ flex: 1 }}>{HARM_LABEL[level]}</Text>
        <View style={{ flexDirection: "row", gap: 3 }}>
          {[1, 2, 3, 4].map((i) => (
            <View key={i} style={{ width: 14, height: 8, borderRadius: 2, backgroundColor: i <= s.level ? s.fg : "transparent", borderWidth: 1.5, borderColor: s.fg }} />
          ))}
        </View>
      </View>
      {rationale ? <Text variant="small">{rationale}</Text> : null}
    </View>
  );
}

export function CitationLink({ c }: { c: EvidenceCitation }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Source: ${c.title}${c.verified_retrieved ? ", retrieved from source" : ", not verified as retrieved"}. Opens in browser.`}
      onPress={() => { void Linking.openURL(c.url); }}
      style={{ minHeight: 44, paddingVertical: 6, gap: 2, justifyContent: "center" }}
    >
      <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
        <Icon name={c.verified_retrieved ? "checkmark-done" : "alert-circle-outline"} color={c.verified_retrieved ? colors.tealDark : colors.warn} size={18} />
        <Text variant="small" color={colors.tealDark} style={{ flex: 1, textDecorationLine: "underline", fontWeight: "600" }}>{c.title}</Text>
      </View>
      <Text variant="caption" muted style={{ marginLeft: 24 }}>
        {[c.source.toUpperCase(), c.study_type, c.population !== "unknown" ? c.population : null, c.sample_size ? `n=${c.sample_size}` : null, c.verified_retrieved ? "retrieved" : "not verified as retrieved"].filter(Boolean).join(" · ")}
      </Text>
    </Pressable>
  );
}

export function ClaimCard({ claim, citations, analysisId }: { claim: ClaimAssessment; citations: EvidenceCitation[]; analysisId?: string }) {
  const style = CLASSIFICATION_STYLE[claim.classification];
  const refs = claim.citation_ids.map((id) => citations.find((c) => c.id === id)).filter((c): c is EvidenceCitation => !!c);
  const ts = fmtTimestamp(claim.timestamp_seconds);
  return (
    <Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <Badge label={CLASSIFICATION_LABEL[claim.classification]} treatment={style} prefix="Evidence classification" />
        {claim.review_status === "corrected" && (
          <Badge label="Corrected by reviewer" treatment={{ icon: "create", fg: "#1F4E8C", bg: "#E6EFFA", border: "#9DBBE3" }} />
        )}
        {claim.review_status === "retracted" && (
          <Badge label="Retracted by reviewer" treatment={{ icon: "ban", fg: "#8E1212", bg: "#FDE8E8", border: "#EE9A9A" }} />
        )}
        {claim.review_status === "reviewed" && (
          <Badge label="Human reviewed" treatment={{ icon: "person-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" }} />
        )}
      </View>
      <View style={{ borderLeftWidth: 3, borderLeftColor: colors.teal, paddingLeft: 12, gap: 4 }}>
        <Text variant="caption" muted>Original wording{ts ? ` · at ${ts}` : ""}{claim.speaker ? ` · ${claim.speaker}` : ""}</Text>
        <Text style={{ fontStyle: "italic" }}>{"“"}{claim.claim_text}{"”"}</Text>
      </View>
      <HarmIndicator level={claim.harm_level} rationale={claim.harm_rationale} />
      <Text>{claim.explanation}</Text>
      <View accessible accessibilityLabel={`Confidence ${claim.confidence}. ${claim.uncertainty_explanation}`} style={{ gap: 2 }}>
        <Text variant="label">Confidence in this assessment: {claim.confidence}</Text>
        <Text variant="small" muted>{claim.uncertainty_explanation}</Text>
      </View>
      {claim.reviewer_note ? <Notice icon="person-circle">{`Reviewer note: ${claim.reviewer_note}`}</Notice> : null}
      {claim.verified_facts.length > 0 && <Section title="Backed by retrieved sources"><Bullets items={claim.verified_facts} /></Section>}
      {claim.assumptions.length > 0 && <Section title="Assumptions (not backed by a retrieved source)"><Bullets items={claim.assumptions} /></Section>}
      {claim.missing_context.length > 0 && <Section title="Missing context"><Bullets items={claim.missing_context} /></Section>}
      {claim.questions_for_clinician.length > 0 && <Section title="Questions for your clinician"><Bullets items={claim.questions_for_clinician} /></Section>}
      {analysisId ? <FollowButton request={{ target_type: "analyzed_claim", analysis_id: analysisId, claim_id: claim.id }} label="Follow this claim" unfollowLabel="Following this claim (tap to unfollow)" /> : null}
      <Section title="Sources">
        {refs.length ? refs.map((c) => <CitationLink key={c.id} c={c} />) : <Text variant="small" muted>No retrieved sources are linked to this claim.</Text>}
      </Section>
    </Card>
  );
}

export function AiLabel() {
  return (
    <View accessible accessibilityLabel="AI-generated analysis" style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.tint, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 }}>
      <Icon name="sparkles" color={colors.tealDark} size={16} />
      <Text variant="caption" color={colors.tealDark} style={{ fontWeight: "700" }}>AI-generated analysis</Text>
    </View>
  );
}
