from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Request

from ..auth import CurrentUser, require_admin, require_reviewer
from ..deps import C
from ..errors import ApiError
from ..models import (AdminUserPatch, AssignRequest, CorrectReportRequest, DecisionRequest, EvidenceSourceStatus, RetractRequest, StatusPatch)
from ..ratelimit import client_ip
from ..services.audit import audit
from ..store.base import In, Row, decode_cursor, encode_cursor, new_id, now_iso

router = APIRouter(prefix="/admin")


def _paged(items: List[Any], cursor: Optional[str], limit: int = 25) -> Dict[str, Any]:
    off = decode_cursor(cursor)
    chunk = items[off : off + limit]
    return {"items": chunk, "next_cursor": encode_cursor(off + limit) if len(items) > off + limit else None}


def _job_view(r: Row) -> Row:
    keys = ("id", "user_id", "url", "platform", "status", "progress", "stage_message", "error_code", "error_message", "analysis_version",
            "injection_flagged", "retracted", "created_at", "updated_at", "completed_at")
    return {k: r.get(k) for k in keys}


# ---------------- users ----------------
@router.get("/users")
def users(request: Request, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    rows, nxt = C(request).store.page("profiles", None, cursor, 25)
    return {"items": rows, "next_cursor": nxt}


@router.patch("/users/{uid}")
def patch_user(uid: str, body: AdminUserPatch, request: Request, admin: CurrentUser = Depends(require_admin)):
    c = C(request)
    before = c.store.get("profiles", uid)
    if not before:
        raise ApiError(404, "not_found", "User not found.")
    if uid == admin.id and (body.suspended or (body.role and body.role != "admin")):
        raise ApiError(409, "invalid_state", "Admins cannot demote or suspend themselves.")
    patch = {**body.model_dump(exclude_none=True), "updated_at": now_iso()}
    after = c.store.update("profiles", uid, patch)
    audit(c.store, admin, "user.update", "profile", uid, {k: before.get(k) for k in patch}, {k: after.get(k) for k in patch}, client_ip(request))
    return after


# ---------------- submissions / jobs ----------------
@router.get("/submissions")
def submissions(request: Request, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    rows, nxt = C(request).store.page("submissions", None, cursor, 25)
    return {"items": rows, "next_cursor": nxt}


@router.get("/jobs")
def jobs(request: Request, status: Optional[str] = None, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    rows, nxt = C(request).store.page("analysis_jobs", {"status": status} if status else None, cursor, 25)
    return {"items": [_job_view(r) for r in rows], "next_cursor": nxt}


@router.post("/jobs/{aid}/retry")
def retry(aid: str, request: Request, admin: CurrentUser = Depends(require_admin)):
    c = C(request)
    a = c.store.get("analysis_jobs", aid)
    if not a:
        raise ApiError(404, "not_found", "Job not found.")
    if a["status"] not in ("failed", "needs_transcript"):
        raise ApiError(409, "invalid_state", "Only failed jobs can be retried.")
    after = c.store.update("analysis_jobs", aid, {"status": "queued", "progress": 2, "stage_message": "Queued (retry)", "error_code": None,
                                                 "error_message": None, "updated_at": now_iso()})
    audit(c.store, admin, "job.retry", "analysis_job", aid, {"status": a["status"], "error_code": a.get("error_code")}, {"status": "queued"}, client_ip(request))
    c.runner.enqueue(aid)
    return _job_view(after)


@router.get("/failed-ingestions")
def failed_ingestions(request: Request, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    rows = C(request).store.find("analysis_jobs", {"status": In(["failed", "needs_transcript"])}, limit=500)
    rows = [r for r in rows if r.get("error_code") in ("ingestion_unavailable", "no_transcript", "invalid_url", "unsupported_platform")]
    return _paged([_job_view(r) for r in rows], cursor)


@router.get("/evidence-sources", response_model=List[EvidenceSourceStatus])
async def evidence_sources(request: Request, admin: CurrentUser = Depends(require_admin)):
    return await C(request).hub.statuses(refresh=True)


# ---------------- claims / review ----------------
def _claim_view(c, a: Row) -> Row:
    cl = c.store.get("extracted_claims", a["claim_id"]) or {}
    job = c.store.get("analysis_jobs", a["analysis_id"]) or {}
    return {"claim_id": a["claim_id"], "analysis_id": a["analysis_id"], "claim_text": cl.get("claim_text"), "url": job.get("url"),
            "classification": a["classification"], "harm_level": a["harm_level"], "review_status": a["review_status"],
            "original_ai": a.get("original_ai"), "human_override": a.get("human_override"), "reviewer_note": a.get("reviewer_note")}


@router.get("/flagged-claims")
def flagged(request: Request, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    c = C(request)
    rows = c.store.find("claim_assessments", None, limit=1000)
    sel = [r for r in rows if r["classification"] in ("contradicted", "misleading") or r["harm_level"] in ("high", "severe")
           or r.get("review_status") not in (None, "none")]
    return _paged([_claim_view(c, r) for r in sel], cursor)


@router.get("/review-queue")
def review_queue(request: Request, cursor: Optional[str] = None, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    reqs = c.store.find("review_requests", {"status": In(["open", "in_progress"])}, limit=1000)
    items = []
    for rq in reqs:
        a = c.store.find_one("claim_assessments", {"claim_id": rq["claim_id"]})
        if a:
            items.append({**_claim_view(c, a), "request_id": rq["id"], "reason": rq["reason"], "assigned_to": rq.get("assigned_to"),
                          "queued_at": rq["created_at"]})
    return _paged(items, cursor)


def _assessment(c, claim_id: str) -> Row:
    a = c.store.find_one("claim_assessments", {"claim_id": claim_id})
    if not a:
        raise ApiError(404, "not_found", "Claim not found.")
    return a


def _action(c, user, a: Row, action: str, note: str, before: Any, after: Any, rq_id: Optional[str] = None) -> None:
    c.store.insert("reviewer_actions", {"id": new_id(), "review_request_id": rq_id, "analysis_id": a["analysis_id"], "claim_id": a["claim_id"],
                                        "reviewer_id": user.id, "action": action, "note": note, "before_state": before, "after_state": after})


@router.post("/review-queue/{claim_id}/assign")
def assign(claim_id: str, body: AssignRequest, request: Request, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    a = _assessment(c, claim_id)
    target = body.reviewer_id or user.id
    if user.role != "admin" and target != user.id:
        raise ApiError(403, "forbidden", "Reviewers can only assign claims to themselves.")
    rq = c.store.find_one("review_requests", {"claim_id": claim_id, "status": In(["open", "in_progress"])})
    if not rq:
        rq = c.store.insert("review_requests", {"id": new_id(), "claim_id": claim_id, "analysis_id": a["analysis_id"], "reason": "manual",
                                                "status": "open", "assigned_to": None, "assigned_by": None, "updated_at": now_iso()})
    after = c.store.update("review_requests", rq["id"], {"status": "in_progress", "assigned_to": target, "assigned_by": user.id, "updated_at": now_iso()})
    if a.get("review_status") in ("none", "pending", None):
        c.store.update("claim_assessments", a["id"], {"review_status": "in_review", "updated_at": now_iso()})
    _action(c, user, a, "assign", f"assigned to {target}", {"assigned_to": rq.get("assigned_to")}, {"assigned_to": target}, rq["id"])
    audit(c.store, user, "review.assign", "claim", claim_id, {"assigned_to": rq.get("assigned_to")}, {"assigned_to": target}, client_ip(request))
    return after


def _apply_override(c, user, a: Row, classification: Optional[str], harm_level: Optional[str], explanation: Optional[str], note: str,
                    action: str, request: Request) -> Row:
    """Human override. original_ai on the assessment is NEVER modified; the previous state is also logged."""
    before = {k: a.get(k) for k in ("classification", "harm_level", "explanation", "review_status", "reviewer_note")}
    patch: Row = {"reviewer_note": note, "updated_at": now_iso()}
    changed = False
    if classification and classification != a["classification"]:
        patch["classification"], changed = classification, True
    if harm_level and harm_level != a["harm_level"]:
        patch["harm_level"], changed = harm_level, True
    if explanation:
        patch["explanation"], changed = explanation, True
    patch["review_status"] = "corrected" if changed else "reviewed"
    patch["human_override"] = {"by": user.id, "at": now_iso(), "note": note, "classification": patch.get("classification"),
                               "harm_level": patch.get("harm_level"), "explanation": patch.get("explanation"), "previous": before}
    after = c.store.update("claim_assessments", a["id"], patch)
    rq = c.store.find_one("review_requests", {"claim_id": a["claim_id"], "status": In(["open", "in_progress"])})
    if rq:
        c.store.update("review_requests", rq["id"], {"status": "resolved", "updated_at": now_iso()})
    _action(c, user, a, action, note, before, {k: after.get(k) for k in before}, rq["id"] if rq else None)
    audit(c.store, user, f"review.{action}", "claim", a["claim_id"], before, {k: after.get(k) for k in before}, client_ip(request))
    return after


@router.post("/review-queue/{claim_id}/decision")
def decision(claim_id: str, body: DecisionRequest, request: Request, user: CurrentUser = Depends(require_reviewer)):
    """decision=confirm: AI output stands (reviewed). correct: human override of classification/harm (original AI output preserved).
    retract: the whole report is retracted (see /reports/{id}/retract)."""
    c = C(request)
    a = _assessment(c, claim_id)
    if body.decision == "retract":
        retract(a["analysis_id"], RetractRequest(note=body.reviewer_note), request, user)
        return _claim_view(c, _assessment(c, claim_id))
    if body.decision == "correct" and not (body.classification or body.harm_level):
        raise ApiError(422, "validation_error", "A correction needs a classification and/or harm_level.")
    cls, harm = (body.classification, body.harm_level) if body.decision == "correct" else (None, None)
    return _claim_view(c, _apply_override(c, user, a, cls, harm, None, body.reviewer_note, body.decision, request))


@router.post("/reports/{aid}/correct")
def correct_report(aid: str, body: CorrectReportRequest, request: Request, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    a = _assessment(c, body.claim_id)
    if a["analysis_id"] != aid:
        raise ApiError(404, "not_found", "Claim not found in this report.")
    return _claim_view(c, _apply_override(c, user, a, body.classification, body.harm_level, body.explanation, body.reviewer_note, "correct", request))


@router.post("/reports/{aid}/retract")
def retract(aid: str, body: RetractRequest, request: Request, user: CurrentUser = Depends(require_reviewer)):
    """Retract a report. Nothing is deleted: the original AI output and evidence remain; the report is flagged as retracted
    on the report and share endpoints."""
    c = C(request)
    job = c.store.get("analysis_jobs", aid)
    if not job:
        raise ApiError(404, "not_found", "Report not found.")
    c.store.update("analysis_jobs", aid, {"retracted": True, "retraction_note": body.note, "retracted_at": now_iso(), "retracted_by": user.id, "updated_at": now_iso()})
    for a in c.store.find("claim_assessments", {"analysis_id": aid}):
        _action(c, user, a, "retract", body.note, {"review_status": a.get("review_status")}, {"review_status": "retracted"})
        c.store.update("claim_assessments", a["id"], {"review_status": "retracted", "updated_at": now_iso()})
    for rq in c.store.find("review_requests", {"analysis_id": aid, "status": In(["open", "in_progress"])}):
        c.store.update("review_requests", rq["id"], {"status": "resolved", "updated_at": now_iso()})
    audit(c.store, user, "report.retract", "analysis_job", aid, {"retracted": bool(job.get("retracted"))}, {"retracted": True, "note": body.note}, client_ip(request))
    return {"id": aid, "retracted": True, "retraction_note": body.note}


# ---------------- corrections / personal data ----------------
def _status_list(table: str):
    def handler(request: Request, status: Optional[str] = None, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
        rows, nxt = C(request).store.page(table, {"status": status} if status else None, cursor, 25)
        return {"items": rows, "next_cursor": nxt}
    return handler


def _status_patch(table: str, label: str):
    def handler(rid: str, body: StatusPatch, request: Request, admin: CurrentUser = Depends(require_admin)):
        c = C(request)
        before = c.store.get(table, rid)
        if not before:
            raise ApiError(404, "not_found", "Not found.")
        patch = {"status": body.status, "resolution_note": body.resolution_note, "updated_at": now_iso()}
        if table == "corrections":
            patch["resolved_by"] = admin.id
        after = c.store.update(table, rid, patch)
        audit(c.store, admin, f"{label}.update", table, rid, {"status": before.get("status")}, {"status": body.status}, client_ip(request))
        return after
    return handler


router.add_api_route("/corrections", _status_list("corrections"), methods=["GET"])
router.add_api_route("/corrections/{rid}", _status_patch("corrections", "correction"), methods=["PATCH"])
router.add_api_route("/personal-data-requests", _status_list("personal_data_requests"), methods=["GET"])
router.add_api_route("/personal-data-requests/{rid}", _status_patch("personal_data_requests", "personal_data_request"), methods=["PATCH"])


# ---------------- logs / analytics ----------------
@router.get("/audit-logs")
def audit_logs(request: Request, target_id: Optional[str] = None, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    rows, nxt = C(request).store.page("audit_logs", {"target_id": target_id} if target_id else None, cursor, 50)
    return {"items": rows, "next_cursor": nxt}


@router.get("/analytics")
def analytics(request: Request, admin: CurrentUser = Depends(require_admin)):
    s = C(request).store
    by_status = {st: s.count("analysis_jobs", {"status": st}) for st in
                 ("queued", "ingesting", "needs_transcript", "extracting", "retrieving", "evaluating", "completed", "failed")}
    by_cls = {k: s.count("claim_assessments", {"classification": k}) for k in
              ("supported", "partially_supported", "unsupported_insufficient", "contradicted", "misleading", "unable_to_assess")}
    return {"users": s.count("profiles"), "analyses": s.count("analysis_jobs"), "analyses_by_status": by_status, "claims_by_classification": by_cls,
            "pending_reviews": s.count("review_requests", {"status": In(["open", "in_progress"])}), "open_corrections": s.count("corrections", {"status": "open"}),
            "open_personal_data_requests": s.count("personal_data_requests", {"status": "open"}), "retracted_reports": s.count("analysis_jobs", {"retracted": True}),
            "product_checks": s.count("product_checks"), "credential_checks": s.count("credential_checks")}


@router.get("/subscriptions")
def subscriptions(request: Request, cursor: Optional[str] = None, admin: CurrentUser = Depends(require_admin)):
    rows, nxt = C(request).store.page("subscriptions", None, cursor, 25)
    return {"items": rows, "next_cursor": nxt}


@router.get("/monitoring")
async def monitoring(request: Request, admin: CurrentUser = Depends(require_admin)):
    c = C(request)
    srcs = await c.hub.statuses()
    return {"env": c.settings.env, "store": c.store.kind, "store_ok": c.store.ping(), "ai_provider": c.ai.label, "ai_available": c.ai.available,
            "embedding_reranker": c.hub.reranker.name if c.hub.reranker else "none",
            "jobs_in_flight": sum(c.store.count("analysis_jobs", {"status": s}) for s in ("queued", "ingesting", "extracting", "retrieving", "evaluating")),
            "failed_jobs": c.store.count("analysis_jobs", {"status": "failed"}), "evidence_sources": [s.model_dump() for s in srcs],
            "youtube_api_configured": bool(c.settings.youtube_api_key), "meta_oembed_configured": bool(c.settings.meta_oembed_token)}
