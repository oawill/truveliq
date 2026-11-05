from __future__ import annotations

from typing import List, Optional

from .base import FetchResult, SourceConnector, SourceNotAvailable, SupplementQuery


class PendingConnector(SourceConnector):
    """A source with no functioning official machine-readable access. It is NEVER reported as connected."""

    def __init__(self, source: str, name: str, method: str, reason: str):
        self.source, self.name, self.method, self.pending_reason = source, name, method, reason

    async def fetch(self, queries: List[SupplementQuery], cursor: Optional[str], limit: int = 50) -> FetchResult:
        raise SourceNotAvailable(self.pending_reason)


def default_pending() -> List[PendingConnector]:
    return [
        PendingConnector(
            "nih_ods", "NIH Office of Dietary Supplements", "link-only",
            "ODS documents a fact-sheet API at ods.od.nih.gov/api, but requests to it (and to its RSS) returned HTTP 403 from our servers when tested "
            "(automated access is blocked), so it is not integrated. Truveliq links to ODS fact sheets only."),
        PendingConnector(
            "nccih", "NIH National Center for Complementary and Integrative Health", "link-only",
            "No official RSS/API feed was found: the candidate feed URLs we tried returned HTTP 404. Link-only references are used."),
    ]
