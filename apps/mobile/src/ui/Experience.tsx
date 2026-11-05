import React, { useState } from "react";
import { View } from "react-native";
import type { EvidenceCitation, Experience } from "@truvexa/shared";
import { Badge, Button, Card, Chip, Notice, Text } from "./index";
import { CitationLink } from "./ClaimCard";
import { DISCLOSURE_LABEL, DURATION_LABEL, OUTCOME_LABEL, REPORT_REASONS, STRENGTH_LABEL, STRENGTH_STYLE } from "../lib/community";
import { fmtDate, errMsg } from "../lib/format";
import { useAuth } from "../lib/auth";
import { colors } from "../theme";

function ReportForm({ id, onDone }: { id: string; onDone: () => void }) {
  const { api } = useAuth();
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number][0] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  async function send() {
    if (!reason) return setMsg({ tone: "error", text: "Choose a reason." });
    setBusy(true);
    try { await api.reportExperience(id, { reason }); setMsg({ tone: "info", text: "Thank you. A moderator will review this story." }); setTimeout(onDone, 1500); }
    catch (e) { setMsg({ tone: "error", text: errMsg(e) }); } finally { setBusy(false); }
  }
  return (
    <View style={{ gap: 8 }}>
      <Text variant="label">Why are you reporting this story?</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {REPORT_REASONS.map(([k, l]) => <Chip key={k} label={l} selected={reason === k} onPress={() => setReason(k)} />)}
      </View>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Button title="Send report" onPress={send} loading={busy} />
    </View>
  );
}

export function ExperienceCard({ exp, citations = [] }: { exp: Experience; citations?: EvidenceCitation[] }) {
  const [reporting, setReporting] = useState(false);
  const note = exp.evidence_note;
  const refs = note ? note.citation_ids.map((id) => citations.find((c) => c.id === id)).filter((c): c is EvidenceCitation => !!c) : [];
  return (
    <Card>
      <Notice icon="chatbubble-ellipses">{exp.testimonial_notice}</Notice>
      <Text variant="heading">{exp.supplement_name}{exp.product_name ? ` (${exp.product_name})` : ""}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Badge label={OUTCOME_LABEL[exp.outcome]} treatment={{ icon: "person", fg: colors.navy, bg: colors.surface, border: colors.border }} prefix="Self-reported outcome" />
        {exp.disclosure.type !== "none" && (
          <Badge label={`Disclosure: ${DISCLOSURE_LABEL[exp.disclosure.type]}`} treatment={{ icon: "megaphone", fg: "#8A4300", bg: "#FFEDDA", border: "#F2B982" }} />
        )}
      </View>
      <Text variant="caption" muted>{exp.author_display} · {fmtDate(exp.created_at)} · Used {DURATION_LABEL[exp.duration]} · For: {exp.reason_for_use}</Text>
      <Text>{exp.description}</Text>
      {exp.dosage || exp.frequency ? <Text variant="small" muted>Reported use: {[exp.dosage, exp.frequency].filter(Boolean).join(", ")}</Text> : null}
      {exp.side_effects ? <Text variant="small">Reported side effects: {exp.side_effects}</Text> : null}
      {exp.other_changes ? <Text variant="small" muted>Other changes reported: {exp.other_changes}</Text> : null}
      {note && (
        <Card tint>
          <Text variant="label">What research says (separate from this story)</Text>
          {note.strength ? <Badge label={STRENGTH_LABEL[note.strength]} treatment={STRENGTH_STYLE[note.strength]} /> : <Text variant="small" muted>No evidence rating available yet.</Text>}
          <Text variant="small">{note.summary}</Text>
          {note.ingredient_level_only && <Text variant="caption" muted>This evidence is for the ingredient, not this specific brand or product.</Text>}
          {refs.map((c) => <CitationLink key={c.id} c={c} />)}
        </Card>
      )}
      {reporting ? <ReportForm id={exp.id} onDone={() => setReporting(false)} /> : (
        <Button title="Report this story" variant="ghost" icon="flag-outline" onPress={() => setReporting(true)} />
      )}
    </Card>
  );
}
