import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Card, Icon, Screen, Text } from "../../../src/ui";
import { colors } from "../../../src/theme";

function Tool({ icon, title, body, href }: { icon: string; title: string; body: string; href: "/credential" | "/supplement" }) {
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} onPress={() => router.push(href)}>
      <Card>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={26} color={colors.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="heading">{title}</Text>
            <Text variant="small" muted>{body}</Text>
          </View>
          <Icon name="chevron-forward" color={colors.textMuted} />
        </View>
      </Card>
    </Pressable>
  );
}

export default function Tools() {
  return (
    <Screen>
      <Tool icon="ribbon" title="Credential checker" body="Look up a clinician in an official professional register." href="/credential" />
      <Tool icon="leaf" title="Supplement checker" body="Review a product's ingredients, claims, and interaction cautions." href="/supplement" />
    </Screen>
  );
}
