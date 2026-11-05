from __future__ import annotations

import hmac
from typing import Optional

from fastapi import APIRouter, Header, Request

from ..deps import C
from ..errors import ApiError
from ..watch.jobs import JOBS, run_job

router = APIRouter()


@router.post("/internal/cron/{job}", include_in_schema=True)
async def cron(job: str, request: Request, x_cron_secret: Optional[str] = Header(default=None)):
    """Machine endpoint, not user-callable: requires header X-Cron-Secret == CRON_SECRET (constant-time compare). Disabled when CRON_SECRET is unset."""
    c = C(request)
    secret = c.settings.cron_secret
    if not secret:
        raise ApiError(404, "not_found", "Not found.")  # disabled: indistinguishable from a missing route
    if not x_cron_secret or not hmac.compare_digest(x_cron_secret.encode(), secret.encode()):
        raise ApiError(403, "forbidden", "Forbidden.")
    if job not in JOBS:
        raise ApiError(404, "not_found", "Unknown job.")
    return {"job": job, "result": await run_job(c, job)}
