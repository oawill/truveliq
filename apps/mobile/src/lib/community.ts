import type { AdverseSeverity, DisclosureType, DurationBucket, EvidenceStrength, ExperienceOutcome, ExperienceStatus } from "@truvexa/shared";
import type { Treatment } from "../theme";

export const STRENGTH_LABEL: Record<EvidenceStrength, string> = {
  strong: "Strong evidence",
  moderate: "Moderate evidence",
  limited: "Limited evidence",
  insufficient: "Insufficient evidence",
  evidence_against: "Evidence against",
};
export const STRENGTH_STYLE: Record<EvidenceStrength, Treatment> = {
  strong: { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" },
  moderate: { icon: "contrast", fg: "#0A6E61", bg: "#E3F6F2", border: "#86D2C5" },
  limited: { icon: "remove-circle", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" },
  insufficient: { icon: "help-circle", fg: "#3A4659", bg: "#EEF1F5", border: "#B5C0CF" },
  evidence_against: { icon: "close-circle", fg: "#A11D1D", bg: "#FDE8E8", border: "#F0A8A8" },
};
export const OUTCOME_LABEL: Record<ExperienceOutcome, string> = {
  improved: "Reported improvement", no_change: "Reported no change", worsened: "Reported worsening", unsure: "Unsure",
};
export const DURATION_LABEL: Record<DurationBucket, string> = {
  lt_1_week: "Under 1 week", "1_4_weeks": "1-4 weeks", "1_3_months": "1-3 months", "3_12_months": "3-12 months", gt_12_months: "Over 12 months",
};
export const DURATION_ORDER: DurationBucket[] = ["lt_1_week", "1_4_weeks", "1_3_months", "3_12_months", "gt_12_months"];
export const DISCLOSURE_LABEL: Record<DisclosureType, string> = {
  none: "No relationship to disclose", sponsored: "Sponsored", free_product: "Received free product", affiliate: "Affiliate relationship",
  financial_incentive: "Financial incentive", other: "Other relationship",
};
export const STATUS_LABEL: Record<ExperienceStatus, string> = {
  pending_review: "Held for review", published: "Published", rejected: "Not published (rejected)", removed: "Removed",
};
export const SEVERITY_LABEL: Record<AdverseSeverity, string> = {
  mild: "Mild", moderate: "Moderate", serious: "Serious", life_threatening: "Life-threatening", unsure: "Not sure",
};
export const REPORT_REASONS = [
  ["fake_or_bot", "Looks fake or automated"], ["undisclosed_sponsorship", "Undisclosed sponsorship"], ["dangerous_advice", "Dangerous advice"],
  ["personal_attack", "Personal attack"], ["unsupported_cure_claim", "Unsupported cure claim"], ["private_information", "Contains private information"], ["other", "Other"],
] as const;
export const CURE_SAFE_NOTE = "Please don't include names, diagnoses, or lists of medications. They are never required.";
