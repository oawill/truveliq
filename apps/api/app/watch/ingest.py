"""Incremental ingestion: per-connector cursor on research_ingestion_runs, retry with backoff, timeout, a run record per attempt."""
from __future__ import annotations

import asyncio
import logging
from typing import Dict, List, Optional

from ..config import Settings
from ..store.base import Row, Store, new_id, now_iso
from . import alerts
from .connectors.base import SourceConnector, SourceNotAvailable, SupplementQuery
from .dedupe import find_duplicate, norm_doi, norm_url, title_hash
from .matching import load_directory

log = logging.getLogger("truveliq.watch")


class IngestionService:
    def __init__(self, store: Store, connectors: List[SourceConnector], settings: Settings):
        self.store, self.connectors, self.s = store, connectors, settings

    # ---------- queries ----------
    def build_queries(self) -> List[SupplementQuery]:
        """Directory supplements (name, aliases, ingredients). Followed supplements are queried first."""
        followed = {s["supplement_slug"] for s in self.store.find("evidence_watch_subscriptions", {"deleted_at": None}) if s.get("supplement_slug")}
        d = load_directory(self.store)
        d.sort(key=lambda x: (x["slug"] not in followed, x["name"].lower()))
        return [SupplementQuery(slug=x["slug"], terms=x["terms"]) for x in d][:100]

    # ---------- cursor ----------
    def last_cursor(self, key: str) -> Optional[str]:
        r = self.store.find("research_ingestion_runs", {"source": key, "status": "succeeded"}, order_by="started_at", desc=True, limit=1)
        return r[0]["cursor_after"] if r else None

    def connectors_for(self, source: str) -> List[SourceConnector]:
        return [c for c in self.connectors if source in (c.source, c.key)]

    # ---------- runs ----------
    async def run_all(self, triggered_by: str = "cron") -> List[Row]:
        out = []
        for c in self.connectors:
            if c.pending_reason:
                continue
            r = await self.run_connector(c, triggered_by)
            if r:
                out.append(r)
        return out

    async def run_source(self, source: str, triggered_by: str = "admin") -> List[Row]:
        out = []
        for c in self.connectors_for(source):
            if c.pending_reason:
                continue
            r = await self.run_connector(c, triggered_by)
            if r:
                out.append(r)
        return out

    async def run_connector(self, c: SourceConnector, triggered_by: str) -> Optional[Row]:
        """Up to ingest_max_attempts attempts; each attempt is its own run row. A crashing connector never raises out of here."""
        last: Optional[Row] = None
        for attempt in range(1, self.s.ingest_max_attempts + 1):
            cursor = self.last_cursor(c.key)
            run = self.store.insert("research_ingestion_runs", {
                "id": new_id(), "source": c.key, "status": "running", "attempt": attempt, "triggered_by": triggered_by, "started_at": now_iso(),
                "cursor_before": cursor, "queries": [], "items_fetched": 0, "items_new": 0, "items_duplicate": 0, "items_skipped": 0})
            try:
                queries = await asyncio.to_thread(self.build_queries)
                res = await asyncio.wait_for(c.fetch(queries, cursor), self.s.ingest_timeout_s)
                counts = await asyncio.to_thread(self._store_items, c, res, run["id"])
                last = self.store.update("research_ingestion_runs", run["id"], {
                    "status": "succeeded", "finished_at": now_iso(), "cursor_after": res.new_cursor or cursor, "queries": res.queries[:60],
                    "items_fetched": len(res.items), "message": res.message, **counts})
                return last
            except SourceNotAvailable as e:
                self.store.update("research_ingestion_runs", run["id"], {"status": "failed", "finished_at": now_iso(), "error": str(e)[:500]})
                return None
            except Exception as e:  # network, parse, timeout: recorded, retried, never propagated
                err = f"{type(e).__name__}: {str(e)[:300]}"
                log.warning("ingest %s attempt %s failed: %s", c.key, attempt, err)
                last = self.store.update("research_ingestion_runs", run["id"], {"status": "failed", "finished_at": now_iso(), "error": err})
                if attempt < self.s.ingest_max_attempts and self.s.ingest_backoff_base_s > 0:
                    await asyncio.sleep(self.s.ingest_backoff_base_s * (2 ** (attempt - 1)))
        return last

    def _store_items(self, c: SourceConnector, res, run_id: str) -> Dict[str, int]:
        directory = load_directory(self.store)
        new = dup = skipped = 0
        for it in res.items:
            if it.kind == "notice":
                r = alerts.process_notice(self.store, it, directory, run_id, self.s.alert_active_days)
                new += r == "new"
                dup += r == "duplicate"
                skipped += r == "skipped"
                continue
            orig, exact = find_duplicate(self.store, it)
            if exact:
                dup += 1
                continue  # same source record seen before: nothing to store
            self.store.insert("research_updates", {
                "id": new_id(), "source": it.source, "source_id": it.source_id, "title": it.title[:500], "authors_or_org": it.authors_or_org,
                "published_date": it.published_date, "doi": norm_doi(it.doi), "url": it.url, "url_norm": norm_url(it.url), "title_hash": title_hash(it.title),
                "study_type": it.study_type, "population": it.population, "sample_size": it.sample_size, "abstract": (it.abstract or "")[:4000] or None,
                "matched_supplement_slugs": [], "change_type": "new_research", "note": "Awaiting relevance matching.", "retrieved_at": now_iso(),
                "provenance": {"source": it.source, "query": it.query, "ingestion_run_id": run_id}, "duplicate_of": orig["id"] if orig else None,
                "processed": bool(orig), "appraised": False, "notified": bool(orig), "created_at": now_iso()})
            if orig:
                dup += 1
            else:
                new += 1
        return {"items_new": new, "items_duplicate": dup, "items_skipped": skipped}

    # ---------- source status (truthful) ----------
    def source_statuses(self) -> List[Dict]:
        by_source: Dict[str, List[SourceConnector]] = {}
        for c in self.connectors:
            by_source.setdefault(c.source, []).append(c)
        out = []
        for src, cs in by_source.items():
            pend = [c for c in cs if c.pending_reason]
            real = [c for c in cs if not c.pending_reason]
            runs = [r for c in real for r in self.store.find("research_ingestion_runs", {"source": c.key}, order_by="started_at", desc=True, limit=50)]
            runs.sort(key=lambda r: r["started_at"], reverse=True)
            last_run = runs[0]["started_at"] if runs else None
            succ = [r for r in runs if r["status"] == "succeeded"]
            last_ok = succ[0]["finished_at"] if succ else None
            total = sum(r.get("items_new") or 0 for r in succ)
            if not real:
                status, note = "pending", pend[0].pending_reason
            else:
                latest = {}
                for r in runs:
                    latest.setdefault(r["source"], r)
                failed = [r for r in latest.values() if r["status"] == "failed"]
                if failed:
                    status, note = "error", f"Last error: {failed[0]['error']}" + (f" (last success {last_ok})" if last_ok else " (no successful run yet)")
                elif latest and all(r["status"] == "succeeded" for r in latest.values()) and len(latest) == len(real):
                    status, note = "connected", None
                elif succ:
                    status, note = "connected", "Some connectors for this source have not completed a run yet."
                else:
                    status, note = "pending", "No ingestion run has completed yet; this source is not reported as connected until one succeeds."
                if pend:
                    note = ((note + " ") if note else "") + " ".join(p.pending_reason or "" for p in pend)
            out.append({"source": src, "name": " + ".join(c.name for c in cs if not c.pending_reason) or cs[0].name, "status": status,
                        "method": "; ".join(dict.fromkeys(c.method for c in cs)), "last_run_at": last_run, "last_success_at": last_ok,
                        "items_ingested_total": total, "note": note})
        return out
