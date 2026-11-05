import React, { useEffect, useState } from "react";
import { Image, Switch, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { TruveliqApiError, type DisclosureType, type DurationBucket, type ExperienceInput, type ExperienceOutcome, type MyExperience } from "@truvexa/shared";
import { Button, Chip, Input, Loading, Notice, Screen, Section, Text } from "../../src/ui";
import { useAuth } from "../../src/lib/auth";
import { CURE_SAFE_NOTE, DISCLOSURE_LABEL, DURATION_LABEL, DURATION_ORDER, OUTCOME_LABEL } from "../../src/lib/community";
import { errMsg } from "../../src/lib/format";
import { colors } from "../../src/theme";

function Consent({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: colors.teal, false: colors.border }} />
      <Text variant="small" style={{ flex: 1 }}>{label}</Text>
    </View>
  );
}

export default function Share() {
  const { id, name } = useLocalSearchParams<{ id?: string; name?: string }>();
  const { api } = useAuth();
  const router = useRouter();
  const editing = !!id;
  const [loadingEdit, setLoadingEdit] = useState(editing);
  const [f, setF] = useState({
    supplement_name: name ?? "", product_name: "", ingredients: "", reason_for_use: "", dosage: "", frequency: "",
    description: "", side_effects: "", other_changes: "", disclosure_details: "",
  });
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const [duration, setDuration] = useState<DurationBucket | null>(null);
  const [outcome, setOutcome] = useState<ExperienceOutcome | null>(null);
  const [disc, setDisc] = useState<DisclosureType>("none");
  const [anon, setAnon] = useState(true);
  const [consentPub, setConsentPub] = useState(false);
  const [consentPriv, setConsentPriv] = useState(false);
  const [image, setImage] = useState<{ uri: string; b64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dangerous, setDangerous] = useState<string | null>(null);
  const [result, setResult] = useState<MyExperience | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const e = (await api.myExperiences()).find((x) => x.id === id);
        if (e) {
          setF({ supplement_name: e.supplement_name, product_name: e.product_name ?? "", ingredients: "", reason_for_use: e.reason_for_use, dosage: e.dosage ?? "", frequency: e.frequency ?? "",
            description: e.description, side_effects: e.side_effects ?? "", other_changes: e.other_changes ?? "", disclosure_details: e.disclosure.details ?? "" });
          setDuration(e.duration); setOutcome(e.outcome); setDisc(e.disclosure.type); setAnon(e.author_display === "Anonymous");
        } else setError("That submission could not be found.");
      } catch (e) { setError(errMsg(e)); } finally { setLoadingEdit(false); }
    })();
  }, [api, id]);

  async function pick() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setError("Photo access was not granted. The photo is optional.");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.4 });
    if (!r.canceled && r.assets[0]?.base64) setImage({ uri: r.assets[0].uri, b64: r.assets[0].base64 });
  }

  async function submit() {
    setError(null); setDangerous(null);
    if (!f.supplement_name.trim()) return setError("Enter the supplement name.");
    if (!f.reason_for_use.trim()) return setError("Enter a general reason for use.");
    if (!duration) return setError("Choose how long you used it.");
    if (!outcome) return setError("Choose your reported outcome.");
    if (f.description.trim().length < 20) return setError("Describe your experience in a few sentences.");
    if (disc !== "none" && !f.disclosure_details.trim()) return setError("Please add details about your relationship with the product or seller.");
    if (!consentPub || !consentPriv) return setError("Both consent switches are required to share.");
    const opt = (v: string) => (v.trim() ? v.trim() : undefined);
    const body: ExperienceInput = {
      supplement_name: f.supplement_name.trim(), product_name: opt(f.product_name), ingredients: opt(f.ingredients),
      reason_for_use: f.reason_for_use.trim(), duration, dosage: opt(f.dosage), frequency: opt(f.frequency), outcome,
      description: f.description.trim(), side_effects: opt(f.side_effects), other_changes: opt(f.other_changes),
      label_image_base64: image?.b64, display_anonymously: anon,
      disclosure: { type: disc, details: disc === "none" ? null : f.disclosure_details.trim() },
      consent_public_display: consentPub, consent_privacy_ack: consentPriv,
      website: "", // honeypot: real users never see or fill this
    };
    setBusy(true);
    try { setResult(editing ? await api.updateExperience(id!, body) : await api.createExperience(body)); }
    catch (e) {
      if (e instanceof TruveliqApiError && e.code === "dangerous_advice") setDangerous(e.message);
      else if (e instanceof TruveliqApiError && e.code === "duplicate") setError("You have already shared a very similar experience for this supplement.");
      else setError(errMsg(e));
    } finally { setBusy(false); }
  }

  if (loadingEdit) return <Screen><Loading /></Screen>;
  if (result) {
    const held = result.status !== "published";
    return (
      <Screen>
        <Text variant="title">{held ? "Held for review" : "Published"}</Text>
        <Notice tone={held ? "warn" : "info"}>
          {held ? `Thank you. Your story was held for human review before it appears publicly.${result.screening_flags.length ? ` Reason: ${result.screening_flags.join("; ")}.` : ""}`
            : "Thank you. Your experience is now published as a personal story, not as evidence."}
        </Notice>
        {result.moderation_note ? <Text variant="small" muted>Moderator note: {result.moderation_note}</Text> : null}
        <Button title="View my submissions" onPress={() => router.replace("/my-submissions")} />
      </Screen>
    );
  }
  return (
    <Screen keyboard>
      <Notice icon="shield-checkmark">{CURE_SAFE_NOTE} Your story is shown as a personal experience, not as evidence.</Notice>
      <Input label="Supplement name" value={f.supplement_name} onChangeText={set("supplement_name")} />
      <Input label="Product name (optional)" value={f.product_name} onChangeText={set("product_name")} />
      <Input label="Ingredients (optional)" value={f.ingredients} onChangeText={set("ingredients")} multiline />
      <Input label="General reason for use" value={f.reason_for_use} onChangeText={set("reason_for_use")} placeholder="e.g. general wellbeing, sleep" hint="A general reason is enough. No diagnosis needed." />
      <Section title="How long did you use it?">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DURATION_ORDER.map((d) => <Chip key={d} label={DURATION_LABEL[d]} selected={duration === d} onPress={() => setDuration(d)} />)}
        </View>
      </Section>
      <Input label="Dose (optional)" value={f.dosage} onChangeText={set("dosage")} />
      <Input label="How often (optional)" value={f.frequency} onChangeText={set("frequency")} />
      <Section title="Your reported outcome">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(Object.keys(OUTCOME_LABEL) as ExperienceOutcome[]).map((o) => <Chip key={o} label={OUTCOME_LABEL[o]} selected={outcome === o} onPress={() => setOutcome(o)} />)}
        </View>
      </Section>
      <Input label="Your experience" value={f.description} onChangeText={set("description")} multiline numberOfLines={6} />
      <Input label="Side effects (optional)" value={f.side_effects} onChangeText={set("side_effects")} multiline />
      <Input label="Other changes at the same time (optional)" value={f.other_changes} onChangeText={set("other_changes")} multiline hint="Other treatments or lifestyle changes can affect results." />
      <Button title={image ? "Change label photo" : "Add label photo (optional)"} variant="secondary" icon="camera" onPress={pick} />
      {image && <Image source={{ uri: image.uri }} accessibilityLabel="Selected label photo" style={{ width: "100%", height: 140, borderRadius: 12 }} resizeMode="contain" />}
      <Section title="Disclosure">
        <Text variant="small" muted>Do you have any relationship with the seller or brand?</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(Object.keys(DISCLOSURE_LABEL) as DisclosureType[]).map((d) => <Chip key={d} label={DISCLOSURE_LABEL[d]} selected={disc === d} onPress={() => setDisc(d)} />)}
        </View>
        {disc !== "none" && <Input label="Disclosure details (required)" value={f.disclosure_details} onChangeText={set("disclosure_details")} multiline />}
      </Section>
      <Consent label="Show my story as anonymous" value={anon} onChange={setAnon} />
      <Consent label="I agree that my story may be shown publicly after review (required)" value={consentPub} onChange={setConsentPub} />
      <Consent label="I confirm I included no names, private details, or medication lists (required)" value={consentPriv} onChange={setConsentPriv} />
      {dangerous && <Notice tone="error">{`Your story wasn't published because it appears to advise stopping or avoiding prescribed medication, which can be dangerous. ${dangerous} Your text is kept below so you can edit it and try again.`}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Button title={editing ? "Save changes" : "Submit experience"} onPress={submit} loading={busy} />
    </Screen>
  );
}
