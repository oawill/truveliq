"""Table/column catalogue. Mirrors supabase/migrations (a test checks they agree)."""
from __future__ import annotations

from typing import Dict, List

_RET = ["retain_until", "deleted_at"]

TABLES: Dict[str, List[str]] = {
    # `users` mirrors auth.users (identity + retention); `profiles` holds role/plan/preferences.
    "users": ["id", "email", "created_at", "last_seen_at"] + _RET,
    "profiles": ["id", "email", "display_name", "role", "plan", "preferences", "suspended", "created_at", "updated_at"],
    "submissions": ["id", "user_id", "kind", "url", "platform", "claim_text", "analysis_id", "created_at"] + _RET,
    "media_sources": ["id", "submission_id", "analysis_id", "platform", "canonical_url", "video_id", "title", "channel_name",
                      "thumbnail_url", "provenance", "metadata_available", "fetched_at", "created_at"] + _RET,
    "transcripts": ["id", "analysis_id", "user_id", "source", "text", "segments", "provenance", "injection_flagged",
                    "injection_patterns", "created_at"] + _RET,
    "analysis_jobs": [
        "id", "user_id", "submission_id", "kind", "url", "platform", "status", "progress", "stage_message", "error_code", "error_message",
        "video_title", "channel_name", "thumbnail_url", "transcript_source", "limitations", "ai_provider", "analysis_version",
        "evidence_retrieved_at", "credential_checks", "injection_flagged", "retracted", "retraction_note", "retracted_at",
        "retracted_by", "created_at", "updated_at", "completed_at",
    ] + _RET,
    "extracted_claims": [
        "id", "analysis_id", "user_id", "ordinal", "claim_text", "speaker", "timestamp_seconds", "health_condition",
        "claimed_treatment", "claimed_outcome", "claimed_timeframe", "product_references", "credential_claims",
        "advertising_indicators", "analysis_version", "created_at",
    ],
    "claim_assessments": [
        "id", "claim_id", "analysis_id", "user_id", "classification", "explanation", "confidence", "uncertainty_explanation",
        "harm_level", "harm_rationale", "missing_context", "questions_for_clinician", "verified_facts", "assumptions",
        "review_status", "reviewer_note", "original_ai", "human_override", "analysis_version", "ai_provider", "created_at", "updated_at",
    ],
    "evidence_items": [
        "id", "analysis_id", "user_id", "source", "source_record_id", "title", "authors_or_org", "published_date", "doi",
        "url", "study_type", "population", "sample_size", "key_findings", "limitations", "abstract", "retrieved_at",
        "verified_retrieved", "provenance", "analysis_version", "created_at",
    ],
    "claim_citations": ["id", "claim_id", "citation_id", "analysis_id", "relevance", "supports_exact_claim", "created_at"],
    "credential_checks": ["id", "user_id", "country", "status", "request", "response", "created_at"] + _RET,
    "product_checks": ["id", "user_id", "product_name", "report", "analysis_version", "created_at"] + _RET,
    "saved_reports": ["id", "user_id", "analysis_id", "created_at"],
    "share_links": ["id", "token", "analysis_id", "user_id", "created_at", "revoked_at"],
    "corrections": [
        "id", "user_id", "analysis_id", "claim_id", "target", "message", "contact_email", "status", "resolution_note",
        "resolved_by", "created_at", "updated_at",
    ],
    "personal_data_requests": [
        "id", "user_id", "kind", "subject_name", "details", "contact_email", "status", "resolution_note", "created_at", "updated_at",
    ],
    "review_requests": ["id", "claim_id", "analysis_id", "reason", "status", "assigned_to", "assigned_by", "created_at", "updated_at"],
    "reviewer_actions": ["id", "review_request_id", "analysis_id", "claim_id", "reviewer_id", "action", "note", "before_state",
                         "after_state", "created_at"],
    "audit_logs": ["id", "actor_id", "actor_email", "action", "target_type", "target_id", "before_state", "after_state", "ip", "created_at"],
    "evidence_sources": ["id", "name", "kind", "homepage", "status", "last_checked_at", "latency_ms", "note"],
    "usage_events": ["id", "user_id", "kind", "meta", "created_at"] + _RET,
    "subscriptions": ["id", "user_id", "plan", "status", "provider", "provider_ref", "current_period_end", "created_at", "updated_at"],
    # ---- Phase 2: Community Evidence Network ----
    "supplements": ["id", "slug", "name", "aliases", "category", "typical_marketed_uses", "review_status", "last_evidence_review",
                    "created_at", "updated_at", "deleted_at"],
    "supplement_ingredients": ["id", "supplement_id", "name", "created_at"],
    "supplement_products": ["id", "supplement_id", "name", "created_at", "deleted_at"],
    "supplement_evidence": ["id", "supplement_id", "evidence_by_outcome", "safety_concerns", "medication_interactions", "regulatory_warnings",
                            "limitations", "citations", "review_status", "ai_provider", "analysis_version", "created_at", "updated_at"],
    "evidence_review_history": ["id", "supplement_id", "run_by", "status", "message", "ai_provider", "retrieved_count", "snapshot", "created_at"],
    "supplement_experiences": [
        "id", "author_id", "supplement_id", "supplement_slug", "supplement_name", "product_name", "ingredients_text", "reason_for_use",
        "duration", "dosage", "frequency", "outcome", "description", "side_effects", "other_changes", "display_anonymously",
        "consent_public_display", "consent_privacy_ack", "status", "moderation_note", "screening_flags", "text_hash", "evidence_note",
        "label_image_path", "created_at", "updated_at", "published_at", "deleted_at",
    ],
    "experience_outcomes": ["id", "experience_id", "outcome", "duration", "has_side_effects", "side_effects", "other_changes", "created_at"],
    "experience_disclosures": ["id", "experience_id", "type", "details", "created_at"],
    "experience_adverse_events": ["id", "author_id", "experience_id", "supplement_slug", "supplement_name", "description", "severity",
                                  "country", "seen_clinician", "created_at", "deleted_at"],
    "community_reports": ["id", "reporter_id", "experience_id", "reason", "details", "status", "note", "resolved_by", "created_at", "updated_at"],
    "moderation_actions": ["id", "experience_id", "actor_id", "action", "note", "before_state", "after_state", "created_at"],
    "evidence_embeddings": ["id", "source", "source_record_id", "content_hash", "content", "embedding", "created_at"],
}


def check_row(table: str, row: dict) -> None:
    cols = TABLES.get(table)
    if cols is None:
        raise KeyError(f"unknown table {table}")
    bad = [k for k in row if k not in cols]
    if bad:
        raise KeyError(f"unknown column(s) {bad} for table {table}")
