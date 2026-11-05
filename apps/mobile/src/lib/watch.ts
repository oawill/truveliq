import type { AlertReason, ChangeType, DeliveryFrequency, FollowRequest, MatchConfidence, MonitoredSource, Notification, NotificationCategory, WatchSubscription } from "@truvexa/shared";
import type { Treatment } from "../theme";

export const CHANGE_LABEL: Record<ChangeType, string> = {
  new_research: "New research",
  potentially_relevant: "Potentially relevant",
  safety_updated: "Safety information updated",
  assessment_strengthened: "Assessment strengthened",
  assessment_weakened: "Assessment weakened",
  no_material_change: "No material change",
  requires_expert_review: "Needs expert review",
};
export const CHANGE_STYLE: Record<ChangeType, Treatment> = {
  new_research: { icon: "newspaper", fg: "#1F4E8C", bg: "#E6EFFA", border: "#9DBBE3" },
  potentially_relevant: { icon: "search-circle", fg: "#0A6E61", bg: "#E3F6F2", border: "#86D2C5" },
  safety_updated: { icon: "shield", fg: "#8A4300", bg: "#FFEDDA", border: "#F2B982" },
  assessment_strengthened: { icon: "trending-up", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" },
  assessment_weakened: { icon: "trending-down", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" },
  no_material_change: { icon: "remove", fg: "#3A4659", bg: "#EEF1F5", border: "#B5C0CF" },
  requires_expert_review: { icon: "people", fg: "#5B2C83", bg: "#F1E8F8", border: "#C7A8E0" },
};
export const SOURCE_LABEL: Record<MonitoredSource, string> = {
  pubmed: "PubMed", clinicaltrials: "ClinicalTrials.gov", nih_ods: "NIH ODS", nccih: "NCCIH", fda: "FDA", who: "WHO",
};
export const REASON_LABEL: Record<AlertReason, string> = {
  recall: "Recall", contamination: "Contamination", undeclared_ingredient: "Undeclared ingredient", serious_notice: "Serious safety notice", enforcement: "Enforcement action",
};
export const MATCH_LABEL: Record<MatchConfidence, string> = {
  verified: "Verified match", ingredient_match: "Ingredient match", possible_name_match: "Unverified possible match",
};
export const MATCH_STYLE: Record<MatchConfidence, Treatment> = {
  verified: { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8" },
  ingredient_match: { icon: "flask", fg: "#0A6E61", bg: "#E3F6F2", border: "#86D2C5" },
  possible_name_match: { icon: "help-circle", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980" },
};
export const NEUTRAL_UPDATE_NOTE = "A new study does not by itself change Truveliq's assessment. Assessments change only after a human reviewer approves an update.";
export const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  official_safety_alert: "Official safety alerts", new_research: "New research", material_evidence_change: "Material evidence changes",
  followed_product_update: "Followed product updates", community_follow_up: "Community follow-ups",
};
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as NotificationCategory[];
export const FREQ_LABEL: Record<DeliveryFrequency, string> = { immediate: "Immediate", daily: "Daily", weekly: "Weekly", off: "Off" };
export const SOURCE_STATUS_STYLE = {
  connected: { icon: "checkmark-circle", fg: "#0B5D34", bg: "#E1F5E9", border: "#8BD3A8", label: "Connected" },
  pending: { icon: "time", fg: "#8A5A00", bg: "#FFF4DB", border: "#EBC980", label: "Pending (no successful run yet)" },
  error: { icon: "alert-circle", fg: "#A11D1D", bg: "#FDE8E8", border: "#F0A8A8", label: "Error" },
} as const;

export function sameTarget(s: WatchSubscription, r: FollowRequest): boolean {
  if (s.target_type !== r.target_type) return false;
  switch (r.target_type) {
    case "ingredient": case "product": return s.supplement_slug === r.supplement_slug;
    case "benefit_claim": return (s.benefit ?? "").toLowerCase() === (r.benefit ?? "").toLowerCase() && (s.supplement_slug ?? null) === (r.supplement_slug ?? null);
    case "analyzed_claim": return s.analysis_id === r.analysis_id && s.claim_id === (r.claim_id ?? null);
  }
}

export type NotifHref = { pathname: string; params?: Record<string, string> };
/** Maps a notification deep link (inbox item or push payload) to an app route. */
export function hrefForDeepLink(kind: Notification["deep_link"]["kind"] | string, ref: string): NotifHref | null {
  switch (kind) {
    case "report": return { pathname: `/report/${ref}` };
    case "supplement": return { pathname: `/supplements/${ref}` };
    case "alert": return { pathname: `/alerts/${ref}` };
    case "update": return { pathname: "/updates", params: { highlight: ref } };
    case "experience": return { pathname: "/my-submissions" };
    default: return null;
  }
}
