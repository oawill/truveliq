"""openFDA: drug labels, drug/food enforcement (recalls), and food adverse events (CAERS - includes
dietary supplements). https://open.fda.gov/apis/ . openFDA returns 404 for 'no matches'."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from .. import net
from .base import EvidenceClient, QueryPlan, RetrievedRecord

BASE = "https://api.fda.gov"


def _q(s: str) -> str:
    return '"' + s.replace('"', "").replace("\\", "") + '"'


def _first(v: Any) -> str:
    if isinstance(v, list):
        return str(v[0]) if v else ""
    return str(v or "")


def parse_label(data: Dict[str, Any]) -> List[RetrievedRecord]:
    out = []
    for r in data.get("results", []):
        ofda = r.get("openfda", {})
        name = _first(ofda.get("brand_name")) or _first(ofda.get("generic_name")) or "Drug label"
        sid = r.get("set_id") or r.get("id")
        if not sid:
            continue
        ind = _first(r.get("indications_and_usage"))[:400]
        warn = _first(r.get("boxed_warning") or r.get("warnings"))[:300]
        out.append(RetrievedRecord(
            source="openfda", source_record_id=f"label:{sid}", title=f"FDA drug label: {name}",
            url=f"https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid={sid}", authors_or_org=_first(ofda.get("manufacturer_name")) or "U.S. FDA label data",
            published_date=r.get("effective_time"), study_type="regulatory drug label", population="human",
            key_findings=(f"Labeled indications: {ind} " if ind else "") + (f"Warnings: {warn}" if warn else "") or None,
            limitations="A drug label describes FDA-approved uses; it says nothing about unapproved uses.",
        ))
    return out


def parse_enforcement(data: Dict[str, Any], kind: str) -> List[RetrievedRecord]:
    out = []
    for r in data.get("results", []):
        rn = r.get("recall_number")
        if not rn:
            continue
        out.append(RetrievedRecord(
            source="openfda", source_record_id=f"enf-{kind}:{rn}", title=f"FDA {kind} recall {rn}: {str(r.get('product_description', ''))[:120]}",
            url=f"{BASE}/{kind}/enforcement.json?search=recall_number:{_q(rn)}", authors_or_org=r.get("recalling_firm"),
            published_date=r.get("report_date"), study_type="regulatory enforcement report", population="unknown",
            key_findings=f"Classification: {r.get('classification', 'n/a')}. Reason: {str(r.get('reason_for_recall', ''))[:400]}",
            limitations="Describes a specific product/lot recall, not the general ingredient.",
        ))
    return out


def parse_caers(data: Dict[str, Any]) -> List[RetrievedRecord]:
    out = []
    for r in data.get("results", []):
        rn = r.get("report_number")
        if not rn:
            continue
        reactions = ", ".join((r.get("reactions") or [])[:6])
        prods = ", ".join(p.get("name_brand", "") for p in (r.get("products") or [])[:3])
        out.append(RetrievedRecord(
            source="openfda", source_record_id=f"caers:{rn}", title=f"FDA adverse event report (CAERS) {rn}: {prods}"[:200],
            url=f"{BASE}/food/event.json?search=report_number:{_q(rn)}", authors_or_org="U.S. FDA CAERS (voluntary reports)",
            published_date=r.get("date_created"), study_type="adverse event report (voluntary)", population="human",
            key_findings=f"Reported reactions: {reactions or 'not listed'}. Outcomes: {', '.join(r.get('outcomes') or []) or 'not listed'}.",
            limitations="Voluntary, unverified reports; they do not establish that the product caused the reaction.",
        ))
    return out


class OpenFDAClient(EvidenceClient):
    id = "openfda"
    name = "openFDA (drug labels, recalls, adverse events)"
    homepage = "https://open.fda.gov/"

    async def _get(self, path: str, search: str, limit: int) -> Optional[Dict[str, Any]]:
        r = await net.safe_get(f"{BASE}/{path}", params={"search": search, "limit": limit}, timeout=15.0)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        return r.json()

    async def search(self, plan: QueryPlan, limit: int = 5) -> List[RetrievedRecord]:
        names = [t for t in plan.treatment_terms[:2] if t]
        if not names:
            return []
        out: List[RetrievedRecord] = []
        name = names[0]
        d = await self._get("drug/label.json", f"openfda.generic_name:{_q(name)}+openfda.brand_name:{_q(name)}", 2)
        if d:
            out += parse_label(d)
        if plan.mode == "supplement" or plan.safety_focus:
            d = await self._get("food/event.json", f"products.name_brand:{_q(name)}", 3)
            if d:
                out += parse_caers(d)
            d = await self._get("food/enforcement.json", f"product_description:{_q(name)}", 2)
            if d:
                out += parse_enforcement(d, "food")
        d = await self._get("drug/enforcement.json", f"product_description:{_q(name)}", 2)
        if d:
            out += parse_enforcement(d, "drug")
        return out[: max(limit, 1) * 2]

    async def health(self):
        from ..models import EvidenceSourceStatus
        from ..store.base import now_iso
        import time

        t0 = time.monotonic()
        try:
            r = await net.safe_get(f"{BASE}/drug/label.json", params={"limit": 1}, timeout=10.0)
            ok = r.status_code == 200
            return EvidenceSourceStatus(id=self.id, name=self.name, status="operational" if ok else "degraded", last_checked_at=now_iso(),
                                        latency_ms=int((time.monotonic() - t0) * 1000), note=None if ok else f"HTTP {r.status_code}")
        except Exception as e:
            return EvidenceSourceStatus(id=self.id, name=self.name, status="down", last_checked_at=now_iso(),
                                        latency_ms=int((time.monotonic() - t0) * 1000), note=type(e).__name__)
