"""SQLite document store for local dev / tests. Rows are JSON documents keyed by (table, id).

Use path ":memory:" for an ephemeral in-memory store. Thread-safe via a single lock.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
from typing import Any, Dict, List, Optional

from .base import In, Neq, NotNull, Row, Store, new_id, now_iso
from .schema import TABLES, check_row


def _match(row: Row, filters: Optional[Dict[str, Any]]) -> bool:
    for k, v in (filters or {}).items():
        val = row.get(k)
        if isinstance(v, In):
            if val not in v.values:
                return False
        elif isinstance(v, Neq):
            if val == v.value:
                return False
        elif isinstance(v, NotNull):
            if val is None:
                return False
        elif v is None:
            if val is not None:
                return False
        elif val != v:
            return False
    return True


class LocalStore(Store):
    kind = "sqlite"

    def __init__(self, path: str = ":memory:"):
        if path != ":memory:":
            os.makedirs(os.path.dirname(path), exist_ok=True)
        self._lock = threading.RLock()
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._db.execute("CREATE TABLE IF NOT EXISTS docs (tbl TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (tbl, id))")
        self._db.commit()
        if path == ":memory:":
            self.kind = "memory"

    def _all(self, table: str) -> List[Row]:
        cur = self._db.execute("SELECT data FROM docs WHERE tbl = ?", (table,))
        return [json.loads(r[0]) for r in cur.fetchall()]

    def _write(self, table: str, row: Row) -> None:
        self._db.execute("INSERT OR REPLACE INTO docs (tbl, id, data) VALUES (?,?,?)", (table, row["id"], json.dumps(row, default=str)))
        self._db.commit()

    def insert(self, table: str, row: Row) -> Row:
        row = dict(row)
        row.setdefault("id", new_id())
        if "created_at" in TABLES[table]:
            row.setdefault("created_at", now_iso())
        check_row(table, row)
        with self._lock:
            if self._db.execute("SELECT 1 FROM docs WHERE tbl=? AND id=?", (table, row["id"])).fetchone():
                raise ValueError(f"duplicate id in {table}")
            self._write(table, row)
        return row

    def upsert(self, table: str, row: Row) -> Row:
        row = dict(row)
        row.setdefault("id", new_id())
        check_row(table, row)
        with self._lock:
            cur = self.get(table, row["id"]) or {}
            cur.update(row)
            self._write(table, cur)
            return cur

    def get(self, table: str, id: str) -> Optional[Row]:
        with self._lock:
            r = self._db.execute("SELECT data FROM docs WHERE tbl=? AND id=?", (table, id)).fetchone()
        return json.loads(r[0]) if r else None

    def find(self, table, filters=None, order_by="created_at", desc=True, limit=None, offset=0):
        with self._lock:
            rows = [r for r in self._all(table) if _match(r, filters)]
        rows.sort(key=lambda r: (r.get(order_by) is not None, str(r.get(order_by) or "") if not isinstance(r.get(order_by), (int, float)) else r.get(order_by)), reverse=desc)
        rows = rows[offset:]
        return rows[:limit] if limit is not None else rows

    def update(self, table: str, id: str, patch: Row) -> Optional[Row]:
        check_row(table, patch)
        with self._lock:
            cur = self.get(table, id)
            if cur is None:
                return None
            cur.update(patch)
            self._write(table, cur)
            return cur

    def delete(self, table: str, filters: Dict[str, Any]) -> int:
        with self._lock:
            rows = [r for r in self._all(table) if _match(r, filters)]
            for r in rows:
                self._db.execute("DELETE FROM docs WHERE tbl=? AND id=?", (table, r["id"]))
            self._db.commit()
        return len(rows)

    def count(self, table: str, filters=None) -> int:
        with self._lock:
            return sum(1 for r in self._all(table) if _match(r, filters))
