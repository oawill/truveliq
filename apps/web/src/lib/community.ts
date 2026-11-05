import type { DisclosureType, DurationBucket, EvidenceStrength, ExperienceOutcome, ExperienceStatus, CommunityReportInput, AdverseSeverity } from "@truvexa/shared";

export const STRENGTH_LABEL: Record<EvidenceStrength, string> = {
  strong: "Strong evidence", moderate: "Moderate evidence", limited: "Limited evidence", insufficient: "Insufficient evidence", evidence_against: "Evidence against",
};
export const STRENGTH_DEFINITION: Record<EvidenceStrength, string> = {
  strong: "Consistent, good-quality human research.",
  moderate: "Some good-quality human research, with gaps or mixed results.",
  limited: "Small, early, or low-quality studies.",
  insufficient: "Not enough research to say either way.",
  evidence_against: "Research suggests it does not work for this outcome, or may be unsafe.",
};
export const OUTCOME_LABEL: Record<ExperienceOutcome, string> = { improved: "Reported improvement", no_change: "Reported no change", worsened: "Reported worsening", unsure: "Unsure" };
export const DURATION_LABEL: Record<DurationBucket, string> = {
  lt_1_week: "Less than 1 week", "1_4_weeks": "1–4 weeks", "1_3_months": "1–3 months", "3_12_months": "3–12 months", gt_12_months: "Over 12 months",
};
export const DURATION_ORDER: DurationBucket[] = ["lt_1_week", "1_4_weeks", "1_3_months", "3_12_months", "gt_12_months"];
export const DISCLOSURE_LABEL: Record<DisclosureType, string> = {
  none: "No disclosure", sponsored: "Sponsored", free_product: "Received free product", affiliate: "Affiliate relationship", financial_incentive: "Financial incentive", other: "Other relationship",
};
export const STATUS_LABEL: Record<ExperienceStatus, string> = { pending_review: "Held for review", published: "Published", rejected: "Rejected", removed: "Removed" };
export const REPORT_REASON_LABEL: Record<CommunityReportInput["reason"], string> = {
  fake_or_bot: "Looks fake or automated", undisclosed_sponsorship: "Undisclosed sponsorship or promotion", dangerous_advice: "Dangerous advice (e.g. stopping medication)",
  personal_attack: "Personal attack or harassment", unsupported_cure_claim: "Unsupported cure claim", private_information: "Contains private information", other: "Something else",
};
export const SEVERITY_LABEL: Record<AdverseSeverity, string> = { mild: "Mild", moderate: "Moderate", serious: "Serious", life_threatening: "Life-threatening", unsure: "Not sure" };
export const URGENT_TEXT = "If you or someone else may be seriously unwell, seek urgent medical help now: contact your local emergency number or a doctor. Do not wait for a response from Truveliq.";
