from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from ..auth import CurrentUser, get_user
from ..deps import C
from ..models import CredentialCheckRequest, CredentialCheckResponse, SupplementCheckRequest, SupplementReport
from ..services.audit import usage
from ..store.base import new_id

router = APIRouter()


@router.post("/credentials/verify", response_model=CredentialCheckResponse)
@router.post("/credentials/check", response_model=CredentialCheckResponse, include_in_schema=False)
async def verify_credential(body: CredentialCheckRequest, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    c.limiter.check("chk:" + user.id, c.settings.checks_per_hour_user)
    res = await c.credentials.check(body)
    c.store.insert("credential_checks", {
        "id": new_id(), "user_id": user.id, "country": body.country.upper(), "status": res.status,
        "request": body.model_dump(), "response": res.model_dump()})
    usage(c.store, user.id, "credential_check", {"country": body.country.upper(), "status": res.status})
    return res


@router.post("/products/check", response_model=SupplementReport)
@router.post("/supplements/check", response_model=SupplementReport, include_in_schema=False)
async def check_product(body: SupplementCheckRequest, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    c.limiter.check("chk:" + user.id, c.settings.checks_per_hour_user)
    rep = await c.supplements.check(body)  # the label image is processed in memory only and never persisted
    c.store.insert("product_checks", {"id": rep.id, "user_id": user.id, "product_name": rep.product_name,
                                      "report": rep.model_dump(), "analysis_version": "pipeline-1.0"})
    usage(c.store, user.id, "product_check")
    return rep
