from __future__ import annotations

from datetime import date, timedelta
from typing import List, Optional

from ... import net
from ...evidence.clinicaltrials import URL, parse_studies
from .base import FetchResult, RawItem, SourceConnector, SupplementQuery


class ClinicalTrialsConnector(SourceConnector):
    source = "clinicaltrials"
    name = "ClinicalTrials.gov (API v2)"
    method = "ClinicalTrials.gov API v2 (LastUpdatePostDate cursor)"

    def __init__(self, lookback_days: int = 30):
        self.lookback = lookback_days

    async def fetch(self, queries: List[SupplementQuery], cursor: Optional[str], limit: int = 50) -> FetchResult:
        since = cursor or (date.today() - timedelta(days=self.lookback)).isoformat()
        res = FetchResult(new_cursor=date.today().isoformat())
        for q in queries:
            term = " OR ".join(q.terms[:3])
            res.queries.append(f"intr:{term} since {since}")
            r = await net.safe_get(URL, params={"query.intr": term, "filter.advanced": f"AREA[LastUpdatePostDate]RANGE[{since},MAX]",
                                                "pageSize": min(limit, 20), "format": "json"}, timeout=25.0)
            r.raise_for_status()
            for rec in parse_studies(r.json()):
                res.items.append(RawItem(source="clinicaltrials", source_id=rec.source_record_id, title=rec.title, url=rec.url, authors_or_org=rec.authors_or_org,
                                         published_date=rec.published_date, study_type=rec.study_type, population=rec.population, sample_size=rec.sample_size,
                                         abstract=rec.abstract, query=res.queries[-1]))
        return res
