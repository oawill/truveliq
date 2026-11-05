import React, { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import type { AdverseEventResponse, AdverseSeverity } from "@truvexa/shared";
import { Button, Card, Chip, Icon, Input, Notice, Screen, Section, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { SEVERITY_LABEL } from "../../src/lib/community";
import { errMsg } from "../../src/lib/format";
import { colors } from "../../src/theme";

export default function Safety() {
  const { api } = useAuth();
  const [f, setF] = useState({ supplement_name: "", description: "", country: "US" });
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const [severity, setSeverity] = useState<AdverseSeverity | null>(null);
  const [clin, setClin] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<AdverseEventResponse | null>(null);
  const urgent = severity === "serious" || severity === "life_threatening";

  async function submit() {
    if (!f.supplement_name.trim()) return setError("Enter the supplement name.");
    if (f.description.trim().length < 10) return setError("Describe what happened.");
    if (!severity) return setError("Choose a severity.");
    if (!/^[A-Za-z]{2}$/.test(f.country.trim())) return setError("Enter a 2-letter country code, such as US or GB.");
    setBusy(true); setError(null);
    try {
      setRes(await api.reportAdverseEvent({ supplement_name: f.supplement_name.trim(), description: f.description.trim(), severity, country: f.country.trim().toUpperCase(), ...(clin != null ? { seen_clinician: clin } : {}) }));
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Screen keyboard>
      <Notice tone="error" icon="medkit">If you or someone else may be having a serious reaction, get urgent medical help now. Contact your local emergency number. Do not wait for this app.</Notice>
      <Section title="Report a bad reaction">
        <Input label="Supplement name" value={f.supplement_name} onChangeText={set("supplement_name")} />
        <Input label="What happened?" value={f.description} onChangeText={set("description")} multiline hint="Please don't include names or your medication list." />
        <Text variant="label">Severity</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(Object.keys(SEVERITY_LABEL) as AdverseSeverity[]).map((s) => <Chip key={s} label={SEVERITY_LABEL[s]} selected={severity === s} onPress={() => setSeverity(s)} />)}
        </View>
        {urgent && <Notice tone="error" icon="alert-circle">This sounds serious. Seek urgent medical help now: call your local emergency number or go to the nearest emergency department.</Notice>}
        <Input label="Country code" value={f.country} onChangeText={set("country")} maxLength={2} autoCapitalize="characters" hint="Used to show the right official reporting links." />
        <Text variant="label">Have you seen a clinician about it? (optional)</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip label="Yes" selected={clin === true} onPress={() => setClin(true)} />
          <Chip label="No" selected={clin === false} onPress={() => setClin(false)} />
        </View>
        {error && <Notice tone="error">{error}</Notice>}
        <Button title="Submit report" onPress={submit} loading={busy} />
      </Section>
      {res && (
        <Card tint>
          <Text variant="heading">Report received</Text>
          <Notice tone="error" icon="medkit">{res.guidance.emergency_note}</Notice>
          <Text variant="label">Official reporting options</Text>
          {res.guidance.reporting_options.length === 0 && <Text variant="small" muted>No official reporting links are listed for this country. Ask your clinician or pharmacist where to report.</Text>}
          {res.guidance.reporting_options.map((o) => (
            <Pressable key={o.url} accessibilityRole="link" accessibilityLabel={`${o.name}. Opens in browser.`} onPress={() => { void Linking.openURL(o.url); }} style={{ minHeight: 44, justifyContent: "center", gap: 2 }}>
              <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><Icon name="open-outline" color={colors.tealDark} /><Text variant="small" color={colors.tealDark} style={{ textDecorationLine: "underline", fontWeight: "600", flex: 1 }}>{o.name}</Text></View>
              {o.note ? <Text variant="caption" muted>{o.note}</Text> : null}
            </Pressable>
          ))}
          <Notice>{res.guidance.disclaimer}</Notice>
          <Text variant="caption" muted>This is a community report, not an official regulatory report, and Truveliq does not infer that the supplement caused the reaction.</Text>
        </Card>
      )}
      <Section title="Research literacy">
        <Card>
          <Text variant="small">A testimonial is not evidence. Personal stories can be sincere and still not show that a supplement caused the result.</Text>
          <Text variant="small">People who share stories are self-selected, so they are not a representative group. Many things change at once: other treatments, diet, placebo effects, and conditions that improve on their own.</Text>
          <Text variant="small">Good evidence usually comes from well-designed human studies, ideally randomized and repeated. Evidence about an ingredient may not apply to a specific brand, dose, or formulation.</Text>
        </Card>
      </Section>
    </Screen>
  );
}
