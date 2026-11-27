from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Request, Response

from ..adapters import UrlError, parse_video_url
from ..auth import CurrentUser, get_user
from ..deps import C, own_analysis
from ..errors import ApiError
from ..models import (AnalysisJob, ClaimCheckRequest, ClaimCheckResponse, CorrectionRequest, CreateAnalysisRequest,
                      CreateAnalysisResponse, Paginated, Report, ShareResponse, TranscriptRequest)
from ..labels import MEDICAL_DISCLAIMER
from ..ratelimit import client_ip
from ..services.audit import usage
from ..services.reports import build_report, job_from_row, saved_ids_for
from ..store.base import new_id, now_iso
from ..services.transcript import parse_transcript

router = APIRouter()


def _put_user_transcript(c, a_id: str, user_id: str, text: str) -> None:
    c.store.delete("transcripts", {"analysis_id": a_id})
    c.store.insert("transcripts", {
        "id": new_id(), "analysis_id": a_id, "user_id": user_id, "source": "user_provided", "text": text,
        "segments": parse_transcript(text).to_json(), "provenance": {"method": "pasted by user", "recorded_at": now_iso()},
        "injection_flagged": False, "injection_patterns": [], "created_at": now_iso()})


def _new_job(c, user: CurrentUser, url: str, platform: Optional[str], kind: str, transcript: Optional[str], sub_kind: str,
             claim_text: Optional[str] = None) -> dict:
    sid, aid = new_id(), new_id()
    c.store.insert("submissions", {"id": sid, "user_id": user.id, "kind": sub_kind, "url": url, "platform": platform,
                                   "claim_text": claim_text, "analysis_id": aid})
    row = c.store.insert("analysis_jobs", {
        "id": aid, "user_id": user.id, "submission_id": sid, "kind": kind, "url": url, "platform": platform, "status": "queued",
        "progress": 2, "stage_message": "Queued", "error_code": None, "error_message": None,
        "transcript_source": "user_provided" if transcript else "none", "limitations": [], "credential_checks": [],
        "injection_flagged": False, "retracted": False, "created_at": now_iso(), "updated_at": now_iso()})
    if transcript:
        _put_user_transcript(c, aid, user.id, transcript)
    return row


def _fail_if_stale(c, row: dict) -> dict:
    """Inline mode only: a job still active well past the request limit was killed by the host."""
    if row["status"] not in ("queued", "ingesting", "extracting", "retrieving", "evaluating"):
        return row
    updated = datetime.fromisoformat(str(row["updated_at"]).replace("Z", "+00:00"))
    if datetime.now(timezone.utc) - updated < timedelta(minutes=10):
        return row
    return c.store.update("analysis_jobs", row["id"], {
        "status": "failed", "error_code": "internal", "updated_at": now_iso(),
        "error_message": "The analysis took too long and was stopped. Try a shorter transcript.",
        "stage_message": "The analysis took too long and was stopped. Try a shorter transcript."})


def _check_transcript_size(c, text: Optional[str]) -> None:
    if text is not None and len(text) > c.settings.max_transcript_chars:
        raise ApiError(413, "payload_too_large", f"Transcript is too long (max {c.settings.max_transcript_chars} characters).")


@router.post("/analyses", status_code=202, response_model=CreateAnalysisResponse)
def create_analysis(body: CreateAnalysisRequest, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    try:
        p = parse_video_url(body.url)
    except UrlError as e:
        raise ApiError(422, e.code, e.message)
    transcript = (body.transcript or "").strip() or None
    _check_transcript_size(c, transcript)
    c.limiter.check("an:u:" + user.id, c.settings.analyses_per_hour_user)
    c.limiter.check("an:ip:" + client_ip(request), c.settings.analyses_per_hour_ip)
    row = _new_job(c, user, p.canonical_url, p.platform, "video", transcript, "video_url")
    usage(c.store, user.id, "analysis_created", {"platform": p.platform})
    c.runner.enqueue(row["id"])
    return CreateAnalysisResponse(id=row["id"], status="queued")


@router.get("/analyses", response_model=Paginated[AnalysisJob])
def list_analyses(request: Request, cursor: Optional[str] = None, user: CurrentUser = Depends(get_user)):
    c = C(request)
    rows, nxt = c.store.page("analysis_jobs", {"user_id": user.id, "kind": "video", "deleted_at": None}, cursor)
    saved = saved_ids_for(c.store, user.id)
    return Paginated[AnalysisJob](items=[job_from_row(r, saved) for r in rows], next_cursor=nxt)


@router.get("/analyses/{aid}", response_model=AnalysisJob)
@router.get("/analyses/{aid}/status", response_model=AnalysisJob)
def get_analysis(aid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    row = own_analysis(c, user.id, aid)
    if c.settings.inline_jobs:
        row = _fail_if_stale(c, row)
    return job_from_row(row, saved_ids_for(c.store, user.id))


@router.get("/analyses/{aid}/report", response_model=Report)
@router.get("/reports/{aid}", response_model=Report)
def get_report(aid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    a = own_analysis(c, user.id, aid)
    if a["status"] != "completed":
        raise ApiError(409, "report_not_ready", "The report is not available until the analysis has completed.")
    share = c.store.find_one("share_links", {"analysis_id": aid, "user_id": user.id, "revoked_at": None})
    return build_report(c.store, a, aid in saved_ids_for(c.store, user.id), share["token"] if share else None)


@router.post("/analyses/{aid}/transcript", response_model=AnalysisJob)
def submit_transcript(aid: str, body: TranscriptRequest, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    a = own_analysis(c, user.id, aid)
    text = body.transcript.strip()
    if len(text) < 20:
        raise ApiError(422, "validation_error", "The transcript is too short to analyse.")
    _check_transcript_size(c, text)
    if a["status"] != "needs_transcript":
        raise ApiError(409, "invalid_state", "This analysis is not waiting for a transcript.")
    _put_user_transcript(c, aid, user.id, text)
    row = c.store.update("analysis_jobs", aid, {"status": "queued", "progress": 15, "stage_message": "Transcript received; queued", "transcript_source": "user_provided",
                                               "error_code": None, "error_message": None, "updated_at": now_iso()})
    c.runner.enqueue(aid)
    return job_from_row(row, saved_ids_for(c.store, user.id))


@router.post("/analyses/{aid}/save", status_code=204)
@router.post("/reports/{aid}/save", status_code=204)
def save(aid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    own_analysis(c, user.id, aid)
    if not c.store.find_one("saved_reports", {"user_id": user.id, "analysis_id": aid}):
        c.store.insert("saved_reports", {"id": new_id(), "user_id": user.id, "analysis_id": aid})
    return Response(status_code=204)


@router.delete("/analyses/{aid}/save", status_code=204)
@router.delete("/reports/{aid}/save", status_code=204)
def unsave(aid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    own_analysis(c, user.id, aid)
    c.store.delete("saved_reports", {"user_id": user.id, "analysis_id": aid})
    return Response(status_code=204)


def _saved_page(c, user, cursor):
    rows, nxt = c.store.page("saved_reports", {"user_id": user.id}, cursor)
    jobs = []
    for r in rows:
        a = c.store.get("analysis_jobs", r["analysis_id"])
        if a and not a.get("deleted_at"):
            jobs.append(job_from_row(a, {a["id"]}))
    return Paginated[AnalysisJob](items=jobs, next_cursor=nxt)


@router.get("/saved", response_model=Paginated[AnalysisJob])
def saved(request: Request, cursor: Optional[str] = None, user: CurrentUser = Depends(get_user)):
    return _saved_page(C(request), user, cursor)


@router.get("/reports", response_model=Paginated[AnalysisJob])
def list_reports(request: Request, saved: bool = False, cursor: Optional[str] = None, user: CurrentUser = Depends(get_user)):
    c = C(request)
    if saved:
        return _saved_page(c, user, cursor)
    rows, nxt = c.store.page("analysis_jobs", {"user_id": user.id, "kind": "video", "status": "completed", "deleted_at": None}, cursor)
    ids = saved_ids_for(c.store, user.id)
    return Paginated[AnalysisJob](items=[job_from_row(r, ids) for r in rows], next_cursor=nxt)


@router.post("/analyses/{aid}/share", response_model=ShareResponse)
def share(aid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    a = own_analysis(c, user.id, aid)
    if a["status"] != "completed":
        raise ApiError(409, "report_not_ready", "Only completed reports can be shared.")
    link = c.store.find_one("share_links", {"analysis_id": aid, "user_id": user.id, "revoked_at": None})
    if not link:
        link = c.store.insert("share_links", {"id": new_id(), "token": secrets.token_urlsafe(24), "analysis_id": aid, "user_id": user.id, "revoked_at": None})
    return ShareResponse(share_token=link["token"])


@router.delete("/analyses/{aid}/share", status_code=204)
def unshare(aid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    own_analysis(c, user.id, aid)
    for l in c.store.find("share_links", {"analysis_id": aid, "user_id": user.id, "revoked_at": None}):
        c.store.update("share_links", l["id"], {"revoked_at": now_iso()})
    return Response(status_code=204)


@router.post("/analyses/{aid}/corrections", status_code=204)
@router.post("/reports/{aid}/corrections", status_code=204)
def correction(aid: str, body: CorrectionRequest, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    own_analysis(c, user.id, aid)
    if body.claim_id and not c.store.find_one("extracted_claims", {"id": body.claim_id, "analysis_id": aid}):
        raise ApiError(404, "not_found", "Claim not found in this report.")
    c.limiter.check("corr:" + user.id, 30)
    c.store.insert("corrections", {
        "id": new_id(), "user_id": user.id, "analysis_id": aid, "claim_id": body.claim_id, "target": body.target, "message": body.message,
        "contact_email": body.contact_email, "status": "open", "resolution_note": None, "resolved_by": None, "updated_at": now_iso()})
    return Response(status_code=204)


@router.post("/claims/check", response_model=ClaimCheckResponse)
async def claim_check(body: ClaimCheckRequest, request: Request, user: CurrentUser = Depends(get_user)):
    """Check a pasted claim (no video). Runs the same pipeline inline; the pasted text is the 'transcript'."""
    import asyncio

    c = C(request)
    text = body.claim_text.strip()
    _check_transcript_size(c, text)
    c.limiter.check("an:u:" + user.id, c.settings.analyses_per_hour_user)
    c.limiter.check("an:ip:" + client_ip(request), c.settings.analyses_per_hour_ip)
    row = await asyncio.to_thread(_new_job, c, user, "claim-check://pasted-text", None, "claim", text, "claim_text", text)
    await c.pipeline.run(row["id"])
    a = c.store.get("analysis_jobs", row["id"])
    if a["status"] != "completed":
        status = 503 if a.get("error_code") == "ai_unavailable" else 502
        raise ApiError(status, a.get("error_code") or "internal", a.get("error_message") or "The claim could not be checked.")
    r = build_report(c.store, a)
    usage(c.store, user.id, "claim_check")
    return ClaimCheckResponse(id=r.id, claims=r.claims, citations=r.citations, limitations=r.limitations, analysis_date=r.analysis_date,
                              evidence_retrieved_at=r.evidence_retrieved_at, ai_provider=r.ai_provider, disclaimer=MEDICAL_DISCLAIMER)
