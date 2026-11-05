"""EvidenceHub: runs all real clients concurrently, tolerates per-source failure, records source health."""
from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from ..config import Settings
from ..models import EvidenceSourceStatus
from ..store.base import Store, now_iso
from .base import EvidenceClient, QueryPlan, RetrievedRecord
from .clinicaltrials import ClinicalTrialsClient
from .linkonly import LinkOnlySource, default_link_only
from .openfda import OpenFDAClient
from .pubmed import PubMedClient
from .rerank import Reranker, build_reranker


@dataclass
class SearchOutcome:
    records: List[RetrievedRecord] = field(default_factory=list)
    errors: Dict[str, str] = field(default_factory=dict)  # source id -> error
    sources_ok: List[str] = field(default_factory=list)

    @property
    def all_failed(self) -> bool:
        return bool(self.errors) and not self.sources_ok


class EvidenceHub:
    def __init__(self, clients: List[EvidenceClient], link_only: Optional[List[LinkOnlySource]] = None,
                 reranker: Optional[Reranker] = None, store: Optional[Store] = None, per_source_timeout: float = 25.0):
        self.clients = clients
        self.link_only = link_only or []
        self.reranker = reranker
        self.store = store
        self.timeout = per_source_timeout
        self._health: Dict[str, EvidenceSourceStatus] = {}
        self._last_full_check = 0.0

    async def _one(self, c: EvidenceClient, plan: QueryPlan, limit: int):
        t0 = time.monotonic()
        try:
            recs = await asyncio.wait_for(c.search(plan, limit), self.timeout)
            self._record(c, "operational", t0, None)
            return c.id, recs, None
        except Exception as e:
            self._record(c, "down", t0, f"{type(e).__name__}: {str(e)[:100]}")
            return c.id, [], f"{type(e).__name__}: {str(e)[:100]}"

    def _record(self, c: EvidenceClient, status: str, t0: float, note: Optional[str]) -> None:
        st = EvidenceSourceStatus(id=c.id, name=c.name, status=status, last_checked_at=now_iso(),  # type: ignore[arg-type]
                                  latency_ms=int((time.monotonic() - t0) * 1000), note=note)
        self._health[c.id] = st
        if self.store is not None:
            try:
                self.store.upsert("evidence_sources", {**st.model_dump(), "kind": "api", "homepage": c.homepage})
            except Exception:
                pass

    async def search(self, plan: QueryPlan, per_source: int = 5, query_text: Optional[str] = None) -> SearchOutcome:
        results = await asyncio.gather(*[self._one(c, plan, per_source) for c in self.clients])
        out = SearchOutcome()
        seen = set()
        for cid, recs, err in results:
            if err:
                out.errors[cid] = err
            else:
                out.sources_ok.append(cid)
            for r in recs:
                key = (r.source, r.source_record_id)
                if key not in seen:
                    seen.add(key)
                    out.records.append(r)
        if self.reranker and out.records:
            out.records = await self.reranker.rerank(query_text or plan.text, out.records)
        return out

    def reference_links(self, query: str) -> Dict[str, str]:
        return {s.id: s.reference_link(query) for s in self.link_only}

    async def statuses(self, refresh: bool = False, max_age_s: float = 300.0) -> List[EvidenceSourceStatus]:
        if refresh or time.monotonic() - self._last_full_check > max_age_s:
            res = await asyncio.gather(*[c.health() for c in self.clients], return_exceptions=True)
            for c, st in zip(self.clients, res):
                if isinstance(st, EvidenceSourceStatus):
                    self._health[c.id] = st
                    if self.store is not None:
                        try:
                            self.store.upsert("evidence_sources", {**st.model_dump(), "kind": "api", "homepage": c.homepage})
                        except Exception:
                            pass
            self._last_full_check = time.monotonic()
        out = [self._health.get(c.id) or EvidenceSourceStatus(id=c.id, name=c.name) for c in self.clients]
        for s in self.link_only:
            out.append(EvidenceSourceStatus(id=s.id, name=s.name, status="unknown", note=s._note))
        return out


def build_hub(s: Settings, store: Optional[Store] = None) -> EvidenceHub:
    return EvidenceHub(
        [PubMedClient(s), ClinicalTrialsClient(), OpenFDAClient()],
        link_only=default_link_only(),
        reranker=build_reranker(s, store),
        store=store,
    )
