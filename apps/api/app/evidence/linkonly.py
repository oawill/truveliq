"""Sources with no stable public API that Truveliq integrates. They are exposed as source-health
entries and link-only references. They NEVER produce citation records (nothing is fetched)."""
from __future__ import annotations

from typing import List
from urllib.parse import quote_plus

from ..models import EvidenceSourceStatus
from .base import EvidenceClient, QueryPlan, RetrievedRecord


class LinkOnlySource(EvidenceClient):
    link_only = True

    def __init__(self, id: str, name: str, homepage: str, search_url: str, note: str):
        self.id, self.name, self.homepage, self._search_url, self._note = id, name, homepage, search_url, note

    async def search(self, plan: QueryPlan, limit: int = 5) -> List[RetrievedRecord]:
        return []  # intentionally: no records are ever fabricated

    def reference_link(self, query: str) -> str:
        return self._search_url.format(q=quote_plus(query))

    async def health(self) -> EvidenceSourceStatus:
        return EvidenceSourceStatus(id=self.id, name=self.name, status="unknown", last_checked_at=None, latency_ms=None, note=self._note)


def default_link_only() -> List[LinkOnlySource]:
    return [
        LinkOnlySource("nih_ods", "NIH Office of Dietary Supplements (link-only)", "https://ods.od.nih.gov/",
                       "https://ods.od.nih.gov/Search.aspx?q={q}",
                       "No stable public data API integrated; Truveliq links to ODS fact sheets but does not copy or cite them as retrieved records."),
        LinkOnlySource("nccih", "NIH National Center for Complementary and Integrative Health (link-only)", "https://www.nccih.nih.gov/",
                       "https://www.nccih.nih.gov/search?q={q}",
                       "No stable public data API integrated; NCCIH pages are offered as reference links only, not retrieved records."),
        LinkOnlySource("who", "World Health Organization (link-only)", "https://www.who.int/",
                       "https://www.who.int/search?query={q}",
                       "No stable public evidence API integrated; WHO pages are offered as reference links only, not retrieved records."),
    ]
