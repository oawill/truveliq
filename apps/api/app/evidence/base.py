from __future__ import annotations

import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List, Optional

from ..models import EvidenceSourceStatus
from ..store.base import now_iso


@dataclass
class QueryPlan:
    """Normalised, source-agnostic description of what to look for."""

    treatment_terms: List[str] = field(default_factory=list)  # each item = a synonym group member
    condition_terms: List[str] = field(default_factory=list)
    outcome_terms: List[str] = field(default_factory=list)
    free_text: str = ""
    mode: str = "claim"  # claim | supplement
    safety_focus: bool = False

    @property
    def text(self) -> str:
        parts = self.treatment_terms[:1] + self.condition_terms[:1] + self.outcome_terms[:1]
        return " ".join(parts) or self.free_text


@dataclass
class RetrievedRecord:
    source: str  # pubmed | clinicaltrials | openfda | ...
    source_record_id: str
    title: str
    url: str
    authors_or_org: Optional[str] = None
    published_date: Optional[str] = None
    doi: Optional[str] = None
    study_type: Optional[str] = None
    population: str = "unknown"
    sample_size: Optional[int] = None
    key_findings: Optional[str] = None
    limitations: Optional[str] = None
    abstract: Optional[str] = None


class EvidenceClient(ABC):
    id = ""
    name = ""
    link_only = False
    homepage = ""

    @abstractmethod
    async def search(self, plan: QueryPlan, limit: int = 5) -> List[RetrievedRecord]:
        """Return records actually fetched from the source. Raise on transport/API failure."""

    async def health(self) -> EvidenceSourceStatus:
        t0 = time.monotonic()
        try:
            await self.search(QueryPlan(treatment_terms=["vitamin d"], condition_terms=["health"], mode="claim"), limit=1)
            return EvidenceSourceStatus(id=self.id, name=self.name, status="operational", last_checked_at=now_iso(),
                                        latency_ms=int((time.monotonic() - t0) * 1000), note=None)
        except Exception as e:
            return EvidenceSourceStatus(id=self.id, name=self.name, status="down", last_checked_at=now_iso(),
                                        latency_ms=int((time.monotonic() - t0) * 1000), note=f"{type(e).__name__}: {str(e)[:120]}")
