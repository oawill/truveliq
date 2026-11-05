import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { Card, Icon, Notice, Screen, Text } from "../../../src/ui";
import { colors } from "../../../src/theme";

type Href = "/supplements" | "/feed" | "/share" | "/my-submissions" | "/safety";
function Item({ icon, title, body, href }: { icon: string; title: string; body: string; href: Href }) {
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} onPress={() => router.push(href)}>
      <Card>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.tint, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={26} color={colors.teal} />
          </View>
          <View style={{ flex: 1 }}><Text variant="heading">{title}</Text><Text variant="small" muted>{body}</Text></View>
          <Icon name="chevron-forward" color={colors.textMuted} />
        </View>
      </Card>
    </Pressable>
  );
}

export default function Community() {
  return (
    <Screen>
      <Text variant="title">Community</Text>
      <Notice>Personal stories are not evidence. Truveliq shows them alongside what independent research says.</Notice>
      <Item icon="leaf" title="Explore supplements" body="Search supplements, research evidence, and safety notes." href="/supplements" />
      <Item icon="people" title="Community experiences" body="Read published personal stories, clearly labeled." href="/feed" />
      <Item icon="create" title="Share my experience" body="Add your own story, anonymously if you like." href="/share" />
      <Item icon="documents" title="My submissions" body="Check status, edit, or delete what you shared." href="/my-submissions" />
      <Item icon="medkit" title="Safety and research" body="Report a bad reaction and learn how to read evidence." href="/safety" />
    </Screen>
  );
}
