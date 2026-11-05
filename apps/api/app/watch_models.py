"""Phase 3 Pydantic models mirroring packages/shared/src/watch.ts (snake_case)."""
from __future__ import annotations

from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field
from typing_extensions import Literal

from .community_models import DurationBucket, EvidenceStrength

FollowTargetType = Literal["ingredient", "product", "benefit_claim", "analyzed_claim"]
MonitoredSource = Literal["pubmed", "clinicaltrials", "nih_ods", "nccih", "fda", "who"]
ChangeType = Literal["new_research", "potentially_relevant", "safety_updated", "assessment_strengthened", "assessment_weakened",
                     "no_material_change", "requires_expert_review"]
AlertReason = Literal["recall", "contamination", "undeclared_ingredient", "serious_notice", "enforcement"]
MatchConfidence = Literal["verified", "ingredient_match", "possible_name_match"]
AlertStatus = Literal["active", "superseded", "expired", "withdrawn"]
AssessmentStatus = Literal["draft", "pending_clinical_review", "published", "superseded", "rejected"]
NotificationCategory = Literal["official_safety_alert", "new_research", "material_evidence_change", "followed_product_update", "community_follow_up"]
DeliveryFrequency = Literal["immediate", "daily", "weekly", "off"]
CATEGORIES = ["official_safety_alert", "new_research", "material_evidence_change", "followed_product_update", "community_follow_up"]

REVISION_NOTICE = ("This follow-up is a personal report. It is not proof that a supplement caused any change, and it has not been verified by Truveliq.")
SIDE_EFFECT_POINTER = (" If you noticed new side effects, see the adverse-event guidance (GET /community/safety-guidance) for how to report them to an official "
                       "body, and talk to a healthcare professional. If symptoms are severe, contact your local emergency number.")


class _M(BaseModel):
    model_config = ConfigDict(extra="ignore")


class WatchSubscription(_M):
    id: str
    target_type: FollowTargetType
    label: str
    supplement_slug: Optional[str] = None
    benefit: Optional[str] = None
    analysis_id: Optional[str] = None
    claim_id: Optional[str] = None
    created_at: str
    last_checked_at: Optional[str] = None
    new_update_count: int = 0


class FollowRequest(_M):
    target_type: FollowTargetType
    supplement_slug: Optional[str] = Field(default=None, max_length=120)
    benefit: Optional[str] = Field(default=None, max_length=200)
    analysis_id: Optional[str] = None
    claim_id: Optional[str] = None


class Provenance(_M):
    source: MonitoredSource
    query: Optional[str] = None
    ingestion_run_id: Optional[str] = None


class ResearchUpdate(_M):
    id: str
    source: MonitoredSource
    title: str
    authors_or_org: Optional[str] = None
    published_date: Optional[str] = None
    doi: Optional[str] = None
    source_id: str
    url: str
    study_type: Optional[str] = None
    population: Literal["human", "animal", "in_vitro", "mixed", "unknown"] = "unknown"
    matched_supplement_slugs: List[str] = Field(default_factory=list)
    change_type: ChangeType
    note: str
    retrieved_at: str
    provenance: Provenance
    duplicate_of: Optional[str] = None


class SafetyAlert(_M):
    id: str
    authority: str
    jurisdiction: str
    title: str
    reason: AlertReason
    published_date: Optional[str] = None
    notice_url: str
    product_names: List[str] = Field(default_factory=list)
    ingredients: List[str] = Field(default_factory=list)
    affected_product_details: Optional[str] = None
    matched_supplement_slugs: List[str] = Field(default_factory=list)
    match_confidence: MatchConfidence
    status: AlertStatus = "active"
    retrieved_at: str


class AssessmentVersion(_M):
    id: str
    supplement_slug: str
    outcome: str
    version: int
    strength: EvidenceStrength
    summary: str
    citation_ids: List[str] = Field(default_factory=list)
    status: AssessmentStatus
    trigger_update_ids: List[str] = Field(default_factory=list)
    created_at: str
    created_by: str
    reviewer_note: Optional[str] = None
    approved_at: Optional[str] = None


class CategoryPreference(_M):
    in_app: bool = True
    email: DeliveryFrequency = "off"
    push: bool = False


class WatchNotificationPreferences(_M):
    categories: Dict[NotificationCategory, CategoryPreference]
    timezone: Optional[str] = Field(default=None, max_length=64)


def default_preferences() -> WatchNotificationPreferences:
    """Email is OFF for every category until the user opts in (sets a frequency). Push defaults on only for official safety alerts
    (and only works once a device has registered a token). Community follow-ups are in-app only."""
    cats = {c: CategoryPreference(in_app=True, email="off", push=False) for c in CATEGORIES}
    cats["official_safety_alert"] = CategoryPreference(in_app=True, email="off", push=True)
    return WatchNotificationPreferences(categories=cats)  # type: ignore[arg-type]


class DeepLink(_M):
    kind: Literal["report", "supplement", "alert", "update", "experience"]
    ref: str


class Notification(_M):
    id: str
    category: NotificationCategory
    title: str
    body: str
    deep_link: DeepLink
    read_at: Optional[str] = None
    created_at: str


class PushTokenRequest(_M):
    token: str = Field(min_length=10, max_length=300)
    platform: Literal["ios", "android"]


class SourceMonitorStatus(_M):
    source: MonitoredSource
    name: str
    status: Literal["connected", "pending", "error"]
    method: str
    last_run_at: Optional[str] = None
    last_success_at: Optional[str] = None
    items_ingested_total: int = 0
    note: Optional[str] = None


class WatchDashboard(_M):
    followed_count: int
    latest_updates: List[ResearchUpdate]
    active_alerts: List[SafetyAlert]
    assessment_changes: List[AssessmentVersion]
    last_checked_at: Optional[str] = None
    unread_notifications: int
    sources: List[SourceMonitorStatus]


class ExperienceFollowUpInput(_M):
    duration: Optional[DurationBucket] = None
    reported_changes: Optional[str] = Field(default=None, max_length=2000)
    new_side_effects: Optional[str] = Field(default=None, max_length=2000)
    stopped_using: Optional[bool] = None
    comments: Optional[str] = Field(default=None, max_length=2000)


class ExperienceRevision(_M):
    id: str
    experience_id: str
    revision_no: int
    duration: Optional[DurationBucket] = None
    reported_changes: Optional[str] = None
    new_side_effects: Optional[str] = None
    stopped_using: Optional[bool] = None
    comments: Optional[str] = None
    created_at: str
    notice: str = REVISION_NOTICE


class ReviewDecisionInput(_M):
    decision: Literal["approve", "reject"]
    note: str = Field(min_length=3, max_length=2000)


class AlertStatusInput(_M):
    status: AlertStatus
    note: Optional[str] = Field(default=None, max_length=2000)
