from __future__ import annotations

from typing import List

from fastapi import APIRouter, Request

from ..deps import C
from ..models import EvidenceSourceStatus

router = APIRouter()


@router.get("/evidence/sources", response_model=List[EvidenceSourceStatus])
async def sources(request: Request):
    return await C(request).hub.statuses()
