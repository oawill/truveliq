"""Account export and deletion."""
from __future__ import annotations

from typing import Any, Dict

from ..store.base import Store, now_iso

USER_TABLES = ["extracted_claims", "claim_assessments", "evidence_items", "transcripts", "saved_reports", "share_links", "corrections",
               "submissions", "product_checks", "credential_checks", "usage_events", "personal_data_requests", "subscriptions"]
USER_TABLES += ["evidence_watch_subscriptions", "notifications", "notification_deliveries", "notification_preferences", "push_tokens"]
OWNER_COLUMN = {"supplement_experiences": "author_id", "experience_adverse_events": "author_id", "community_reports": "reporter_id",
                "community_experience_revisions": "author_id"}
ANALYSIS_TABLES = ["claim_citations", "review_requests", "reviewer_actions", "media_sources"]


def export_user(store: Store, user_id: str) -> Dict[str, Any]:
    out: Dict[str, Any] = {"exported_at": now_iso(), "profile": store.get("profiles", user_id)}
    out["analysis_jobs"] = store.find("analysis_jobs", {"user_id": user_id})
    for t in USER_TABLES:
        out[t] = store.find(t, {"user_id": user_id})
    for t, col in OWNER_COLUMN.items():
        out[t] = store.find(t, {col: user_id})
    out["claim_citations"] = [r for a in out["analysis_jobs"] for r in store.find("claim_citations", {"analysis_id": a["id"]})]
    return out


def delete_user(store: Store, user_id: str) -> None:
    for a in store.find("analysis_jobs", {"user_id": user_id}):
        for t in ANALYSIS_TABLES:
            store.delete(t, {"analysis_id": a["id"]})
    for e in store.find("supplement_experiences", {"author_id": user_id}):
        for t in ("experience_outcomes", "experience_disclosures"):
            store.delete(t, {"experience_id": e["id"]})
        store.delete("moderation_actions", {"experience_id": e["id"]})
    for t, col in OWNER_COLUMN.items():
        store.delete(t, {col: user_id})
    for t in USER_TABLES + ["analysis_jobs"]:
        store.delete(t, {"user_id": user_id})
    store.delete("profiles", {"id": user_id})
    store.delete("users", {"id": user_id})
    store.delete_auth_user(user_id)
