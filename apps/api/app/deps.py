from __future__ import annotations


from fastapi import Request

from .container import Container
from .errors import ApiError
from .store.base import Row


def C(request: Request) -> Container:
    return request.app.state.c


def own_analysis(c: Container, user_id: str, aid: str) -> Row:
    a = c.store.get("analysis_jobs", aid)
    if not a or a.get("user_id") != user_id or a.get("deleted_at"):
        raise ApiError(404, "not_found", "Analysis not found.")
    return a
