from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Request

from ..auth import CurrentUser, require_admin, require_reviewer
from ..deps import C
from ..errors import ApiError
from ..ratelimit import client_ip
from ..services.audit import audit
from ..store.base import now_iso
from ..watch_models import AlertStatusInput, AssessmentVersion, ReviewDecisionInput
from .watch import version_view

router = APIRouter(prefix="/admin/watch")


@router.get("/ingestion-runs")
def runs(request: Request, source: Optional[str] = None, user: CurrentUser = Depends(require_admin)):
    rows = C(request).store.find("research_ingestion_runs", {"source": source} if source else None, order_by="started_at", desc=True, limit=200)
    return [{k: r.get(k) for k in ("id", "source", "status", "attempt", "triggered_by", "started_at", "finished_at", "items_fetched", "items_new", "items_duplicate",
                                   "items_skipped", "error", "cursor_before", "cursor_after", "message")} for r in rows]


@router.post("/ingest/{source}")
async def ingest(source: str, request: Request, user: CurrentUser = Depends(require_admin)):
    c = C(request)
    cs = c.ingestion.connectors_for(source)
    if not cs:
        raise ApiError(404, "not_found", "Unknown source.")
    c.limiter.check("ingest:" + user.id, 30)
    res = await c.ingestion.run_source(source, "admin")
    pending = [x.pending_reason for x in cs if x.pending_reason]
    audit(c.store, user, "watch.ingest", "source", source, None, {"runs": len(res), "statuses": [r["status"] for r in res]}, client_ip(request))
    return {"source": source, "runs": [{k: r.get(k) for k in ("id", "source", "status", "attempt", "items_new", "items_duplicate", "error", "started_at", "finished_at")} for r in res],
            "pending_reason": pending[0] if pending and not res else None}


@router.get("/assessment-reviews", response_model=List[AssessmentVersion])
def reviews(request: Request, status: str = "pending_clinical_review", user: CurrentUser = Depends(require_reviewer)):
    rows = C(request).store.find("evidence_assessment_versions", {"status": status}, order_by="created_at", desc=False, limit=500)
    return [version_view(r) for r in rows]


@router.post("/assessment-reviews/{vid}/decision", response_model=AssessmentVersion)
def decide(vid: str, body: ReviewDecisionInput, request: Request, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    before = c.store.get("evidence_assessment_versions", vid)
    new = c.engine.decide(vid, body.decision, body.note, user.id)
    audit(c.store, user, f"assessment.{body.decision}", "assessment_version", vid, {"status": before["status"] if before else None},
          {"status": new["status"], "version": new["version"], "outcome": new["outcome"], "note": body.note}, client_ip(request))
    if body.decision == "approve":
        c.notifier.notify_assessment_published(new)
    return version_view(new)


@router.post("/alerts/{aid}/status")
def alert_status(aid: str, body: AlertStatusInput, request: Request, user: CurrentUser = Depends(require_admin)):
    c = C(request)
    a = c.store.get("regulatory_safety_alerts", aid)
    if not a:
        raise ApiError(404, "not_found", "Alert not found.")
    new = c.store.update("regulatory_safety_alerts", aid, {"status": body.status, "status_note": body.note or f"Status set to {body.status} by staff.", "updated_at": now_iso()})
    audit(c.store, user, "watch.alert_status", "safety_alert", aid, {"status": a["status"]}, {"status": body.status, "note": body.note}, client_ip(request))
    return new


@router.get("/deliveries")
def deliveries(request: Request, status: Optional[str] = None, user: CurrentUser = Depends(require_admin)):
    rows = C(request).store.find("notification_deliveries", {"status": status} if status else None, order_by="created_at", desc=True, limit=300)
    return [{"id": r["id"], "notification_id": r["notification_id"], "user_id": r["user_id"], "channel": r["channel"], "status": r["status"], "frequency": r.get("frequency"),
             "attempts": r.get("attempts") or 0, "attempted_at": r.get("updated_at") or r["created_at"], "next_attempt_at": r.get("next_attempt_at"), "error": r.get("error"),
             "provider_response": r.get("provider_response")} for r in rows]
