"""Repository interface. Implementations: LocalStore (SQLite/memory) and PostgrestStore (Supabase)."""
from __future__ import annotations

import base64
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

Row = Dict[str, Any]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


class In:
    def __init__(self, values: List[Any]):
        self.values = list(values)


class Neq:
    def __init__(self, value: Any):
        self.value = value


class NotNull:
    pass


def encode_cursor(offset: int) -> str:
    return base64.urlsafe_b64encode(f"o:{offset}".encode()).decode()


def decode_cursor(cursor: Optional[str]) -> int:
    if not cursor:
        return 0
    try:
        raw = base64.urlsafe_b64decode(cursor.encode()).decode()
        if raw.startswith("o:"):
            return max(0, int(raw[2:]))
    except Exception:
        pass
    return 0


class Store(ABC):
    kind = "abstract"

    @abstractmethod
    def insert(self, table: str, row: Row) -> Row: ...

    @abstractmethod
    def upsert(self, table: str, row: Row) -> Row: ...

    @abstractmethod
    def get(self, table: str, id: str) -> Optional[Row]: ...

    @abstractmethod
    def find(self, table: str, filters: Optional[Dict[str, Any]] = None, order_by: str = "created_at", desc: bool = True,
             limit: Optional[int] = None, offset: int = 0) -> List[Row]: ...

    @abstractmethod
    def update(self, table: str, id: str, patch: Row) -> Optional[Row]: ...

    @abstractmethod
    def delete(self, table: str, filters: Dict[str, Any]) -> int: ...

    @abstractmethod
    def count(self, table: str, filters: Optional[Dict[str, Any]] = None) -> int: ...

    def delete_auth_user(self, user_id: str) -> None:  # overridden for Supabase
        return None

    def ping(self) -> bool:
        return True

    # ---- helpers ----
    def page(self, table: str, filters: Optional[Dict[str, Any]], cursor: Optional[str], limit: int = 20,
             order_by: str = "created_at") -> Tuple[List[Row], Optional[str]]:
        off = decode_cursor(cursor)
        rows = self.find(table, filters, order_by=order_by, desc=True, limit=limit + 1, offset=off)
        nxt = encode_cursor(off + limit) if len(rows) > limit else None
        return rows[:limit], nxt

    def find_one(self, table: str, filters: Dict[str, Any]) -> Optional[Row]:
        rows = self.find(table, filters, limit=1)
        return rows[0] if rows else None
