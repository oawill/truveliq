/**
 * Truveliq shared API types. JSON field names are snake_case and MUST match
 * apps/api Pydantic models and docs/api-contracts.md.
 */

export type Platform = "youtube" | "tiktok" | "instagram" | "facebook";

export type Classification =
  | "supported"
  | "partially_supported"
  | "unsupported_insufficient"
  | "contradicted"
  | "misleading"
  | "unable_to_assess";

/** Potential harm is assessed SEPARATELY from scientific accuracy. */
export type HarmLevel = "none" | "low" | "moderate" | "high" | "severe";

export type JobStatus =
  | "queued"
  | "ingesting"
  | "needs_transcript"
  | "extracting"
  | "retrieving"
  | "evaluating"
  | "completed"
  | "failed";

export type CredentialStatus =
  | "verified"
  | "possible_match"
  | "not_verified"
  | "source_unavailable";

export type ReviewStatus = "none" | "pending" | "in_review" | "reviewed" | "corrected" | "retracted";

export interface AnalysisJob {
  id: string;
  url: string;
  platform: Platform | null;
  status: JobStatus;
  /** 0-100 coarse progress, for the progress UI only (not a truth score). */
  progress: number;
  stage_message: string;
  /** Present when status is failed or needs_transcript. */
  error_code: "invalid_url" | "unsupported_platform" | "ingestion_unavailable" | "no_transcript" | "ai_unavailable" | "internal" | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  is_saved: boolean;
}

export interface EvidenceCitation {
  id: string;
  source: "pubmed" | "clinicaltrials" | "openfda" | "who" | "nih" | "cochrane" | "other";
  title: string;
  authors_or_org: string | null;
  published_date: string | null;
  doi: string | null;
  url: string;
  study_type: string | null; // e.g. "randomized controlled trial", "systematic review", "animal study"
  population: "human" | "animal" | "in_vitro" | "mixed" | "unknown";
  sample_size: number | null;
  key_findings: string | null;
  limitations: string | null;
  /** ISO timestamp when Truveliq retrieved this record from the source. */
  retrieved_at: string;
  /** True only if the record was actually fetched from the source by the API. */
  verified_retrieved: boolean;
}

export interface ClaimAssessment {
  id: string;
  claim_text: string; // original wording preserved
  speaker: string | null;
  timestamp_seconds: number | null;
  health_condition: string | null;
  claimed_treatment: string | null;
  claimed_outcome: string | null;
  claimed_timeframe: string | null;
  product_references: string[];
  credential_claims: string[];
  advertising_indicators: string[];
  classification: Classification;
  explanation: string;
  confidence: "low" | "moderate" | "high";
  uncertainty_explanation: string;
  harm_level: HarmLevel;
  harm_rationale: string;
  missing_context: string[];
  questions_for_clinician: string[];
  verified_facts: string[]; // statements backed by citations
  assumptions: string[]; // model inferences not backed by a retrieved source
  citation_ids: string[];
  review_status: ReviewStatus;
  reviewer_note: string | null;
}

export interface CredentialCheckSummary {
  claimed_name: string;
  status: CredentialStatus;
  note: string;
}

export interface Report {
  id: string; // same as analysis id
  url: string;
  platform: Platform | null;
  video_title: string | null;
  channel_name: string | null;
  thumbnail_url: string | null; // only when platform permits
  transcript_source: "platform_authorized" | "user_provided" | "upload" | "none";
  claims: ClaimAssessment[];
  citations: EvidenceCitation[];
  credential_checks: CredentialCheckSummary[];
  analysis_date: string;
  evidence_retrieved_at: string | null;
  limitations: string[];
  ai_provider: string | null; // e.g. "anthropic:claude-..." — model output, not clinical verification
  disclaimer: string;
  is_saved: boolean;
  share_token: string | null;
  /** Set by a human reviewer; retracted reports must show a prominent notice. */
  retracted: boolean;
  retraction_note: string | null;
  /** Analysis pipeline version, for reproducibility. */
  analysis_version: string;
}

export interface CreateAnalysisRequest {
  url: string;
  /** Optional user-provided transcript; used when platform ingestion is unavailable. */
  transcript?: string;
}
export interface CreateAnalysisResponse {
  id: string;
  status: JobStatus;
}

export interface CredentialCheckRequest {
  name: string;
  country: string; // ISO 3166-1 alpha-2, e.g. "US", "GB", "NG"
  jurisdiction?: string; // US state, etc.
  specialty?: string;
  registration_number?: string;
}
export interface CredentialMatch {
  name: string;
  registration_number: string | null;
  status_text: string | null;
  specialty: string | null;
  register_url: string | null;
}
export interface CredentialCheckResponse {
  status: CredentialStatus;
  register_name: string; // e.g. "UK General Medical Council (LRMP)"
  register_url: string | null;
  matches: CredentialMatch[];
  explanation: string;
  checked_at: string;
  /** Always shown: absence of a record does not mean a person is not a doctor. */
  caveat: string;
  dispute_url: string; // path in web app for corrections / removal
}

export interface SupplementCheckRequest {
  product_name: string;
  ingredients?: string;
  claimed_benefits?: string;
  manufacturer?: string;
  product_url?: string;
  label_image_base64?: string; // optional; model vision, not stored by default
  medications?: string; // optional, user-entered, for interaction caution only
}
export interface SupplementIngredientFinding {
  ingredient: string;
  evidence_summary: string;
  safety_concerns: string[];
  possible_interactions: string[];
  regulatory_notes: string[];
  citation_ids: string[];
}
export interface SupplementReport {
  id: string;
  product_name: string;
  ingredients: SupplementIngredientFinding[];
  benefit_assessments: Pick<ClaimAssessment, "claim_text" | "classification" | "explanation" | "harm_level" | "citation_ids">[];
  unsupported_cure_claims: string[];
  regulatory_warnings: string[];
  limitations: string[];
  citations: EvidenceCitation[];
  created_at: string;
  disclaimer: string;
}

export interface CorrectionRequest {
  target: "report" | "claim" | "credential";
  claim_id?: string;
  message: string;
  contact_email?: string;
}
export interface PersonalDataRequest {
  kind: "correction" | "removal" | "dispute";
  subject_name: string;
  details: string;
  contact_email: string;
}

export interface UserProfile {
  id: string;
  email: string;
  display_name: string | null;
  role: "user" | "reviewer" | "admin";
  plan: "free" | "plus" | "pro";
  preferences: NotificationPreferences;
  created_at: string;
}
export interface NotificationPreferences {
  email_report_ready: boolean;
  email_product_updates: boolean;
  push_report_ready: boolean;
}

export interface EvidenceSourceStatus {
  id: string;
  name: string;
  status: "operational" | "degraded" | "down" | "unknown";
  last_checked_at: string | null;
  latency_ms: number | null;
  note: string | null;
}

export interface Paginated<T> {
  items: T[];
  next_cursor: string | null;
}

export interface ApiError {
  error: { code: string; message: string };
}

export interface ClaimCheckRequest {
  /** A pasted claim / ad copy (no video). */
  claim_text: string;
}
export interface ClaimCheckResponse {
  id: string;
  claims: ClaimAssessment[];
  citations: EvidenceCitation[];
  limitations: string[];
  analysis_date: string;
  evidence_retrieved_at: string | null;
  ai_provider: string | null;
  disclaimer: string;
}
