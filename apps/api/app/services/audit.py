from __future__ import annotations

from typing import Any, Optional

from ..store.base import Store, new_id, now_iso


def audit(store: Store, actor: Any, action: str, target_type: str, target_id: Optional[str], before: Any = None,
          after: Any = None, ip: Optional[str] = None) -> None:
    store.insert("audit_logs", {
        "id": new_id(), "actor_id": actor.id, "actor_email": actor.email, "action": action, "target_type": target_type,
        "target_id": target_id, "before_state": before, "after_state": after, "ip": ip, "created_at": now_iso()})


def usage(store: Store, user_id: str, kind: str, meta: Optional[dict] = None) -> None:
    try:
        store.insert("usage_events", {"id": new_id(), "user_id": user_id, "kind": kind, "meta": meta or {}, "created_at": now_iso()})
    except Exception:
        pass
