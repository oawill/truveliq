"""Duplicate detection: DOI, PMID/NCT id (source id), normalized URL, then title hash."""
from __future__ import annotations

import hashlib
import re
from typing import Optional
from urllib.parse import urlsplit

from .connectors.base import RawItem


def norm_doi(doi: Optional[str]) -> Optional[str]:
    if not doi:
        return None
    d = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", doi.strip(), flags=re.I).lower().rstrip(". ")
    return d or None


def norm_url(url: str) -> str:
    p = urlsplit(url.strip())
    host = (p.hostname or "").lower().removeprefix("www.")
    path = re.sub(r"/+$", "", p.path)
    return f"{host}{path}".lower()


def title_hash(title: str) -> str:
    t = re.sub(r"[^a-z0-9 ]+", " ", (title or "").lower())
    return hashlib.sha256(" ".join(t.split()).encode()).hexdigest()


def find_duplicate(store, item: RawItem) -> tuple:
    """Return (original_row | None, exact: bool). exact => same source+id (skip silently)."""
    same = store.find_one("research_updates", {"source": item.source, "source_id": item.source_id, "duplicate_of": None})
    if same:
        return same, True
    doi = norm_doi(item.doi)
    if doi:
        r = store.find_one("research_updates", {"doi": doi, "duplicate_of": None})
        if r:
            return r, False
    r = store.find_one("research_updates", {"url_norm": norm_url(item.url), "duplicate_of": None})
    if r:
        return r, False
    r = store.find_one("research_updates", {"title_hash": title_hash(item.title), "duplicate_of": None})
    if r:
        return r, False
    return None, False
