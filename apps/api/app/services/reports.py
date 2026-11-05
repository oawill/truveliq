"""Row <-> API model mapping."""
from __future__ import annotations

from typing import Dict, List, Optional, Set

from ..labels import MEDICAL_DISCLAIMER
from ..models import AnalysisJob, ClaimAssessment, CredentialCheckSummary, EvidenceCitation, Report
from ..store.base import Row, Store


def job_from_row(r: Row, saved_ids: Optional[Set[str]] = None) -> AnalysisJob:
    return AnalysisJob(
        id=r["id"], url=r["url"], platform=r.get("platform"), status=r["status"], progress=int(r.get("progress") or 0),
        stage_message=r.get("stage_message") or "", error_code=r.get("error_code"), error_message=r.get("error_message"),
        created_at=r["created_at"], updated_at=r.get("updated_at") or r["created_at"], is_saved=r["id"] in (saved_ids or set()),
    )


def saved_ids_for(store: Store, user_id: str) -> Set[str]:
    return {r["analysis_id"] for r in store.find("saved_reports", {"user_id": user_id})}


def claim_from_rows(c: Row, a: Row, citation_ids: List[str]) -> ClaimAssessment:
    """Merge extracted_claims (c) and claim_assessments (a)."""
    data = {k: c.get(k) for k in ("claim_text", "speaker", "timestamp_seconds", "health_condition", "claimed_treatment",
                                  "claimed_outcome", "claimed_timeframe")}
    for k in ("product_references", "credential_claims", "advertising_indicators"):
        data[k] = c.get(k) or []
    for k in ("classification", "explanation", "confidence", "uncertainty_explanation", "harm_level", "harm_rationale", "reviewer_note"):
        data[k] = a.get(k)
    for k in ("missing_context", "questions_for_clinician", "verified_facts", "assumptions"):
        data[k] = a.get(k) or []
    data.update(id=c["id"], citation_ids=citation_ids, review_status=a.get("review_status") or "none")
    return ClaimAssessment(**data)


def citation_from_row(r: Row) -> EvidenceCitation:
    d = {k: r.get(k) for k in EvidenceCitation.model_fields.keys() if k in r}
    return EvidenceCitation(**d)


def load_claims(store: Store, aid: str) -> List[ClaimAssessment]:
    links = store.find("claim_citations", {"analysis_id": aid}, order_by="created_at", desc=False)
    by_claim: Dict[str, List[str]] = {}
    for l in links:
        by_claim.setdefault(l["claim_id"], []).append(l["citation_id"])
    assess = {r["claim_id"]: r for r in store.find("claim_assessments", {"analysis_id": aid})}
    rows = sorted(store.find("extracted_claims", {"analysis_id": aid}), key=lambda r: r.get("ordinal") or 0)
    return [claim_from_rows(c, assess[c["id"]], by_claim.get(c["id"], [])) for c in rows if c["id"] in assess]


def build_report(store: Store, a: Row, is_saved: bool = False, share_token: Optional[str] = None) -> Report:
    aid = a["id"]
    claims = load_claims(store, aid)
    cits = [citation_from_row(c) for c in store.find("evidence_items", {"analysis_id": aid}, order_by="created_at", desc=False)]
    retracted = bool(a.get("retracted"))
    if retracted:
        for c in claims:
            c.review_status = "retracted"
    return Report(
        id=aid, url=a["url"], platform=a.get("platform"), video_title=a.get("video_title"), channel_name=a.get("channel_name"),
        thumbnail_url=a.get("thumbnail_url"), transcript_source=a.get("transcript_source") or "none", claims=claims, citations=cits,
        credential_checks=[CredentialCheckSummary(**c) for c in (a.get("credential_checks") or [])],
        analysis_date=a.get("completed_at") or a["created_at"], evidence_retrieved_at=a.get("evidence_retrieved_at"),
        limitations=a.get("limitations") or [], ai_provider=a.get("ai_provider"), disclaimer=MEDICAL_DISCLAIMER,
        is_saved=is_saved, share_token=share_token, retracted=retracted, retraction_note=a.get("retraction_note") if retracted else None,
        analysis_version=a.get("analysis_version") or "pipeline-1.0",
    )
