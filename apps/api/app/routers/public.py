from __future__ import annotations

import re

from fastapi import APIRouter, Request, Response

from .. import __version__
from ..deps import C
from ..errors import ApiError
from ..models import PersonalDataRequest, Report
from ..ratelimit import client_ip
from ..services.reports import build_report
from ..store.base import new_id, now_iso

router = APIRouter()
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@router.get("/health")
def health(request: Request):
    s = C(request).settings
    return {"status": "ok", "env": s.env, "version": __version__}


@router.get("/shared/{token}", response_model=Report)
def shared(token: str, request: Request):
    c = C(request)
    link = c.store.find_one("share_links", {"token": token})
    if not link or link.get("revoked_at"):
        raise ApiError(404, "not_found", "This shared report does not exist or is no longer shared.")
    a = c.store.get("analysis_jobs", link["analysis_id"])
    if not a or a.get("deleted_at") or a["status"] != "completed":
        raise ApiError(404, "not_found", "This shared report does not exist or is no longer shared.")
    return build_report(c.store, a, is_saved=False, share_token=None)  # retracted reports are served WITH the retraction notice


@router.post("/personal-data-requests", status_code=204)
def personal_data_request(body: PersonalDataRequest, request: Request):
    c = C(request)
    if not _EMAIL.match(body.contact_email):
        raise ApiError(422, "validation_error", "A valid contact email is required.")
    c.limiter.check("pdr:" + client_ip(request), c.settings.public_posts_per_hour_ip)
    c.store.insert("personal_data_requests", {
        "id": new_id(), "user_id": None, "kind": body.kind, "subject_name": body.subject_name, "details": body.details,
        "contact_email": body.contact_email, "status": "open", "resolution_note": None, "created_at": now_iso(), "updated_at": now_iso()})
    return Response(status_code=204)
