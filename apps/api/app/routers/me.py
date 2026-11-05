from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response

from ..auth import CurrentUser, get_user
from ..deps import C
from ..models import NotificationPreferences, MePatch, NotificationPreferencesPatch, UserProfile
from ..services import accounts
from ..store.base import now_iso

router = APIRouter()


def _profile(row) -> UserProfile:
    return UserProfile(id=row["id"], email=row.get("email") or "", display_name=row.get("display_name"), role=row.get("role") or "user",
                       plan=row.get("plan") or "free", preferences=NotificationPreferences(**(row.get("preferences") or {})),
                       created_at=row["created_at"])


@router.get("/me", response_model=UserProfile)
def me(user: CurrentUser = Depends(get_user)):
    return _profile(user.row)


@router.patch("/me", response_model=UserProfile)
def patch_me(body: MePatch, request: Request, user: CurrentUser = Depends(get_user)):
    row = C(request).store.update("profiles", user.id, {"display_name": (body.display_name or "").strip() or None, "updated_at": now_iso()})
    return _profile(row)


@router.patch("/me/preferences", response_model=UserProfile)
def patch_prefs(body: NotificationPreferencesPatch, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    prefs = {**NotificationPreferences().model_dump(), **(user.row.get("preferences") or {}), **body.model_dump(exclude_none=True)}
    row = c.store.update("profiles", user.id, {"preferences": prefs, "updated_at": now_iso()})
    return _profile(row)


@router.get("/me/export")
def export(request: Request, user: CurrentUser = Depends(get_user)):
    return accounts.export_user(C(request).store, user.id)


@router.delete("/me", status_code=204)
def delete_me(request: Request, user: CurrentUser = Depends(get_user)):
    accounts.delete_user(C(request).store, user.id)
    return Response(status_code=204)
