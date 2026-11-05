"""PubMed via NCBI E-utilities (esearch + efetch). https://www.ncbi.nlm.nih.gov/books/NBK25497/"""
from __future__ import annotations

import asyncio
import re
import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional

from .. import net
from ..config import Settings
from .base import EvidenceClient, QueryPlan, RetrievedRecord

BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
_TYPE_PRIORITY = [
    "Systematic Review", "Meta-Analysis", "Randomized Controlled Trial", "Clinical Trial", "Controlled Clinical Trial",
    "Observational Study", "Cohort Studies", "Comparative Study", "Review", "Case Reports", "Editorial", "Letter",
]
_SAMPLE_RES = [
    re.compile(r"\b[nN]\s*=\s*([\d,]{1,9})\b"),
    re.compile(r"\b([\d,]{2,9})\s+(?:participants|patients|subjects|adults|women|men|children|individuals|volunteers|people)\b", re.I),
]


_LOCKS: Dict[int, asyncio.Lock] = {}


def _quote(t: str) -> str:
    t = t.replace('"', "")
    return f'"{t}"' if " " in t or "-" in t else t


def build_term(plan: QueryPlan) -> str:
    groups = []
    for terms in (plan.treatment_terms, plan.condition_terms):
        if terms:
            groups.append("(" + " OR ".join(_quote(t) for t in terms[:4]) + ")")
    if plan.outcome_terms and not plan.condition_terms:
        groups.append("(" + " OR ".join(_quote(t) for t in plan.outcome_terms[:3]) + ")")
    if plan.safety_focus:
        groups.append("(safety OR adverse OR toxicity OR interaction)")
    if not groups:
        return plan.free_text
    return " AND ".join(groups)


def parse_sample_size(text: str) -> Optional[int]:
    for rx in _SAMPLE_RES:
        m = rx.search(text or "")
        if m:
            try:
                n = int(m.group(1).replace(",", ""))
                if 2 <= n <= 5_000_000:
                    return n
            except ValueError:
                pass
    return None


def _text(el: Optional[ET.Element]) -> str:
    return "".join(el.itertext()).strip() if el is not None else ""


def parse_efetch(xml_text: str) -> List[RetrievedRecord]:
    root = ET.fromstring(xml_text)
    out: List[RetrievedRecord] = []
    for art in root.findall(".//PubmedArticle"):
        pmid = _text(art.find(".//MedlineCitation/PMID"))
        if not pmid:
            continue
        title = _text(art.find(".//Article/ArticleTitle"))
        parts = []
        for ab in art.findall(".//Article/Abstract/AbstractText"):
            label = ab.get("Label")
            parts.append((f"{label}: " if label else "") + _text(ab))
        abstract = "\n".join(p for p in parts if p.strip())
        authors = [
            (_text(a.find("LastName")) + " " + _text(a.find("Initials"))).strip()
            for a in art.findall(".//Article/AuthorList/Author")
            if a.find("LastName") is not None
        ]
        authors_s = ", ".join(authors[:3]) + (" et al." if len(authors) > 3 else "") if authors else None
        pd = art.find(".//Article/Journal/JournalIssue/PubDate")
        date = None
        if pd is not None:
            y, m, d = _text(pd.find("Year")), _text(pd.find("Month")), _text(pd.find("Day"))
            date = "-".join(x for x in (y, m, d) if x) or _text(pd.find("MedlineDate")) or None
        doi = None
        for aid in art.findall(".//PubmedData/ArticleIdList/ArticleId"):
            if aid.get("IdType") == "doi":
                doi = _text(aid)
        ptypes = [_text(p) for p in art.findall(".//Article/PublicationTypeList/PublicationType")]
        stype = next((t for t in _TYPE_PRIORITY if t in ptypes), ptypes[0] if ptypes else None)
        mesh = {_text(m).lower() for m in art.findall(".//MeshHeadingList/MeshHeading/DescriptorName")}
        human, animal = "humans" in mesh, "animals" in mesh
        pop = "mixed" if human and animal else "human" if human else "animal" if animal else "unknown"
        concl = ""
        for ab in art.findall(".//Article/Abstract/AbstractText"):
            if (ab.get("Label") or "").upper() in ("CONCLUSION", "CONCLUSIONS"):
                concl = _text(ab)
        findings = (concl or abstract)[:700] or None
        out.append(
            RetrievedRecord(
                source="pubmed", source_record_id=pmid, title=title or f"PubMed record {pmid}",
                url=f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/", authors_or_org=authors_s, published_date=date, doi=doi,
                study_type=stype.lower() if stype else None, population=pop, sample_size=parse_sample_size(abstract),
                key_findings=findings,
                limitations="Abstract-level information only; sample size (if shown) is parsed automatically from the abstract." if abstract else "No abstract available in the record.",
                abstract=abstract or None,
            )
        )
    return out


class PubMedClient(EvidenceClient):
    id = "pubmed"
    name = "PubMed (NCBI E-utilities)"
    homepage = "https://pubmed.ncbi.nlm.nih.gov/"

    def __init__(self, settings: Settings):
        self.s = settings
        self._delay = 0.12 if settings.ncbi_api_key else 0.36

    def _params(self, extra: Dict[str, Any]) -> Dict[str, Any]:
        p = {"db": "pubmed", "tool": "truveliq"}
        if self.s.ncbi_email:
            p["email"] = self.s.ncbi_email
        if self.s.ncbi_api_key:
            p["api_key"] = self.s.ncbi_api_key
        p.update(extra)
        return p

    async def _get(self, path: str, params: Dict[str, Any]):
        async with self._lock_for():
            r = await net.safe_get(f"{BASE}/{path}", params=self._params(params), timeout=20.0)
            await asyncio.sleep(self._delay)
        r.raise_for_status()
        return r

    def _lock_for(self):
        loop = asyncio.get_running_loop()
        lk = _LOCKS.get(id(loop))
        if lk is None:
            lk = _LOCKS[id(loop)] = asyncio.Lock()
        return lk

    async def search(self, plan: QueryPlan, limit: int = 5) -> List[RetrievedRecord]:
        term = build_term(plan)
        if not term.strip():
            return []
        r = await self._get("esearch.fcgi", {"term": term, "retmax": limit * 2, "sort": "relevance", "retmode": "json"})
        ids = r.json().get("esearchresult", {}).get("idlist", [])
        if not ids:
            return []
        r2 = await self._get("efetch.fcgi", {"id": ",".join(ids), "retmode": "xml"})
        return parse_efetch(r2.text)
