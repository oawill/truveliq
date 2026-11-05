/** Phase 2 — Community Evidence Network types. JSON is snake_case; mirrored in apps/api. */
import type { EvidenceCitation } from "./types";

export type EvidenceStrength = "strong" | "moderate" | "limited" | "insufficient" | "evidence_against";
export type ExperienceOutcome = "improved" | "no_change" | "worsened" | "unsure";
export type ExperienceStatus = "pending_review" | "published" | "rejected" | "removed";
export type DurationBucket = "lt_1_week" | "1_4_weeks" | "1_3_months" | "3_12_months" | "gt_12_months";
export type DisclosureType = "none" | "sponsored" | "free_product" | "affiliate" | "financial_incentive" | "other";

export interface SupplementSummary {
  slug: string;
  name: string;
  aliases: string[];
  category: string | null; // e.g. "vitamin", "mineral", "herbal", "amino acid", "other"
  last_evidence_review: string | null; // null = no evidence review has run yet
  experience_count: number; // PUBLISHED experiences only
}

export interface OutcomeEvidence {
  outcome: string; // health outcome, e.g. "sleep quality"
  strength: EvidenceStrength; // research quality/consistency — NOT whether any user's story is true
  summary: string;
  applicability_note: string | null; // dose/formulation/population caveats
  citation_ids: string[];
}

export interface CommunitySummary {
  total: number;
  improved: number;
  no_change: number;
  worsened: number;
  unsure: number;
  with_side_effects: number;
  by_duration: Record<DurationBucket, number>;
  /** Always shown with the numbers. Self-selected, not clinical success rates. */
  caveat: string;
  /** Counts below this are shown but never as percentages. */
  small_sample: boolean;
}

export interface SupplementProfile extends SupplementSummary {
  ingredients: string[];
  common_products: string[]; // names only; brands are NOT interchangeable
  typical_marketed_uses: string[];
  evidence_by_outcome: OutcomeEvidence[];
  safety_concerns: string[];
  medication_interactions: string[]; // cautions only
  regulatory_warnings: string[];
  citations: EvidenceCitation[]; // verified_retrieved only if actually fetched
  community: CommunitySummary;
  review_status: "none" | "ai_generated_unreviewed" | "human_reviewed";
  limitations: string[];
  disclaimer: string;
}

export interface ExperienceDisclosure {
  type: DisclosureType;
  details: string | null;
}

export interface ExperienceInput {
  supplement_name: string;
  product_name?: string;
  ingredients?: string;
  reason_for_use: string; // general reason, NOT a diagnosis requirement
  duration: DurationBucket;
  dosage?: string;
  frequency?: string;
  outcome: ExperienceOutcome;
  description: string;
  side_effects?: string;
  other_changes?: string; // other treatments / lifestyle changes happened?
  label_image_base64?: string;
  display_anonymously: boolean;
  disclosure: ExperienceDisclosure;
  consent_public_display: boolean; // must be true to publish
  consent_privacy_ack: boolean; // user confirmed no identifying data
  website?: string; // honeypot — must be empty
}

export interface EvidenceNote {
  strength: EvidenceStrength | null;
  summary: string;
  citation_ids: string[];
  ingredient_level_only: boolean; // true: evidence is for the ingredient, not this brand/product
}

export interface Experience {
  id: string;
  supplement_slug: string;
  supplement_name: string;
  product_name: string | null;
  reason_for_use: string;
  duration: DurationBucket;
  dosage: string | null;
  frequency: string | null;
  outcome: ExperienceOutcome;
  description: string;
  side_effects: string | null;
  other_changes: string | null;
  disclosure: ExperienceDisclosure;
  author_display: string; // "Anonymous" unless user opted in to a display name
  created_at: string;
  evidence_note: EvidenceNote | null;
  /** True when the owner has added follow-ups (see /community/experiences/{id}/revisions). */
  has_follow_ups: boolean;
  /** Always present on public items: a story is not evidence. */
  testimonial_notice: string;
}

export interface MyExperience extends Experience {
  status: ExperienceStatus;
  moderation_note: string | null;
  screening_flags: string[]; // human-readable reasons it was held
  ingredients: string | null; // author-provided; not in the public Experience
  updated_at: string;
}

export type AdverseSeverity = "mild" | "moderate" | "serious" | "life_threatening" | "unsure";
export interface AdverseEventInput {
  supplement_name: string;
  supplement_slug?: string;
  experience_id?: string;
  description: string;
  severity: AdverseSeverity;
  country: string; // ISO alpha-2, picks guidance
  seen_clinician?: boolean;
}
export interface ReportingOption { name: string; url: string; note: string | null }
export interface SafetyGuidance {
  country: string;
  emergency_note: string;
  reporting_options: ReportingOption[]; // e.g. US: FDA MedWatch / Safety Reporting Portal; verify URLs
  disclaimer: string; // community report != official regulatory report; no causation implied
}
export interface AdverseEventResponse { id: string; guidance: SafetyGuidance }

export interface CommunityReportInput {
  experience_id: string;
  reason: "fake_or_bot" | "undisclosed_sponsorship" | "dangerous_advice" | "personal_attack" | "unsupported_cure_claim" | "private_information" | "other";
  details?: string;
}

export interface ModerationDecisionInput {
  action: "approve" | "reject" | "remove" | "restore";
  note: string; // required
}
export interface ModerationQueueItem extends MyExperience {
  author_id: string;
  report_count: number;
}
export interface ModerationAction {
  id: string; experience_id: string; actor_id: string; action: string; note: string; created_at: string;
}
