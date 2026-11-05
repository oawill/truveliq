import type { AlertReason, AssessmentStatus, ChangeType, DeliveryFrequency, FollowTargetType, MonitoredSource, Notification, NotificationCategory } from "@truvexa/shared";

export const SOURCE_LABEL: Record<MonitoredSource, string> = { pubmed: "PubMed", clinicaltrials: "ClinicalTrials.gov", nih_ods: "NIH ODS", nccih: "NCCIH", fda: "FDA", who: "WHO" };
export const CHANGE_LABEL: Record<ChangeType, string> = {
  new_research: "New research", potentially_relevant: "Potentially relevant", safety_updated: "Safety information updated", assessment_strengthened: "Assessment may be strengthened",
  assessment_weakened: "Assessment may be weakened", no_material_change: "No material change", requires_expert_review: "Needs expert review",
};
export const REASON_LABEL: Record<AlertReason, string> = { recall: "Recall", contamination: "Contamination", undeclared_ingredient: "Undeclared ingredient", serious_notice: "Serious safety notice", enforcement: "Enforcement action" };
export const TARGET_LABEL: Record<FollowTargetType, string> = { ingredient: "Ingredient", product: "Product", benefit_claim: "Health benefit claim", analyzed_claim: "Analyzed claim" };
export const ASSESSMENT_STATUS_LABEL: Record<AssessmentStatus, string> = { draft: "Draft", pending_clinical_review: "Pending clinical review", published: "Published", superseded: "Superseded", rejected: "Rejected" };
export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  official_safety_alert: "Official safety alerts", new_research: "New research on followed items", material_evidence_change: "Material evidence changes",
  followed_product_update: "Followed product updates", community_follow_up: "Community follow-ups",
};
export const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL) as NotificationCategory[];
export const FREQ_LABEL: Record<DeliveryFrequency, string> = { immediate: "Immediately", daily: "Daily digest", weekly: "Weekly digest", off: "Off" };
export const NEW_STUDY_NOTE = "A new study does not by itself change Truveliq’s assessment. Evidence is judged as a whole, and no single study proves or disproves that a supplement works.";

export function deepLink(l: Notification["deep_link"]): string {
  const ref = encodeURIComponent(l.ref);
  switch (l.kind) {
    case "report": return `/report/${ref}`;
    case "supplement": return `/supplements/${ref}`;
    case "alert": return `/evidence-watch/alerts/${ref}`;
    case "update": return `/evidence-watch/updates#u-${ref}`;
    case "experience": return `/community/my-stories#e-${ref}`;
  }
}
