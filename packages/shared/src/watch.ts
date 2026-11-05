/** Phase 3 — Evidence Watch types. JSON is snake_case; mirrored in apps/api. */
import type { EvidenceStrength } from "./community";

export type FollowTargetType = "ingredient" | "product" | "benefit_claim" | "analyzed_claim";
export type MonitoredSource = "pubmed" | "clinicaltrials" | "nih_ods" | "nccih" | "fda" | "who";
export type ChangeType =
  | "new_research"
  | "potentially_relevant"
  | "safety_updated"
  | "assessment_strengthened"
  | "assessment_weakened"
  | "no_material_change"
  | "requires_expert_review";

export interface WatchSubscription {
  id: string;
  target_type: FollowTargetType;
  label: string;
  supplement_slug: string | null; // ingredient / product follows
  benefit: string | null; // benefit_claim follows (free text, e.g. "sleep quality")
  analysis_id: string | null; // analyzed_claim follows
  claim_id: string | null;
  created_at: string;
  last_checked_at: string | null;
  new_update_count: number;
}
export interface FollowRequest {
  target_type: FollowTargetType;
  supplement_slug?: string;
  benefit?: string;
  analysis_id?: string;
  claim_id?: string;
}

export interface ResearchUpdate {
  id: string;
  source: MonitoredSource;
  title: string;
  authors_or_org: string | null;
  published_date: string | null;
  doi: string | null;
  source_id: string; // PMID, NCT id, URL slug…
  url: string;
  study_type: string | null;
  population: "human" | "animal" | "in_vitro" | "mixed" | "unknown";
  matched_supplement_slugs: string[];
  change_type: ChangeType;
  /** Plain-language note. Never claims a single study proves/disproves effectiveness. */
  note: string;
  retrieved_at: string;
  /** Provenance: how this item was found. */
  provenance: { source: MonitoredSource; query: string | null; ingestion_run_id: string | null };
  duplicate_of: string | null;
}

export type AlertReason = "recall" | "contamination" | "undeclared_ingredient" | "serious_notice" | "enforcement";
export type MatchConfidence = "verified" | "ingredient_match" | "possible_name_match";
export interface SafetyAlert {
  id: string;
  authority: string; // e.g. "U.S. Food and Drug Administration"
  jurisdiction: string; // ISO alpha-2 or "INTL"
  title: string;
  reason: AlertReason;
  published_date: string | null;
  notice_url: string; // official notice
  product_names: string[];
  ingredients: string[];
  affected_product_details: string | null;
  matched_supplement_slugs: string[];
  /** possible_name_match must be displayed as unverified and never as an identical product. */
  match_confidence: MatchConfidence;
  status: "active" | "superseded" | "expired" | "withdrawn";
  retrieved_at: string;
}

export type AssessmentStatus = "draft" | "pending_clinical_review" | "published" | "superseded" | "rejected";
export interface AssessmentVersion {
  id: string;
  supplement_slug: string;
  outcome: string;
  version: number;
  strength: EvidenceStrength;
  summary: string;
  citation_ids: string[];
  status: AssessmentStatus;
  trigger_update_ids: string[];
  created_at: string;
  created_by: string; // "ai" or reviewer id
  reviewer_note: string | null;
  approved_at: string | null;
}

export type NotificationCategory =
  | "official_safety_alert"
  | "new_research"
  | "material_evidence_change"
  | "followed_product_update"
  | "community_follow_up";
export type DeliveryFrequency = "immediate" | "daily" | "weekly" | "off";
export interface CategoryPreference {
  in_app: boolean;
  email: DeliveryFrequency;
  push: boolean;
}
export interface WatchNotificationPreferences {
  categories: Record<NotificationCategory, CategoryPreference>;
  timezone: string | null;
}
export interface Notification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  deep_link: { kind: "report" | "supplement" | "alert" | "update" | "experience"; ref: string };
  read_at: string | null;
  created_at: string;
}
export interface PushTokenRequest { token: string; platform: "ios" | "android" }

export interface SourceMonitorStatus {
  source: MonitoredSource;
  name: string;
  /** "connected" only when a real ingestion run has succeeded; otherwise "pending" or "error". */
  status: "connected" | "pending" | "error";
  method: string; // e.g. "NCBI E-utilities", "RSS", "link-only"
  last_run_at: string | null;
  last_success_at: string | null;
  items_ingested_total: number;
  note: string | null;
}

export interface WatchDashboard {
  followed_count: number;
  latest_updates: ResearchUpdate[];
  active_alerts: SafetyAlert[];
  assessment_changes: AssessmentVersion[];
  last_checked_at: string | null;
  unread_notifications: number;
  sources: SourceMonitorStatus[];
}

export interface ExperienceFollowUpInput {
  duration?: import("./community").DurationBucket;
  reported_changes?: string;
  new_side_effects?: string;
  stopped_using?: boolean;
  comments?: string;
}
export interface ExperienceRevision {
  id: string;
  experience_id: string;
  revision_no: number; // 0 = original submission snapshot (preserved)
  duration: import("./community").DurationBucket | null;
  reported_changes: string | null;
  new_side_effects: string | null;
  stopped_using: boolean | null;
  comments: string | null;
  created_at: string;
  /** Always present: a follow-up is a personal report, not proof of causation. */
  notice: string;
}

export interface ReviewDecisionInput { decision: "approve" | "reject"; note: string }
