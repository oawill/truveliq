from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Request

from ..auth import CurrentUser, require_reviewer
from ..community_models import ModerationAction, ModerationDecisionInput, ModerationQueueItem, ReportPatch
from ..deps import C
from ..errors import ApiError
from ..ratelimit import client_ip
from ..services.audit import audit
from ..services.community import screening
from ..services.community.service import CommunityService, resolve_supplement
from ..store.base import Row, new_id, now_iso

router = APIRouter(prefix="/admin/community")
STATUSES = ("pending_review", "published", "rejected", "removed")


@router.get("/queue", response_model=List[ModerationQueueItem])
def queue(request: Request, status: str = "pending_review", user: CurrentUser = Depends(require_reviewer)):
    if status not in STATUSES:
        raise ApiError(422, "validation_error", "Unknown status.")
    c = C(request)
    s = CommunityService(c)
    rows = c.store.find("supplement_experiences", {"status": status}, order_by="created_at", desc=False, limit=500)  # oldest first
    my = s.my_view(rows)
    out = []
    for r, m in zip(rows, my):
        n = len({x["reporter_id"] for x in c.store.find("community_reports", {"experience_id": r["id"]})})
        out.append(ModerationQueueItem(**m.model_dump(), author_id=r["author_id"], report_count=n))
    return out


def _record(c, request, user, e: Row, action: str, note: str, before: dict, after: dict) -> None:
    """Every moderation action: moderation_actions + audit_logs. Content is never modified."""
    c.store.insert("moderation_actions", {"id": new_id(), "experience_id": e["id"], "actor_id": user.id, "action": action, "note": note,
                                          "before_state": before, "after_state": after})
    audit(c.store, user, f"community.{action}", "experience", e["id"], before, {**after, "note": note}, client_ip(request))


@router.post("/experiences/{eid}/moderate", response_model=ModerationQueueItem)
def moderate(eid: str, body: ModerationDecisionInput, request: Request, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    e = c.store.get("supplement_experiences", eid)
    if not e or e.get("deleted_at"):
        raise ApiError(404, "not_found", "Experience not found.")
    cur = e["status"]
    before = {"status": cur, "moderation_note": e.get("moderation_note")}
    patch: Row = {"moderation_note": body.note, "updated_at": now_iso()}
    if body.action == "approve":
        if cur == "published":
            raise ApiError(409, "invalid_state", "Already published.")
        texts = " ".join(str(e.get(k) or "") for k in ("description", "side_effects", "other_changes", "reason_for_use", "product_name"))
        if screening.is_dangerous_advice(texts):
            raise ApiError(409, "dangerous_advice", "This content advises against prescribed medication and cannot be approved.")
        patch.update(status="published", published_at=now_iso())
        sup = e.get("supplement_id") and c.store.get("supplements", e["supplement_id"])
        if not sup:
            sup = resolve_supplement(c.store, e["supplement_name"])
            if sup:
                patch.update(supplement_id=sup["id"], supplement_slug=sup["slug"])
        patch["evidence_note"] = None  # recomputed lazily from stored evidence
    elif body.action == "reject":
        if cur not in ("pending_review", "published"):
            raise ApiError(409, "invalid_state", "Only pending or published items can be rejected.")
        patch["status"] = "rejected"
    elif body.action == "remove":
        if cur == "removed":
            raise ApiError(409, "invalid_state", "Already removed.")
        patch["status"] = "removed"
    else:  # restore
        if cur not in ("removed", "rejected"):
            raise ApiError(409, "invalid_state", "Only removed or rejected items can be restored.")
        prev = next((a for a in c.store.find("moderation_actions", {"experience_id": eid}) if a["action"] in ("remove", "reject")), None)
        patch["status"] = "published" if prev and (prev.get("before_state") or {}).get("status") == "published" else "pending_review"
        if patch["status"] == "published":
            patch["published_at"] = e.get("published_at") or now_iso()
    new = c.store.update("supplement_experiences", eid, patch)
    _record(c, request, user, e, body.action, body.note, before, {"status": new["status"], "moderation_note": body.note})
    s = CommunityService(c)
    n = len({x["reporter_id"] for x in c.store.find("community_reports", {"experience_id": eid})})
    return ModerationQueueItem(**s.my_view([new])[0].model_dump(), author_id=new["author_id"], report_count=n)


@router.get("/reports")
def reports(request: Request, status: Optional[str] = None, user: CurrentUser = Depends(require_reviewer)):
    return C(request).store.find("community_reports", {"status": status} if status else None, limit=500)


@router.patch("/reports/{rid}")
def patch_report(rid: str, body: ReportPatch, request: Request, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    r = c.store.get("community_reports", rid)
    if not r:
        raise ApiError(404, "not_found", "Report not found.")
    new = c.store.update("community_reports", rid, {"status": body.status, "note": body.note, "resolved_by": user.id, "updated_at": now_iso()})
    audit(c.store, user, "community.report_update", "community_report", rid, {"status": r["status"]}, {"status": body.status, "note": body.note}, client_ip(request))
    return new


@router.get("/adverse-events")
def adverse_events(request: Request, user: CurrentUser = Depends(require_reviewer)):
    return C(request).store.find("experience_adverse_events", {"deleted_at": None}, limit=500)


@router.get("/actions", response_model=List[ModerationAction])
def actions(request: Request, user: CurrentUser = Depends(require_reviewer)):
    return [ModerationAction(**{k: a.get(k) for k in ModerationAction.model_fields}) for a in C(request).store.find("moderation_actions", None, limit=500)]
