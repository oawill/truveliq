import React, { useRef, useState } from "react";
import { FlatList, useWindowDimensions, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Icon, Text, Notice } from "../../src/ui";
import { colors, radius, spacing } from "../../src/theme";

const SLIDES = [
  { icon: "link", title: "Paste a link", body: "Found a health claim on YouTube, TikTok, Instagram, or Facebook? Paste the link, or share it straight to TRUVEXA." },
  { icon: "flask", title: "AI analyzes it against evidence", body: "TRUVEXA pulls out each health claim and checks it against real sources it actually retrieves, such as PubMed and ClinicalTrials.gov. It never invents citations." },
  { icon: "document-text", title: "Get a clear report", body: "Each claim gets an evidence classification and a separate potential-harm rating, with the sources, uncertainty, and questions to ask your clinician. No single \"truth score\"." },
];

export default function Welcome() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const [idx, setIdx] = useState(0);
  const ref = useRef<FlatList>(null);
  const last = idx === SLIDES.length - 1;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: 4 }}>
        <Text variant="title" color={colors.tealDark} accessibilityRole="header">TRUVEXA</Text>
        <Text variant="small" muted>Question the Claim. Trust the Evidence.</Text>
      </View>
      <FlatList
        ref={ref}
        data={SLIDES}
        horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ width, padding: spacing.xl, justifyContent: "center", gap: spacing.lg }} accessible accessibilityLabel={`${item.title}. ${item.body}`}>
            <View style={{ width: 96, height: 96, borderRadius: radius.lg, backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" }}>
              <Icon name={item.icon} size={44} color={colors.teal} />
            </View>
            <Text variant="display">{item.title}</Text>
            <Text variant="body" muted>{item.body}</Text>
          </View>
        )}
      />
      <View style={{ padding: spacing.xl, gap: spacing.md }}>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }} accessible accessibilityLabel={`Slide ${idx + 1} of ${SLIDES.length}`}>
          {SLIDES.map((s, i) => (
            <View key={s.title} style={{ width: i === idx ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i === idx ? colors.teal : colors.border }} />
          ))}
        </View>
        <Notice>TRUVEXA is educational, not medical advice. AI analysis is imperfect and has not been clinically verified. Talk to a qualified professional before changing any treatment.</Notice>
        {last ? (
          <>
            <Button title="Create account" onPress={() => router.push("/register")} />
            <Button title="I already have an account" variant="secondary" onPress={() => router.push("/login")} />
          </>
        ) : (
          <>
            <Button title="Next" onPress={() => { ref.current?.scrollToIndex({ index: idx + 1 }); setIdx(idx + 1); }} />
            <Button title="Skip" variant="ghost" onPress={() => router.push("/login")} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
