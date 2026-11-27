"""Authentication: Supabase JWT (ES256/RS256 via the project JWKS, or legacy HS256 secret). Dev bearer `dev:<email>` ONLY when TRUVEXA_ENV=development."""
from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from typing import Any, Dict, Optional

import jwt
from fastapi import Depends, Request

from .config import Settings
from .errors import ApiError
from .models import NotificationPreferences
from .store.base import Row, Store, now_iso

DEV_NS = uuid.UUID("6f1c3a0e-5b7d-4c55-9a53-3b1f0d6e2a11")


@dataclass
class CurrentUser:
    id: str
    email: str
    role: str
    plan: str
    row: Row


_JWKS: Dict[str, jwt.PyJWKClient] = {}


def _decode_supabase(settings: Settings, token: str) -> Dict[str, Any]:
    """Pick the verification key from the token's algorithm. The two paths never share a key,
    and the JWKS URL comes only from server configuration (never from the token)."""
    alg = jwt.get_unverified_header(token).get("alg")
    if alg in ("ES256", "RS256") and settings.supabase_url:
        url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
        client = _JWKS.get(url)
        if client is None:
            client = _JWKS[url] = jwt.PyJWKClient(url, cache_keys=True, timeout=10)
        key = client.get_signing_key_from_jwt(token).key
        return jwt.decode(token, key, algorithms=[alg], audience="authenticated",
                          issuer=f"{settings.supabase_url}/auth/v1", options={"require": ["exp", "sub"]})
    if alg == "HS256" and settings.supabase_jwt_secret:
        return jwt.decode(token, settings.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated",
                          options={"require": ["exp", "sub"]})
    raise jwt.InvalidAlgorithmError("Unsupported token algorithm for this configuration.")


def _bearer(request: Request) -> Optional[str]:
    h = request.headers.get("authorization", "")
    if h.lower().startswith("bearer "):
        return h[7:].strip()
    return None


def ensure_profile(store: Store, uid: str, email: str, role: str = "user") -> Row:
    row = store.get("profiles", uid)
    if row:
        return row
    try:
        store.upsert("users", {"id": uid, "email": email, "created_at": now_iso(), "last_seen_at": now_iso()})
    except Exception:
        pass  # the signup trigger normally creates it
    row = store.upsert("profiles", {
        "id": uid, "email": email, "display_name": None, "role": role, "plan": "free", "suspended": False,
        "preferences": NotificationPreferences().model_dump(), "created_at": now_iso(), "updated_at": now_iso()})
    return row


def authenticate(settings: Settings, store: Store, token: Optional[str]) -> CurrentUser:
    if not token:
        raise ApiError(401, "unauthorized", "Missing bearer token.")
    if token.startswith("dev:"):
        if not settings.dev_auth_allowed:
            raise ApiError(401, "unauthorized", "Development tokens are not accepted in this environment.")
        email = token[4:].strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise ApiError(401, "unauthorized", "Invalid dev token.")
        uid = str(uuid.uuid5(DEV_NS, email))
        role = "admin" if re.search(r"\+admin@", email) else "user"
        row = ensure_profile(store, uid, email, role)
    else:
        if not (settings.supabase_jwt_secret or settings.supabase_url):
            raise ApiError(401, "unauthorized", "Authentication is not configured.")
        try:
            claims = _decode_supabase(settings, token)
        except jwt.PyJWTError:
            raise ApiError(401, "unauthorized", "Invalid or expired token.")
        uid, email = claims["sub"], (claims.get("email") or "")
        row = ensure_profile(store, uid, email)
    if row.get("suspended"):
        raise ApiError(403, "account_suspended", "This account has been suspended.")
    return CurrentUser(id=uid, email=row.get("email") or email, role=row.get("role") or "user", plan=row.get("plan") or "free", row=row)


def get_user(request: Request) -> CurrentUser:
    c = request.app.state.c
    return authenticate(c.settings, c.store, _bearer(request))


def require_roles(*roles: str):
    def dep(user: CurrentUser = Depends(get_user)) -> CurrentUser:
        if user.role not in roles:
            raise ApiError(403, "forbidden", "You do not have permission to do this.")
        return user
    return dep


require_admin = require_roles("admin")
require_reviewer = require_roles("admin", "reviewer")


def optional_user(request: Request) -> Optional[CurrentUser]:
    """None when no Authorization header; an invalid token is still a 401."""
    tok = _bearer(request)
    if not tok:
        return None
    c = request.app.state.c
    return authenticate(c.settings, c.store, tok)
