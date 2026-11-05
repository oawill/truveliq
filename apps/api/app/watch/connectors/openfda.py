"""openFDA food enforcement (recall) reports filtered to dietary supplements. CAERS (voluntary adverse-event reports) is NOT ingested
as alerts: those reports are unverified and are not regulatory notices; CAERS stays in the on-demand evidence retrieval (Phase 1/2)."""
from __future__ import annotations

from datetime import date, timedelta
from typing import List, Optional

from ... import net
from .base import FetchResult, RawItem, SourceConnector, SupplementQuery

URL = "https://api.fda.gov/food/enforcement.json"


class OpenFDAEnforcementConnector(SourceConnector):
    source = "fda"
    key_suffix = "openfda"
    name = "openFDA food enforcement reports (dietary supplements)"
    method = "openFDA /food/enforcement.json (report_date cursor)"

    def __init__(self, lookback_days: int = 120):
        self.lookback = lookback_days

    async def fetch(self, queries: List[SupplementQuery], cursor: Optional[str], limit: int = 50) -> FetchResult:
        since = cursor or (date.today() - timedelta(days=self.lookback)).strftime("%Y%m%d")
        search = f'product_description:"dietary supplement" AND report_date:[{since} TO 99991231]'
        res = FetchResult(queries=[search], new_cursor=since)
        r = await net.safe_get(URL, params={"search": search, "limit": min(limit, 100), "sort": "report_date:desc"}, timeout=25.0)
        if r.status_code == 404:  # openFDA: no matches
            return res
        r.raise_for_status()
        newest = since
        for rec in r.json().get("results", []):
            rn = rec.get("recall_number")
            if not rn:
                continue
            rd = rec.get("report_date") or ""
            newest = max(newest, rd) if rd else newest
            res.items.append(RawItem(
                source="fda", source_id=rn, kind="notice", title=f"{rec.get('recalling_firm', 'Firm')}: {str(rec.get('product_description', ''))[:110]}",
                url=f"https://api.fda.gov/food/enforcement.json?search=recall_number:%22{rn}%22", authors_or_org="U.S. Food and Drug Administration",
                published_date=f"{rd[:4]}-{rd[4:6]}-{rd[6:8]}" if len(rd) == 8 else None, query=search,
                extra={"reason": rec.get("reason_for_recall", ""), "product_description": rec.get("product_description", ""),
                       "firm": rec.get("recalling_firm", ""), "classification": rec.get("classification"), "recall_status": rec.get("status"),
                       "jurisdiction": "US", "event_id": rec.get("event_id")}))
        res.new_cursor = newest
        return res
