from __future__ import annotations

from ...store.base import Store, new_id, now_iso
from .seed_data import SEED, assert_valid


def seed_directory(store: Store) -> int:
    """Idempotent. Inserts names/aliases/category/ingredients only; no evidence, no claims, no stats."""
    assert_valid()
    if store.count("supplements") > 0:
        return 0
    n = 0
    for slug, name, aliases, category, ings in SEED:
        sid = new_id()
        store.insert("supplements", {"id": sid, "slug": slug, "name": name, "aliases": aliases, "category": category, "typical_marketed_uses": [],
                                     "review_status": "none", "last_evidence_review": None, "updated_at": now_iso(), "deleted_at": None})
        for i in ings:
            store.insert("supplement_ingredients", {"id": new_id(), "supplement_id": sid, "name": i})
        n += 1
    return n
