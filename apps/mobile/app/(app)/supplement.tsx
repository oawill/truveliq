import React, { useState } from "react";
import { Image, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { CLASSIFICATION_LABEL, HARM_LABEL, type SupplementReport } from "@truvexa/shared";
import { Badge, Bullets, Button, Card, Input, Notice, Screen, Section, Text } from "../../src/ui";
import { AiLabel, CitationLink } from "../../src/ui/ClaimCard";
import { useAuth } from "../../src/lib/auth";
import { errMsg } from "../../src/lib/format";
import { CLASSIFICATION_STYLE } from "../../src/theme";

export default function Supplement() {
  const { api } = useAuth();
  const [f, setF] = useState({ product: "", ingredients: "", benefits: "", maker: "", url: "", meds: "" });
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const [image, setImage] = useState<{ uri: string; b64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rep, setRep] = useState<SupplementReport | null>(null);

  async function pick() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError("Photo access was not granted. You can type the ingredients instead.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.5 });
    if (!r.canceled && r.assets[0]?.base64) setImage({ uri: r.assets[0].uri, b64: r.assets[0].base64 });
  }
  async function submit() {
    if (!f.product.trim()) return setError("Enter the product name.");
    setBusy(true); setError(null); setRep(null);
    try {
      setRep(await api.checkSupplement({
        product_name: f.product.trim(),
        ...(f.ingredients.trim() ? { ingredients: f.ingredients.trim() } : {}),
        ...(f.benefits.trim() ? { claimed_benefits: f.benefits.trim() } : {}),
        ...(f.maker.trim() ? { manufacturer: f.maker.trim() } : {}),
        ...(f.url.trim() ? { product_url: f.url.trim() } : {}),
        ...(f.meds.trim() ? { medications: f.meds.trim() } : {}),
        ...(image ? { label_image_base64: image.b64 } : {}),
      }));
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <Screen keyboard>
      <Input label="Product name" value={f.product} onChangeText={set("product")} />
      <Input label="Ingredients (optional)" value={f.ingredients} onChangeText={set("ingredients")} multiline />
      <Input label="Claimed benefits (optional)" value={f.benefits} onChangeText={set("benefits")} multiline />
      <Input label="Manufacturer (optional)" value={f.maker} onChangeText={set("maker")} />
      <Input label="Product URL (optional)" value={f.url} onChangeText={set("url")} autoCapitalize="none" keyboardType="url" />
      <Button title={image ? "Change label photo" : "Add label photo (optional)"} variant="secondary" icon="camera" onPress={pick} />
      {image && <Image source={{ uri: image.uri }} accessibilityLabel="Selected label photo" style={{ width: "100%", height: 160, borderRadius: 12 }} resizeMode="contain" />}
      <Input label="Medications you take (optional)" value={f.meds} onChangeText={set("meds")} multiline hint="Used only to flag possible interactions to discuss with a pharmacist or doctor." />
      {error && <Notice tone="error">{error}</Notice>}
      <Button title="Check supplement" icon="search" onPress={submit} loading={busy} />
      {rep && (
        <View style={{ gap: 12 }}>
          <AiLabel />
          <Text variant="title">{rep.product_name}</Text>
          {rep.unsupported_cure_claims.length > 0 && <Section title="Unsupported cure claims"><Notice tone="warn"><Bullets items={rep.unsupported_cure_claims} /></Notice></Section>}
          {rep.regulatory_warnings.length > 0 && <Section title="Regulatory warnings"><Bullets items={rep.regulatory_warnings} /></Section>}
          <Section title="Ingredients">
            {rep.ingredients.map((g, i) => (
              <Card key={i}>
                <Text variant="heading">{g.ingredient}</Text>
                <Text variant="small">{g.evidence_summary}</Text>
                {g.safety_concerns.length > 0 && <><Text variant="label">Safety concerns</Text><Bullets items={g.safety_concerns} /></>}
                {g.possible_interactions.length > 0 && <><Text variant="label">Possible interactions to discuss with a pharmacist or doctor</Text><Bullets items={g.possible_interactions} /></>}
                {g.regulatory_notes.length > 0 && <><Text variant="label">Regulatory notes</Text><Bullets items={g.regulatory_notes} /></>}
              </Card>
            ))}
          </Section>
          {rep.benefit_assessments.length > 0 && (
            <Section title="Claimed benefits">
              {rep.benefit_assessments.map((b, i) => (
                <Card key={i}>
                  <Text style={{ fontStyle: "italic" }}>{"“"}{b.claim_text}{"”"}</Text>
                  <Badge label={CLASSIFICATION_LABEL[b.classification]} treatment={CLASSIFICATION_STYLE[b.classification]} prefix="Evidence classification" />
                  <Text variant="small" muted>Potential harm: {HARM_LABEL[b.harm_level]}</Text>
                  <Text variant="small">{b.explanation}</Text>
                </Card>
              ))}
            </Section>
          )}
          {rep.citations.length > 0 && <Section title="Sources">{rep.citations.map((c) => <CitationLink key={c.id} c={c} />)}</Section>}
          {rep.limitations.length > 0 && <Section title="Limitations"><Bullets items={rep.limitations} /></Section>}
          <Notice>{`${rep.disclaimer} Do not stop or change any medication because of this result. Talk to your doctor or pharmacist.`}</Notice>
        </View>
      )}
    </Screen>
  );
}
