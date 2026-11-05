"""Pydantic v2 mirror of packages/shared/src/types.ts (snake_case JSON, identical field names)."""
from __future__ import annotations

from typing import Any, Dict, Generic, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field
from typing_extensions import Literal

Platform = Literal["youtube", "tiktok", "instagram", "facebook"]
Classification = Literal[
    "supported", "partially_supported", "unsupported_insufficient", "contradicted", "misleading", "unable_to_assess"
]
HarmLevel = Literal["none", "low", "moderate", "high", "severe"]
JobStatus = Literal["queued", "ingesting", "needs_transcript", "extracting", "retrieving", "evaluating", "completed", "failed"]
CredentialStatus = Literal["verified", "possible_match", "not_verified", "source_unavailable"]
ReviewStatus = Literal["none", "pending", "in_review", "reviewed", "corrected", "retracted"]
ErrorCode = Literal["invalid_url", "unsupported_platform", "ingestion_unavailable", "no_transcript", "ai_unavailable", "internal"]
CitationSource = Literal["pubmed", "clinicaltrials", "openfda", "who", "nih", "cochrane", "other"]
Population = Literal["human", "animal", "in_vitro", "mixed", "unknown"]
Confidence = Literal["low", "moderate", "high"]
TranscriptSource = Literal["platform_authorized", "user_provided", "upload", "none"]

HIGH_HARM = ("high", "severe")


class _M(BaseModel):
    model_config = ConfigDict(extra="ignore")


class AnalysisJob(_M):
    id: str
    url: str
    platform: Optional[Platform] = None
    status: JobStatus
    progress: int = 0
    stage_message: str = ""
    error_code: Optional[ErrorCode] = None
    error_message: Optional[str] = None
    created_at: str
    updated_at: str
    is_saved: bool = False


class EvidenceCitation(_M):
    id: str
    source: CitationSource
    title: str
    authors_or_org: Optional[str] = None
    published_date: Optional[str] = None
    doi: Optional[str] = None
    url: str
    study_type: Optional[str] = None
    population: Population = "unknown"
    sample_size: Optional[int] = None
    key_findings: Optional[str] = None
    limitations: Optional[str] = None
    retrieved_at: str
    verified_retrieved: bool = False


class ClaimAssessment(_M):
    id: str
    claim_text: str
    speaker: Optional[str] = None
    timestamp_seconds: Optional[float] = None
    health_condition: Optional[str] = None
    claimed_treatment: Optional[str] = None
    claimed_outcome: Optional[str] = None
    claimed_timeframe: Optional[str] = None
    product_references: List[str] = Field(default_factory=list)
    credential_claims: List[str] = Field(default_factory=list)
    advertising_indicators: List[str] = Field(default_factory=list)
    classification: Classification
    explanation: str
    confidence: Confidence
    uncertainty_explanation: str
    harm_level: HarmLevel
    harm_rationale: str
    missing_context: List[str] = Field(default_factory=list)
    questions_for_clinician: List[str] = Field(default_factory=list)
    verified_facts: List[str] = Field(default_factory=list)
    assumptions: List[str] = Field(default_factory=list)
    citation_ids: List[str] = Field(default_factory=list)
    review_status: ReviewStatus = "none"
    reviewer_note: Optional[str] = None


class CredentialCheckSummary(_M):
    claimed_name: str
    status: CredentialStatus
    note: str


class Report(_M):
    id: str
    url: str
    platform: Optional[Platform] = None
    video_title: Optional[str] = None
    channel_name: Optional[str] = None
    thumbnail_url: Optional[str] = None
    transcript_source: TranscriptSource = "none"
    claims: List[ClaimAssessment] = Field(default_factory=list)
    citations: List[EvidenceCitation] = Field(default_factory=list)
    credential_checks: List[CredentialCheckSummary] = Field(default_factory=list)
    analysis_date: str
    evidence_retrieved_at: Optional[str] = None
    limitations: List[str] = Field(default_factory=list)
    ai_provider: Optional[str] = None
    disclaimer: str
    is_saved: bool = False
    share_token: Optional[str] = None
    retracted: bool = False
    retraction_note: Optional[str] = None
    analysis_version: str = "pipeline-1.0"


class ClaimCheckRequest(_M):
    claim_text: str = Field(min_length=3, max_length=5000)


class ClaimCheckResponse(_M):
    id: str
    claims: List[ClaimAssessment] = Field(default_factory=list)
    citations: List[EvidenceCitation] = Field(default_factory=list)
    limitations: List[str] = Field(default_factory=list)
    analysis_date: str
    evidence_retrieved_at: Optional[str] = None
    ai_provider: Optional[str] = None
    disclaimer: str


class CreateAnalysisRequest(_M):
    url: str = Field(max_length=2048)
    transcript: Optional[str] = None


class TranscriptRequest(_M):
    transcript: str


class CreateAnalysisResponse(_M):
    id: str
    status: JobStatus


class CredentialCheckRequest(_M):
    name: str = Field(min_length=2, max_length=200)
    country: str = Field(min_length=2, max_length=2)
    jurisdiction: Optional[str] = Field(default=None, max_length=100)
    specialty: Optional[str] = Field(default=None, max_length=200)
    registration_number: Optional[str] = Field(default=None, max_length=100)


class CredentialMatch(_M):
    name: str
    registration_number: Optional[str] = None
    status_text: Optional[str] = None
    specialty: Optional[str] = None
    register_url: Optional[str] = None


class CredentialCheckResponse(_M):
    status: CredentialStatus
    register_name: str
    register_url: Optional[str] = None
    matches: List[CredentialMatch] = Field(default_factory=list)
    explanation: str
    checked_at: str
    caveat: str
    dispute_url: str


class SupplementCheckRequest(_M):
    product_name: str = Field(min_length=1, max_length=300)
    ingredients: Optional[str] = Field(default=None, max_length=5000)
    claimed_benefits: Optional[str] = Field(default=None, max_length=5000)
    manufacturer: Optional[str] = Field(default=None, max_length=300)
    product_url: Optional[str] = Field(default=None, max_length=2048)
    label_image_base64: Optional[str] = None
    medications: Optional[str] = Field(default=None, max_length=2000)


class SupplementIngredientFinding(_M):
    ingredient: str
    evidence_summary: str
    safety_concerns: List[str] = Field(default_factory=list)
    possible_interactions: List[str] = Field(default_factory=list)
    regulatory_notes: List[str] = Field(default_factory=list)
    citation_ids: List[str] = Field(default_factory=list)


class SupplementBenefitAssessment(_M):
    claim_text: str
    classification: Classification
    explanation: str
    harm_level: HarmLevel
    citation_ids: List[str] = Field(default_factory=list)


class SupplementReport(_M):
    id: str
    product_name: str
    ingredients: List[SupplementIngredientFinding] = Field(default_factory=list)
    benefit_assessments: List[SupplementBenefitAssessment] = Field(default_factory=list)
    unsupported_cure_claims: List[str] = Field(default_factory=list)
    regulatory_warnings: List[str] = Field(default_factory=list)
    limitations: List[str] = Field(default_factory=list)
    citations: List[EvidenceCitation] = Field(default_factory=list)
    created_at: str
    disclaimer: str


class CorrectionRequest(_M):
    target: Literal["report", "claim", "credential"]
    claim_id: Optional[str] = None
    message: str = Field(min_length=3, max_length=5000)
    contact_email: Optional[str] = Field(default=None, max_length=320)


class PersonalDataRequest(_M):
    kind: Literal["correction", "removal", "dispute"]
    subject_name: str = Field(min_length=1, max_length=300)
    details: str = Field(min_length=3, max_length=8000)
    contact_email: str = Field(max_length=320)


class NotificationPreferences(_M):
    email_report_ready: bool = True
    email_product_updates: bool = False
    push_report_ready: bool = True


class MePatch(_M):
    display_name: Optional[str] = Field(default=None, max_length=120)


class NotificationPreferencesPatch(_M):
    email_report_ready: Optional[bool] = None
    email_product_updates: Optional[bool] = None
    push_report_ready: Optional[bool] = None


class UserProfile(_M):
    id: str
    email: str
    display_name: Optional[str] = None
    role: Literal["user", "reviewer", "admin"] = "user"
    plan: Literal["free", "plus", "pro"] = "free"
    preferences: NotificationPreferences = Field(default_factory=NotificationPreferences)
    created_at: str


class EvidenceSourceStatus(_M):
    id: str
    name: str
    status: Literal["operational", "degraded", "down", "unknown"] = "unknown"
    last_checked_at: Optional[str] = None
    latency_ms: Optional[int] = None
    note: Optional[str] = None


T = TypeVar("T")


class Paginated(BaseModel, Generic[T]):
    items: List[T]
    next_cursor: Optional[str] = None


class ShareResponse(_M):
    share_token: str


# ---- admin request bodies ----
class AdminUserPatch(_M):
    role: Optional[Literal["user", "reviewer", "admin"]] = None
    plan: Optional[Literal["free", "plus", "pro"]] = None
    suspended: Optional[bool] = None


class AssignRequest(_M):
    reviewer_id: Optional[str] = None


class DecisionRequest(_M):
    decision: Literal["confirm", "correct", "retract"] = "confirm"
    classification: Optional[Classification] = None
    harm_level: Optional[HarmLevel] = None
    reviewer_note: str = Field(min_length=3, max_length=5000)


class RetractRequest(_M):
    note: str = Field(min_length=3, max_length=5000)


class CorrectReportRequest(_M):
    claim_id: str
    classification: Optional[Classification] = None
    harm_level: Optional[HarmLevel] = None
    explanation: Optional[str] = Field(default=None, max_length=5000)
    reviewer_note: str = Field(min_length=3, max_length=5000)


class StatusPatch(_M):
    status: Literal["open", "in_progress", "resolved", "rejected"]
    resolution_note: Optional[str] = Field(default=None, max_length=5000)


Row = Dict[str, Any]
