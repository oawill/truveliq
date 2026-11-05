"""SourceConnector interface for incremental monitoring of official sources."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class SupplementQuery:
    slug: str
    terms: List[str]  # name, aliases, ingredients (most specific first)


@dataclass
class RawItem:
    source: str  # MonitoredSource id
    source_id: str  # PMID, NCT id, recall number, URL slug...
    title: str
    url: str
    kind: str = "research"  # research | notice
    authors_or_org: Optional[str] = None
    published_date: Optional[str] = None
    doi: Optional[str] = None
    study_type: Optional[str] = None
    population: str = "unknown"
    sample_size: Optional[int] = None
    abstract: Optional[str] = None
    query: Optional[str] = None  # provenance: the query that found it
    extra: Dict[str, Any] = field(default_factory=dict)  # notices: reason text, product description, firm, status, jurisdiction...


@dataclass
class FetchResult:
    items: List[RawItem] = field(default_factory=list)
    new_cursor: Optional[str] = None
    queries: List[str] = field(default_factory=list)
    message: Optional[str] = None


class SourceNotAvailable(Exception):
    """The source has no functioning official machine-readable access (never retried)."""


class SourceConnector(ABC):
    source = ""  # MonitoredSource
    key_suffix = ""
    name = ""
    method = ""
    pending_reason: Optional[str] = None  # set => status 'pending' with this reason; no runs are attempted

    @property
    def key(self) -> str:
        """Unique connector id (several connectors may share one MonitoredSource, e.g. FDA)."""
        return f"{self.source}:{self.key_suffix}" if self.key_suffix else self.source

    @abstractmethod
    async def fetch(self, queries: List[SupplementQuery], cursor: Optional[str], limit: int = 50) -> FetchResult:
        """Return items newer than `cursor` (opaque string owned by the connector). Raise on transport/API failure."""
