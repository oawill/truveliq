"""ClinicalTrials.gov API v2. https://clinicaltrials.gov/data-api/api"""
from __future__ import annotations

from typing import Any, Dict, List

from .. import net
from .base import EvidenceClient, QueryPlan, RetrievedRecord

URL = "https://clinicaltrials.gov/api/v2/studies"


def parse_studies(data: Dict[str, Any]) -> List[RetrievedRecord]:
    out: List[RetrievedRecord] = []
    for st in data.get("studies", []):
        ps = st.get("protocolSection", {})
        idm = ps.get("identificationModule", {})
        nct = idm.get("nctId")
        if not nct:
            continue
        status = ps.get("statusModule", {})
        design = ps.get("designModule", {})
        info = design.get("designInfo", {}) or {}
        enroll = (design.get("enrollmentInfo") or {}).get("count")
        summary = (ps.get("descriptionModule") or {}).get("briefSummary", "")
        stype = " ".join(x for x in [(info.get("allocation") or "").lower().replace("_", "-"), (design.get("studyType") or "").lower()] if x) or None
        sponsor = ((ps.get("sponsorCollaboratorsModule") or {}).get("leadSponsor") or {}).get("name")
        date = (status.get("startDateStruct") or {}).get("date")
        out.append(
            RetrievedRecord(
                source="clinicaltrials", source_record_id=nct, title=idm.get("briefTitle") or idm.get("officialTitle") or nct,
                url=f"https://clinicaltrials.gov/study/{nct}", authors_or_org=sponsor, published_date=date, doi=None,
                study_type=(f"registered {stype} trial" if stype else "registered trial"), population="human",
                sample_size=int(enroll) if isinstance(enroll, (int, float)) else None,
                key_findings=(f"Overall status: {status.get('overallStatus', 'unknown')}. Results posted: "
                              f"{'yes' if st.get('hasResults') else 'no'}. " + summary[:450]).strip(),
                limitations="A registry entry describes a planned or ongoing study; registration alone is not evidence that a treatment works.",
                abstract=summary or None,
            )
        )
    return out


class ClinicalTrialsClient(EvidenceClient):
    id = "clinicaltrials"
    name = "ClinicalTrials.gov (API v2)"
    homepage = "https://clinicaltrials.gov/"

    async def search(self, plan: QueryPlan, limit: int = 5) -> List[RetrievedRecord]:
        params: Dict[str, Any] = {"pageSize": limit, "format": "json"}
        if plan.treatment_terms:
            params["query.intr"] = " OR ".join(plan.treatment_terms[:3])
        if plan.condition_terms:
            params["query.cond"] = " OR ".join(plan.condition_terms[:3])
        if "query.intr" not in params and "query.cond" not in params:
            if not plan.free_text:
                return []
            params["query.term"] = plan.free_text
        r = await net.safe_get(URL, params=params, timeout=20.0)
        r.raise_for_status()
        return parse_studies(r.json())
