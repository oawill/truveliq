from __future__ import annotations

from datetime import date, timedelta
from typing import List, Optional

from ...config import Settings
from ...evidence.pubmed import PubMedClient, _quote, parse_efetch
from .base import FetchResult, RawItem, SourceConnector, SupplementQuery


class PubMedConnector(SourceConnector):
    source = "pubmed"
    name = "PubMed (NCBI E-utilities)"
    method = "NCBI E-utilities esearch + efetch (entry-date cursor)"

    def __init__(self, settings: Settings, lookback_days: int = 30):
        self.s = settings
        self.client = PubMedClient(settings)
        self.lookback = lookback_days

    @staticmethod
    def term(q: SupplementQuery) -> str:
        names = " OR ".join(_quote(t) for t in q.terms[:4])
        return f"({names}) AND (supplement OR supplementation OR \"dietary supplements\"[MeSH Terms])"

    async def fetch(self, queries: List[SupplementQuery], cursor: Optional[str], limit: int = 50) -> FetchResult:
        since = cursor or (date.today() - timedelta(days=self.lookback)).strftime("%Y/%m/%d")
        res = FetchResult(new_cursor=date.today().strftime("%Y/%m/%d"))
        seen = set()
        for q in queries:
            term = self.term(q)
            res.queries.append(term)
            r = await self.client._get("esearch.fcgi", {"term": term, "retmax": min(limit, 20), "sort": "date", "retmode": "json",
                                                       "datetype": "edat", "mindate": since, "maxdate": "3000"})
            ids = [i for i in r.json().get("esearchresult", {}).get("idlist", []) if i not in seen]
            seen.update(ids)
            if not ids:
                continue
            x = await self.client._get("efetch.fcgi", {"id": ",".join(ids), "retmode": "xml"})
            for rec in parse_efetch(x.text):
                res.items.append(RawItem(source="pubmed", source_id=rec.source_record_id, title=rec.title, url=rec.url, authors_or_org=rec.authors_or_org,
                                         published_date=rec.published_date, doi=rec.doi, study_type=rec.study_type, population=rec.population,
                                         sample_size=rec.sample_size, abstract=rec.abstract, query=term))
        return res
