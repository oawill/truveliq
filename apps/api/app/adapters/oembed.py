from __future__ import annotations

from typing import Any, Dict, Optional

from .. import net
from .base import Metadata


async def oembed(endpoint: str, url: str, extra: Optional[Dict[str, Any]] = None) -> Metadata:
    """Call an allow-listed oEmbed endpoint. The user URL is only a query parameter, never fetched."""
    params: Dict[str, Any] = {"url": url, "format": "json"}
    params.update(extra or {})
    try:
        r = await net.safe_get(endpoint, params=params, timeout=8.0)
        if r.status_code != 200:
            return Metadata(available=False, note=f"oEmbed returned {r.status_code}")
        d = r.json()
        return Metadata(title=d.get("title"), author=d.get("author_name"), thumbnail_url=d.get("thumbnail_url"), available=True)
    except Exception as e:  # network / host / JSON
        return Metadata(available=False, note=f"oEmbed unavailable ({type(e).__name__})")
