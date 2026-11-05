import React from "react";
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View,
  type TextInputProps, type TextProps, type ViewProps, type StyleProp, type ViewStyle, type TextStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, MIN_TOUCH, radius, spacing, type Treatment } from "../theme";

/* ---------- Icon ---------- */
export function Icon({ name, size = 20, color = colors.navy }: { name: string; size?: number; color?: string }) {
  return <Ionicons name={name as keyof typeof Ionicons.glyphMap} size={size} color={color} accessible={false} importantForAccessibility="no" />;
}

/* ---------- Text (scales with Dynamic Type via allowFontScaling default) ---------- */
type Variant = "display" | "title" | "heading" | "body" | "small" | "label" | "caption";
const variantStyle: Record<Variant, TextStyle> = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: "800", letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" },
  small: { fontSize: 14, lineHeight: 20, fontWeight: "400" },
  label: { fontSize: 14, lineHeight: 18, fontWeight: "700" },
  caption: { fontSize: 12.5, lineHeight: 17, fontWeight: "500" },
};
export interface TProps extends TextProps { variant?: Variant; muted?: boolean; color?: string; center?: boolean }
export function Text({ variant = "body", muted, color, center, style, ...rest }: TProps) {
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[{ color: color ?? (muted ? colors.textMuted : colors.text) }, variantStyle[variant], center && { textAlign: "center" }, style]}
    />
  );
}

/* ---------- Screen ---------- */
export function Screen({ children, scroll = true, padded = true, contentStyle, keyboard }: {
  children: React.ReactNode; scroll?: boolean; padded?: boolean; contentStyle?: StyleProp<ViewStyle>; keyboard?: boolean;
}) {
  const inner = [padded && { padding: spacing.lg }, { gap: spacing.lg }, contentStyle];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["left", "right", "bottom"]}>
      {scroll ? (
        <ScrollView contentContainerStyle={[{ flexGrow: 1 }, ...inner]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={keyboard}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, ...inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/* ---------- Card ---------- */
export function Card({ children, tint, style, ...rest }: ViewProps & { tint?: boolean }) {
  return (
    <View
      {...rest}
      style={[{
        backgroundColor: tint ? colors.tint : colors.white,
        borderRadius: radius.lg, borderWidth: 1, borderColor: tint ? colors.tintStrong : colors.border,
        padding: spacing.lg, gap: spacing.md,
      }, style]}
    >
      {children}
    </View>
  );
}

/* ---------- Button ---------- */
export function Button({ title, onPress, variant = "primary", icon, loading, disabled, style, accessibilityHint }: {
  title: string; onPress: () => void; variant?: "primary" | "secondary" | "ghost" | "danger"; icon?: string;
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}) {
  const off = disabled || loading;
  const bg = variant === "primary" ? colors.tealDark : variant === "danger" ? colors.danger : variant === "secondary" ? colors.tint : "transparent";
  const fg = variant === "primary" || variant === "danger" ? colors.white : variant === "secondary" ? colors.tealDark : colors.tealDark;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [{
        minHeight: MIN_TOUCH + 4, paddingHorizontal: spacing.lg, borderRadius: radius.md, backgroundColor: bg,
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
        opacity: off ? 0.55 : pressed ? 0.85 : 1,
        borderWidth: variant === "secondary" ? 1 : 0, borderColor: colors.tintStrong,
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} size={20} /> : null}
      <Text variant="label" color={fg} style={{ fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

/* ---------- Badge (icon + text; never colour alone) ---------- */
export function Badge({ label, treatment, prefix }: { label: string; treatment: Treatment; prefix?: string }) {
  return (
    <View
      accessible
      accessibilityLabel={prefix ? `${prefix}: ${label}` : label}
      style={{
        flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start",
        backgroundColor: treatment.bg, borderColor: treatment.border, borderWidth: 1.5,
        borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12,
      }}
    >
      <Icon name={treatment.icon} color={treatment.fg} size={18} />
      <Text variant="label" color={treatment.fg} style={{ flexShrink: 1 }}>{label}</Text>
    </View>
  );
}

/* ---------- Input ---------- */
export function Input({ label, error, hint, style, ...rest }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#6B7A90"
        {...rest}
        style={[{
          minHeight: MIN_TOUCH, borderWidth: 1.5, borderColor: error ? colors.danger : colors.border, borderRadius: radius.md,
          paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: 16, color: colors.text, backgroundColor: colors.white,
        }, rest.multiline && { minHeight: 110, textAlignVertical: "top" }, style]}
      />
      {hint && !error ? <Text variant="caption" muted>{hint}</Text> : null}
      {error ? <Text variant="caption" color={colors.danger} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

/* ---------- Misc ---------- */
export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: spacing.sm }, style]}>{children}</View>;
}

export function Notice({ children, tone = "info", icon }: { children: React.ReactNode; tone?: "info" | "warn" | "error"; icon?: string }) {
  const t = tone === "error" ? { bg: colors.dangerBg, fg: colors.danger, i: "alert-circle" }
    : tone === "warn" ? { bg: colors.warnBg, fg: colors.warn, i: "information-circle" }
    : { bg: colors.tint, fg: colors.tealDark, i: "information-circle" };
  return (
    <View accessibilityRole={tone === "error" ? "alert" : undefined} style={{ backgroundColor: t.bg, borderRadius: radius.md, padding: spacing.md, flexDirection: "row", gap: spacing.sm }}>
      <Icon name={icon ?? t.i} color={t.fg} size={20} />
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Text variant="small" color={colors.text}>{children}</Text> : children}
      </View>
    </View>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="heading" accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

export function Bullets({ items, empty }: { items: string[]; empty?: string }) {
  if (!items.length) return empty ? <Text variant="small" muted>{empty}</Text> : null;
  return (
    <View style={{ gap: 6 }}>
      {items.map((s, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 8 }}>
          <Text variant="small" color={colors.tealDark}>{"•"}</Text>
          <Text variant="small" style={{ flex: 1 }}>{s}</Text>
        </View>
      ))}
    </View>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <View style={{ padding: spacing.xxl, alignItems: "center", gap: spacing.md }} accessibilityLabel={label} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.teal} size="large" />
      <Text variant="small" muted>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
      style={{
        minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: "center",
        backgroundColor: selected ? colors.tealDark : colors.white, borderWidth: 1.5, borderColor: selected ? colors.tealDark : colors.border,
      }}
    >
      <Text variant="label" color={selected ? colors.white : colors.text}>{label}</Text>
    </Pressable>
  );
}

export const styles = StyleSheet.create({});

/* ---------- Logo (icon image + text wordmark) ---------- */
export function Logo({ size = 40, showTagline }: { size?: number; showTagline?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessible accessibilityRole="header" accessibilityLabel="Truveliq. Question the Claim. Trust the Evidence.">
      <Image source={require("../../assets/icon-512.png")} style={{ width: size, height: size, borderRadius: size * 0.22 }} accessibilityIgnoresInvertColors />
      <View>
        <Text variant="title" color={colors.navy} style={{ fontSize: size * 0.6, lineHeight: size * 0.75, letterSpacing: -0.5 }}>Truveliq</Text>
        {showTagline ? <Text variant="caption" muted>Question the Claim. Trust the Evidence.</Text> : null}
      </View>
    </View>
  );
}
