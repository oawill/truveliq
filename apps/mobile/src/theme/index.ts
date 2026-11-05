import type { Classification, HarmLevel, CredentialStatus } from "@truvexa/shared";

export const colors = {
  bg: "#FFFFFF",
  navy: "#0B1F3B",
  text: "#0F172A",
  textMuted: "#4A5B73", // 6.9:1 on white
  border: "#D9E2EA",
  teal: "#00A88E", // brand teal; 3.0:1 on white, so use for icons/fills/large shapes (navy text on teal is 5.5:1), never small white-on-teal text
  tealDark: "#007A68", // 5.3:1 on white: use for small teal text and buttons with white text
  emerald: "#16A34A",
  tint: "#E6F7F4",
  tintStrong: "#CBEFE8",
  surface: "#F8FAFC",
  danger: "#DC2626",
  dangerBg: "#FDE8E8",
  warn: "#8A5A00",
  warnBg: "#FEF3C7",
  blue: "#2563EB",
  amber: "#F59E0B",
  white: "#FFFFFF",
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;
export const MIN_TOUCH = 48;

export type IconName = string;

export interface Treatment { icon: string; fg: string; bg: string; border: string }

/** Six visually and textually distinct classification treatments (icon + label + colour). */
export const CLASSIFICATION_STYLE: Record<Classification, Treatment> = {
  supported: { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" },
  partially_supported: { icon: "contrast", fg: "#0A6E61", bg: "#E3F6F2", border: "#86D2C5" },
  unsupported_insufficient: { icon: "help-circle", fg: "#3A4659", bg: "#EEF1F5", border: "#B5C0CF" },
  contradicted: { icon: "close-circle", fg: "#A11D1D", bg: "#FDE8E8", border: "#F0A8A8" },
  misleading: { icon: "warning", fg: "#8A4300", bg: "#FFEDDA", border: "#F2B982" },
  unable_to_assess: { icon: "ellipsis-horizontal-circle", fg: "#1F4E8C", bg: "#E6EFFA", border: "#9DBBE3" },
};

export const HARM_STYLE: Record<HarmLevel, Treatment & { level: number }> = {
  none: { icon: "shield-checkmark", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8", level: 0 },
  low: { icon: "information-circle", fg: "#0A6E61", bg: "#E3F6F2", border: "#86D2C5", level: 1 },
  moderate: { icon: "alert-circle", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980", level: 2 },
  high: { icon: "alert", fg: "#8A4300", bg: "#FFEDDA", border: "#F2B982", level: 3 },
  severe: { icon: "skull", fg: "#8E1212", bg: "#FDE8E8", border: "#EE9A9A", level: 4 },
};

export const CREDENTIAL_STYLE: Record<CredentialStatus, Treatment> = {
  verified: { icon: "ribbon", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" },
  possible_match: { icon: "git-compare", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" },
  not_verified: { icon: "remove-circle", fg: "#3A4659", bg: "#EEF1F5", border: "#B5C0CF" },
  source_unavailable: { icon: "cloud-offline", fg: "#1F4E8C", bg: "#E6EFFA", border: "#9DBBE3" },
};
