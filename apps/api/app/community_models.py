"""Phase 2 Pydantic models mirroring packages/shared/src/community.ts (snake_case)."""
from __future__ import annotations

from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field
from typing_extensions import Literal

from .models import EvidenceCitation

EvidenceStrength = Literal["strong", "moderate", "limited", "insufficient", "evidence_against"]
ExperienceOutcome = Literal["improved", "no_change", "worsened", "unsure"]
ExperienceStatus = Literal["pending_review", "published", "rejected", "removed"]
DurationBucket = Literal["lt_1_week", "1_4_weeks", "1_3_months", "3_12_months", "gt_12_months"]
DisclosureType = Literal["none", "sponsored", "free_product", "affiliate", "financial_incentive", "other"]
DURATIONS = ["lt_1_week", "1_4_weeks", "1_3_months", "3_12_months", "gt_12_months"]
SMALL_SAMPLE_THRESHOLD = 10

COMMUNITY_CAVEAT = (
    "These are self-selected personal experiences shared by site users. They are not a clinical success rate, cannot show that a supplement "
    "caused any change, and may be affected by other treatments, expectations, and who chooses to post."
)
TESTIMONIAL_NOTICE = "A personal story is not evidence that a supplement works or is safe. It cannot show cause and effect."


class _M(BaseModel):
    model_config = ConfigDict(extra="ignore")


class SupplementSummary(_M):
    slug: str
    name: str
    aliases: List[str] = Field(default_factory=list)
    category: Optional[str] = None
    last_evidence_review: Optional[str] = None
    experience_count: int = 0


class OutcomeEvidence(_M):
    outcome: str
    strength: EvidenceStrength
    summary: str
    applicability_note: Optional[str] = None
    citation_ids: List[str] = Field(default_factory=list)


class CommunitySummary(_M):
    total: int = 0
    improved: int = 0
    no_change: int = 0
    worsened: int = 0
    unsure: int = 0
    with_side_effects: int = 0
    by_duration: Dict[str, int] = Field(default_factory=lambda: {d: 0 for d in DURATIONS})
    caveat: str = COMMUNITY_CAVEAT
    small_sample: bool = True


class SupplementProfile(SupplementSummary):
    ingredients: List[str] = Field(default_factory=list)
    common_products: List[str] = Field(default_factory=list)
    typical_marketed_uses: List[str] = Field(default_factory=list)
    evidence_by_outcome: List[OutcomeEvidence] = Field(default_factory=list)
    safety_concerns: List[str] = Field(default_factory=list)
    medication_interactions: List[str] = Field(default_factory=list)
    regulatory_warnings: List[str] = Field(default_factory=list)
    citations: List[EvidenceCitation] = Field(default_factory=list)
    community: CommunitySummary = Field(default_factory=CommunitySummary)
    review_status: Literal["none", "ai_generated_unreviewed", "human_reviewed"] = "none"
    limitations: List[str] = Field(default_factory=list)
    disclaimer: str = ""


class ExperienceDisclosure(_M):
    type: DisclosureType = "none"
    details: Optional[str] = Field(default=None, max_length=1000)


class ExperienceInput(_M):
    supplement_name: str = Field(min_length=1, max_length=120)
    product_name: Optional[str] = Field(default=None, max_length=200)
    ingredients: Optional[str] = Field(default=None, max_length=1000)
    reason_for_use: str = Field(min_length=2, max_length=300)
    duration: DurationBucket
    dosage: Optional[str] = Field(default=None, max_length=200)
    frequency: Optional[str] = Field(default=None, max_length=200)
    outcome: ExperienceOutcome
    description: str = Field(min_length=20, max_length=4000)
    side_effects: Optional[str] = Field(default=None, max_length=2000)
    other_changes: Optional[str] = Field(default=None, max_length=2000)
    label_image_base64: Optional[str] = None
    display_anonymously: bool = True
    disclosure: ExperienceDisclosure = Field(default_factory=ExperienceDisclosure)
    consent_public_display: bool
    consent_privacy_ack: bool
    website: Optional[str] = None  # honeypot


class ExperiencePatch(_M):
    product_name: Optional[str] = Field(default=None, max_length=200)
    ingredients: Optional[str] = Field(default=None, max_length=1000)
    reason_for_use: Optional[str] = Field(default=None, min_length=2, max_length=300)
    duration: Optional[DurationBucket] = None
    dosage: Optional[str] = Field(default=None, max_length=200)
    frequency: Optional[str] = Field(default=None, max_length=200)
    outcome: Optional[ExperienceOutcome] = None
    description: Optional[str] = Field(default=None, min_length=20, max_length=4000)
    side_effects: Optional[str] = Field(default=None, max_length=2000)
    other_changes: Optional[str] = Field(default=None, max_length=2000)
    display_anonymously: Optional[bool] = None
    disclosure: Optional[ExperienceDisclosure] = None
    consent_public_display: Optional[bool] = None
    consent_privacy_ack: Optional[bool] = None
    website: Optional[str] = None


class EvidenceNote(_M):
    strength: Optional[EvidenceStrength] = None
    summary: str
    citation_ids: List[str] = Field(default_factory=list)
    ingredient_level_only: bool = True


class Experience(_M):
    id: str
    supplement_slug: str
    supplement_name: str
    product_name: Optional[str] = None
    reason_for_use: str
    duration: DurationBucket
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    outcome: ExperienceOutcome
    description: str
    side_effects: Optional[str] = None
    other_changes: Optional[str] = None
    disclosure: ExperienceDisclosure
    author_display: str = "Anonymous"
    created_at: str
    evidence_note: Optional[EvidenceNote] = None
    testimonial_notice: str = TESTIMONIAL_NOTICE
    has_follow_ups: bool = False  # true when published follow-up revisions exist


class MyExperience(Experience):
    ingredients: Optional[str] = None  # author-provided ingredients text
    status: ExperienceStatus
    moderation_note: Optional[str] = None
    screening_flags: List[str] = Field(default_factory=list)
    updated_at: str


AdverseSeverity = Literal["mild", "moderate", "serious", "life_threatening", "unsure"]


class AdverseEventInput(_M):
    supplement_name: str = Field(min_length=1, max_length=120)
    supplement_slug: Optional[str] = Field(default=None, max_length=120)
    experience_id: Optional[str] = None
    description: str = Field(min_length=5, max_length=4000)
    severity: AdverseSeverity
    country: str = Field(min_length=2, max_length=2)
    seen_clinician: Optional[bool] = None


class ReportingOption(_M):
    name: str
    url: str
    note: Optional[str] = None


class SafetyGuidance(_M):
    country: str
    emergency_note: str
    reporting_options: List[ReportingOption] = Field(default_factory=list)
    disclaimer: str


class AdverseEventResponse(_M):
    id: str
    guidance: SafetyGuidance


class CommunityReportInput(_M):
    experience_id: Optional[str] = None  # the path id wins
    reason: Literal["fake_or_bot", "undisclosed_sponsorship", "dangerous_advice", "personal_attack", "unsupported_cure_claim", "private_information", "other"]
    details: Optional[str] = Field(default=None, max_length=2000)


class ModerationDecisionInput(_M):
    action: Literal["approve", "reject", "remove", "restore"]
    note: str = Field(min_length=3, max_length=2000)


class ModerationQueueItem(MyExperience):
    author_id: str
    report_count: int = 0


class ModerationAction(_M):
    id: str
    experience_id: str
    actor_id: Optional[str] = None
    action: str
    note: str
    created_at: str


class ReportPatch(_M):
    status: Literal["open", "in_review", "resolved", "dismissed"]
    note: Optional[str] = Field(default=None, max_length=2000)
