import type { Classification, HarmLevel, CredentialStatus } from "./types";

export const CLASSIFICATION_LABEL: Record<Classification, string> = {
  supported: "Supported by evidence",
  partially_supported: "Partially supported",
  unsupported_insufficient: "Unsupported / insufficient evidence",
  contradicted: "Contradicted by reliable evidence",
  misleading: "Misleading or missing context",
  unable_to_assess: "Unable to assess",
};
export const HARM_LABEL: Record<HarmLevel, string> = {
  none: "No notable harm",
  low: "Low potential harm",
  moderate: "Moderate potential harm",
  high: "High potential harm",
  severe: "Severe potential harm",
};
export const CREDENTIAL_LABEL: Record<CredentialStatus, string> = {
  verified: "Registration verified",
  possible_match: "Possible match — confirmation needed",
  not_verified: "Registration not verified",
  source_unavailable: "Register unavailable",
};
export const MEDICAL_DISCLAIMER =
  "Truveliq is an educational fact-checking tool, not medical advice. AI-generated analysis has not been independently clinically verified. Talk to a qualified healthcare professional before changing any treatment or medication.";

export const BRAND = {
  name: "Truveliq",
  product: "Truveliq AI",
  company: "Cicerah Technologies Limited",
  tagline: "Question the Claim. Trust the Evidence.",
  positioning: "AI-Powered Health Claim Verification & Evidence Intelligence",
  colors: {
    navy: "#0B1F3B", teal: "#00A88E", emerald: "#16A34A", blue: "#2563EB",
    amber: "#F59E0B", red: "#DC2626", white: "#FFFFFF", surface: "#F8FAFC", text: "#0F172A",
  },
} as const;
