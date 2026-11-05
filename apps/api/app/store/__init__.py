from __future__ import annotations

from ..config import Settings
from .base import In, Neq, NotNull, Store, new_id, now_iso  # noqa: F401
from .local import LocalStore
from .postgrest import PostgrestStore


def build_store(s: Settings) -> Store:
    if s.use_supabase:
        return PostgrestStore(s.supabase_url, s.supabase_service_role_key)
    if s.store == "memory":
        return LocalStore(":memory:")
    return LocalStore(s.sqlite_path)
