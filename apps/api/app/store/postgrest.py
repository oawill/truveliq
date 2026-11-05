"""Supabase / PostgREST implementation (service-role key, server-side only).

Authorization is enforced by the API layer (owner checks) AND by RLS for any
client that talks to Supabase directly. The service role bypasses RLS, so every
query made on behalf of a user MUST filter by user_id in the service layer.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

import httpx

from .base import In, Neq, NotNull, Row, Store, new_id, now_iso
from .schema import TABLES, check_row


class StoreError(Exception):
    pass


def _q(v: Any) -> str:
    s = str(v)
    if isinstance(v, bool):
        s = "true" if v else "false"
    return s


def _filter_params(filters: Optional[Dict[str, Any]]) -> Dict[str, str]:
    p: Dict[str, str] = {}
    for k, v in (filters or {}).items():
        if isinstance(v, In):
            inner = ",".join('"' + _q(x).replace('"', '\\"') + '"' for x in v.values)
            p[k] = f"in.({inner})"
        elif isinstance(v, Neq):
            p[k] = f"neq.{_q(v.value)}"
        elif isinstance(v, NotNull):
            p[k] = "not.is.null"
        elif v is None:
            p[k] = "is.null"
        else:
            p[k] = f"eq.{_q(v)}"
    return p


class PostgrestStore(Store):
    kind = "supabase"

    def __init__(self, url: str, service_key: str, client: Optional[httpx.Client] = None):
        self.url = url.rstrip("/")
        self.key = service_key
        self.http = client or httpx.Client(timeout=20.0)

    def _h(self, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
        h = {"apikey": self.key, "Authorization": f"Bearer {self.key}", "Content-Type": "application/json"}
        h.update(extra or {})
        return h

    def _req(self, method: str, table: str, **kw) -> httpx.Response:
        r = self.http.request(method, f"{self.url}/rest/v1/{table}", **kw)
        if r.status_code >= 400:
            raise StoreError(f"{method} {table} -> {r.status_code}: {r.text[:300]}")
        return r

    def insert(self, table: str, row: Row) -> Row:
        row = dict(row)
        row.setdefault("id", new_id())
        if "created_at" in TABLES[table]:
            row.setdefault("created_at", now_iso())
        check_row(table, row)
        r = self._req("POST", table, json=row, headers=self._h({"Prefer": "return=representation"}))
        data = r.json()
        return data[0] if data else row

    def upsert(self, table: str, row: Row) -> Row:
        row = dict(row)
        row.setdefault("id", new_id())
        check_row(table, row)
        r = self._req("POST", table, json=row, headers=self._h({"Prefer": "resolution=merge-duplicates,return=representation"}))
        data = r.json()
        return data[0] if data else row

    def get(self, table: str, id: str) -> Optional[Row]:
        r = self._req("GET", table, params={"id": f"eq.{id}", "limit": "1"}, headers=self._h())
        d = r.json()
        return d[0] if d else None

    def find(self, table, filters=None, order_by="created_at", desc=True, limit=None, offset=0):
        params = _filter_params(filters)
        params["order"] = f"{order_by}.{'desc' if desc else 'asc'}.nullslast"
        if limit is not None:
            params["limit"] = str(limit)
        if offset:
            params["offset"] = str(offset)
        return self._req("GET", table, params=params, headers=self._h()).json()

    def update(self, table: str, id: str, patch: Row) -> Optional[Row]:
        check_row(table, patch)
        r = self._req("PATCH", table, params={"id": f"eq.{id}"}, json=patch, headers=self._h({"Prefer": "return=representation"}))
        d = r.json()
        return d[0] if d else None

    def delete(self, table: str, filters: Dict[str, Any]) -> int:
        if not filters:
            raise StoreError("refusing unfiltered delete")
        r = self._req("DELETE", table, params=_filter_params(filters), headers=self._h({"Prefer": "return=representation"}))
        return len(r.json())

    def count(self, table: str, filters=None) -> int:
        params = _filter_params(filters)
        params["select"] = "id"
        r = self._req("GET", table, params=params, headers=self._h({"Prefer": "count=exact", "Range-Unit": "items", "Range": "0-0"}))
        cr = r.headers.get("content-range", "*/0")
        try:
            return int(cr.split("/")[-1])
        except ValueError:
            return 0

    def delete_auth_user(self, user_id: str) -> None:
        r = self.http.delete(f"{self.url}/auth/v1/admin/users/{user_id}", headers=self._h())
        if r.status_code >= 400 and r.status_code != 404:
            raise StoreError(f"auth user delete failed: {r.status_code}")

    def ping(self) -> bool:
        try:
            self._req("GET", "profiles", params={"limit": "1", "select": "id"}, headers=self._h())
            return True
        except Exception:
            return False
