"""Retrieval ranking. Keyword scoring always works; embedding rerank is used only when an
embedding provider key exists, and degrades silently to keyword scoring on any failure."""
from __future__ import annotations

import hashlib
import json
import math
import re
from abc import ABC, abstractmethod
from typing import Dict, List, Optional

from .. import net
from ..config import Settings
from ..store.base import Store, new_id, now_iso
from ..store.base import In
from .base import RetrievedRecord

_STOP = set("the a an of and or in on for to with is are was were be by as at from that this it its not no".split())
_DESIGN_BONUS = {
    "systematic review": 0.35, "meta-analysis": 0.35, "randomized controlled trial": 0.3, "clinical trial": 0.2,
    "observational study": 0.1, "regulatory drug label": 0.15,
}


def tokens(text: str) -> List[str]:
    return [t for t in re.findall(r"[a-z0-9][a-z0-9\-]+", (text or "").lower()) if t not in _STOP and len(t) > 2]


def keyword_score(query: str, rec: RetrievedRecord) -> float:
    q = set(tokens(query))
    if not q:
        return 0.0
    title = set(tokens(rec.title))
    body = set(tokens((rec.abstract or "") + " " + (rec.key_findings or "")))
    s = 1.0 * len(q & title) / len(q) + 0.6 * len(q & body) / len(q)
    st = (rec.study_type or "").lower()
    s += max([v for k, v in _DESIGN_BONUS.items() if k in st] or [0.0])
    if rec.population == "human":
        s += 0.1
    return s


class Reranker(ABC):
    name = "keyword"

    @abstractmethod
    async def rerank(self, query: str, records: List[RetrievedRecord]) -> List[RetrievedRecord]: ...


class KeywordReranker(Reranker):
    async def rerank(self, query, records):
        return sorted(records, key=lambda r: keyword_score(query, r), reverse=True)


def cosine(a: List[float], b: List[float]) -> float:
    na, nb = math.sqrt(sum(x * x for x in a)), math.sqrt(sum(x * x for x in b))
    return sum(x * y for x, y in zip(a, b)) / (na * nb) if na and nb else 0.0


class OpenAIEmbeddingReranker(Reranker):
    name = "openai-embeddings"

    def __init__(self, settings: Settings, store: Optional[Store] = None):
        self.s = settings
        self.store = store
        self.fallback = KeywordReranker()

    async def _embed(self, texts: List[str]) -> List[List[float]]:
        r = await net.safe_post(
            "https://api.openai.com/v1/embeddings",
            json={"model": self.s.openai_embedding_model, "input": texts},
            headers={"Authorization": f"Bearer {self.s.openai_api_key}"},
        )
        r.raise_for_status()
        return [d["embedding"] for d in sorted(r.json()["data"], key=lambda d: d["index"])]

    async def rerank(self, query, records):
        if len(records) < 2:
            return records
        try:
            texts = [f"{r.title}\n{(r.abstract or r.key_findings or '')[:1200]}" for r in records]
            hashes = [hashlib.sha256(t.encode()).hexdigest() for t in texts]
            cached: Dict[str, List[float]] = {}
            if self.store is not None:
                for row in self.store.find("evidence_embeddings", {"content_hash": In(hashes)}, limit=len(hashes) * 2):
                    try:
                        cached[row["content_hash"]] = json.loads(row["embedding"]) if isinstance(row["embedding"], str) else row["embedding"]
                    except Exception:
                        pass
            missing = [i for i, h in enumerate(hashes) if h not in cached]
            vecs = await self._embed([query] + [texts[i] for i in missing])
            qv = vecs[0]
            for i, v in zip(missing, vecs[1:]):
                cached[hashes[i]] = v
                if self.store is not None:
                    try:
                        self.store.upsert("evidence_embeddings", {
                            "id": new_id(), "source": records[i].source, "source_record_id": records[i].source_record_id,
                            "content_hash": hashes[i], "content": texts[i][:2000], "embedding": json.dumps(v), "created_at": now_iso(),
                        })
                    except Exception:
                        pass
            scored = [(0.7 * cosine(qv, cached[h]) + 0.3 * keyword_score(query, r), r) for h, r in zip(hashes, records)]
            return [r for _, r in sorted(scored, key=lambda x: x[0], reverse=True)]
        except Exception:
            return await self.fallback.rerank(query, records)


def build_reranker(s: Settings, store: Optional[Store] = None) -> Reranker:
    if s.embedding_provider == "openai" and s.openai_api_key:
        return OpenAIEmbeddingReranker(s, store)
    return KeywordReranker()
