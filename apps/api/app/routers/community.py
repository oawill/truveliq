from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Request, Response

from ..auth import CurrentUser, get_user, require_reviewer
from ..community_models import (AdverseEventInput, AdverseEventResponse, CommunityReportInput, Experience, ExperienceInput, ExperiencePatch,
                                MyExperience, SafetyGuidance, SupplementProfile, SupplementSummary)
from ..deps import C
from ..errors import ApiError
from ..models import Paginated
from ..ratelimit import client_ip
from ..services.audit import audit, usage
from ..services.community.guidance import guidance_for
from ..services.community.service import CommunityService
from ..store.base import decode_cursor, encode_cursor, new_id, now_iso

router = APIRouter()


def svc(request: Request) -> CommunityService:
    return CommunityService(C(request))


# ---------------- public directory ----------------
@router.get("/supplements", response_model=Paginated[SupplementSummary])
def list_supplements(request: Request, q: Optional[str] = None, cursor: Optional[str] = None):
    s = svc(request)
    rows, counts = s.search(q), s._counts()
    off = decode_cursor(cursor)
    page = rows[off : off + 24]
    return Paginated[SupplementSummary](items=[s.summary(r, counts) for r in page], next_cursor=encode_cursor(off + 24) if len(rows) > off + 24 else None)


@router.get("/supplements/{slug}", response_model=SupplementProfile)
def get_supplement(slug: str, request: Request):
    s = svc(request)
    return s.profile(s.sup_by_slug(slug))


@router.get("/supplements/{slug}/experiences", response_model=Paginated[Experience])
def supplement_experiences(slug: str, request: Request, outcome: Optional[str] = None, cursor: Optional[str] = None):
    s = svc(request)
    sup = s.sup_by_slug(slug)
    if outcome and outcome not in ("improved", "no_change", "worsened", "unsure"):
        raise ApiError(422, "validation_error", "Unknown outcome filter.")
    flt = {"supplement_slug": sup["slug"], "status": "published", "deleted_at": None}
    if outcome:
        flt["outcome"] = outcome
    rows, nxt = s.store.page("supplement_experiences", flt, cursor, 20)  # newest first; never ranked by positivity or count
    return Paginated[Experience](items=s.public_view(rows), next_cursor=nxt)


@router.get("/community/experiences", response_model=Paginated[Experience])
def feed(request: Request, outcome: Optional[str] = None, cursor: Optional[str] = None):
    s = svc(request)
    if outcome and outcome not in ("improved", "no_change", "worsened", "unsure"):
        raise ApiError(422, "validation_error", "Unknown outcome filter.")
    flt = {"status": "published", "deleted_at": None}
    if outcome:
        flt["outcome"] = outcome
    rows, nxt = s.store.page("supplement_experiences", flt, cursor, 20)
    return Paginated[Experience](items=s.public_view(rows), next_cursor=nxt)


@router.get("/community/safety-guidance", response_model=SafetyGuidance)
def safety_guidance(country: str = "XX", severity: Optional[str] = None):
    return guidance_for(country, severity)


@router.post("/supplements/{slug}/refresh-evidence")
async def refresh_evidence(slug: str, request: Request, user: CurrentUser = Depends(require_reviewer)):
    c = C(request)
    s = svc(request)
    sup = s.sup_by_slug(slug)
    c.limiter.check("refresh:" + user.id, 30)
    hist = await c.matcher.refresh(sup, user.id)
    audit(c.store, user, "supplement.refresh_evidence", "supplement", sup["id"], None, {"status": hist["status"], "retrieved_count": hist["retrieved_count"]}, client_ip(request))
    return {"id": hist["id"], "status": hist["status"], "message": hist["message"], "retrieved_count": hist["retrieved_count"], "ai_provider": hist.get("ai_provider"),
            "created_at": hist["created_at"], "profile": s.profile(c.store.get("supplements", sup["id"])).model_dump()}


# ---------------- authenticated community ----------------
@router.post("/community/experiences", status_code=201, response_model=MyExperience)
async def create_experience(body: ExperienceInput, request: Request, user: CurrentUser = Depends(get_user)):
    return await svc(request).create(user, body, client_ip(request))


@router.get("/community/my-experiences", response_model=List[MyExperience])
def my_experiences(request: Request, user: CurrentUser = Depends(get_user)):
    s = svc(request)
    rows = s.store.find("supplement_experiences", {"author_id": user.id, "deleted_at": None}, limit=500)
    return s.my_view(rows)


@router.patch("/community/experiences/{eid}", response_model=MyExperience)
async def edit_experience(eid: str, body: ExperiencePatch, request: Request, user: CurrentUser = Depends(get_user)):
    return await svc(request).edit(user, eid, body, client_ip(request))


@router.delete("/community/experiences/{eid}", status_code=204)
def delete_experience(eid: str, request: Request, user: CurrentUser = Depends(get_user)):
    svc(request).delete(user, eid)
    return Response(status_code=204)


@router.post("/community/experiences/{eid}/report", status_code=204)
def report_experience(eid: str, body: CommunityReportInput, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    c.limiter.check("rep:" + user.id, c.settings.community_actions_per_hour_user)
    e = c.store.get("supplement_experiences", eid)
    if not e or e.get("deleted_at") or e["status"] != "published":
        raise ApiError(404, "not_found", "Experience not found.")
    if e["author_id"] == user.id:
        raise ApiError(409, "invalid_state", "You cannot report your own experience; edit or delete it instead.")
    if not c.store.find_one("community_reports", {"reporter_id": user.id, "experience_id": eid}):
        c.store.insert("community_reports", {"id": new_id(), "reporter_id": user.id, "experience_id": eid, "reason": body.reason, "details": body.details,
                                             "status": "open", "note": None, "resolved_by": None, "updated_at": now_iso()})
        reporters = {r["reporter_id"] for r in c.store.find("community_reports", {"experience_id": eid})}
        if len(reporters) >= 3:  # several independent reports: hold for human review (content is kept, not altered)
            c.store.update("supplement_experiences", eid, {"status": "pending_review", "updated_at": now_iso(),
                                                           "screening_flags": list(dict.fromkeys((e.get("screening_flags") or []) + ["multiple user reports"]))})
            c.store.insert("moderation_actions", {"id": new_id(), "experience_id": eid, "actor_id": None, "action": "auto_hold",
                                                  "note": "Held automatically after reports from 3 different users.",
                                                  "before_state": {"status": "published"}, "after_state": {"status": "pending_review"}})
    return Response(status_code=204)


@router.post("/community/adverse-events", status_code=201, response_model=AdverseEventResponse)
def adverse_event(body: AdverseEventInput, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    c.limiter.check("ae:" + user.id, 10)
    if body.experience_id:
        e = c.store.get("supplement_experiences", body.experience_id)
        if not e or e.get("deleted_at") or (e["author_id"] != user.id and e["status"] != "published"):
            raise ApiError(404, "not_found", "Experience not found.")
    rid = new_id()
    c.store.insert("experience_adverse_events", {
        "id": rid, "author_id": user.id, "experience_id": body.experience_id, "supplement_slug": body.supplement_slug, "supplement_name": body.supplement_name,
        "description": body.description, "severity": body.severity, "country": body.country.upper(), "seen_clinician": body.seen_clinician, "deleted_at": None})
    usage(c.store, user.id, "adverse_event_reported", {"severity": body.severity})
    return AdverseEventResponse(id=rid, guidance=guidance_for(body.country, body.severity))
