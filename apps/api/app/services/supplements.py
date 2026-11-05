"""Supplement / product checker. Evidence is retrieved from real sources; interactions are cautions only."""
from __future__ import annotations

import base64
import json
import re
from typing import Dict, List, Optional, Set

from ..ai import AIOutputError, AIProvider, AIUnavailable
from ..ai.prompts import LABEL_SYSTEM, SUPP_SYSTEM
from ..ai.schemas import LabelOut, SupplementEvalOut
from ..config import Settings
from ..errors import ApiError
from ..evidence.base import QueryPlan, RetrievedRecord
from ..evidence.hub import EvidenceHub
from ..evidence.synonyms import expand
from ..labels import MEDICAL_DISCLAIMER
from ..models import (EvidenceCitation, SupplementBenefitAssessment, SupplementCheckRequest, SupplementIngredientFinding,
                      SupplementReport)
from ..store.base import new_id, now_iso
from . import safety

_DOSE = re.compile(r"\b\d+([.,]\d+)?\s?(mg|mcg|µg|ug|g|iu|ml|cfu|%)\b", re.I)
_SKIP = re.compile(r"^(proprietary blend|other ingredients|contains|may contain|serving size|supplement facts|\d+)$", re.I)


def parse_ingredients(text: Optional[str]) -> List[str]:
    out: List[str] = []
    for part in re.split(r"[,;\n•|]+", text or ""):
        p = re.sub(r"\(.*?\)", "", part)
        p = _DOSE.sub("", p)
        p = re.sub(r"\s+", " ", p).strip(" .:-*\t")
        p = re.sub(r"^(and|\&)\s+", "", p, flags=re.I)
        if 2 <= len(p) <= 80 and not _SKIP.match(p) and p.lower() not in {o.lower() for o in out}:
            out.append(p)
    return out[:12]


def split_benefits(text: Optional[str]) -> List[str]:
    parts = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"[\n;•]+|(?<=[.!?])\s+", text or "")]
    return [p for p in parts if len(p) >= 4][:6]


def decode_image(b64: str, max_bytes: int) -> str:
    raw = b64.split(",", 1)[1] if b64.startswith("data:") and "," in b64 else b64
    try:
        data = base64.b64decode(raw, validate=True)
    except Exception:
        raise ApiError(422, "invalid_image", "label_image_base64 is not valid base64.")
    if len(data) > max_bytes:
        raise ApiError(413, "payload_too_large", "The label image is too large.")
    return b64


class SupplementService:
    def __init__(self, ai: AIProvider, hub: EvidenceHub, settings: Settings):
        self.ai, self.hub, self.s = ai, hub, settings

    async def check(self, req: SupplementCheckRequest) -> SupplementReport:
        limitations = [
            "Evidence is retrieved from PubMed and openFDA at the time of the check and reviewed mainly from abstracts and reports.",
            "Interaction notes are cautions to discuss with a clinician or pharmacist, not medical advice. Truveliq never advises starting, stopping or changing medication.",
            "Supplement products vary by batch and manufacturer; Truveliq does not test products or verify label accuracy.",
        ]
        ingredients = parse_ingredients(req.ingredients)
        label_claims: List[str] = []
        if req.label_image_base64:
            img = decode_image(req.label_image_base64, self.s.max_label_image_bytes)
            if self.ai.available:
                try:
                    lab = await self.ai.generate_json(LABEL_SYSTEM, "Read this supplement label.", LabelOut, images_b64=[img], max_retries=1)
                    for i in lab.ingredients:
                        if i.lower() not in {x.lower() for x in ingredients}:
                            ingredients.append(i[:80])
                    label_claims = lab.claims_on_label[:6]
                except (AIOutputError, AIUnavailable):
                    limitations.append("The label image could not be read automatically.")
            else:
                limitations.append("A label image was provided but no AI provider is configured, so it was not read. The image was not stored.")
        ingredients = ingredients[:8]
        if not ingredients:
            limitations.append("No ingredients were provided or readable, so no ingredient evidence was retrieved.")
        benefits = split_benefits(req.claimed_benefits) + [c for c in label_claims if c not in (req.claimed_benefits or "")]
        benefits = benefits[:8]

        # ---- retrieval ----
        retrieved_at = now_iso()
        cits: Dict[str, EvidenceCitation] = {}
        by_ing: Dict[str, List[str]] = {}
        failed: Set[str] = set()
        seen: Dict[tuple, str] = {}
        for ing in ingredients:
            plan = QueryPlan(treatment_terms=expand(ing), mode="supplement", safety_focus=True, free_text=ing)
            out = await self.hub.search(plan, per_source=3, query_text=f"{ing} supplement safety efficacy")
            failed.update(out.errors)
            ids: List[str] = []
            for r in out.records[:6]:
                k = (r.source, r.source_record_id)
                if k not in seen:
                    cid = new_id()
                    seen[k] = cid
                    cits[cid] = _to_citation(cid, r, retrieved_at)
                ids.append(seen[k])
            by_ing[ing] = ids
        if failed:
            limitations.append(f"Some evidence sources could not be reached ({', '.join(sorted(failed))}); missing results are not evidence of absence.")
        links = self.hub.reference_links

        # ---- AI evaluation (optional) ----
        ev: Optional[SupplementEvalOut] = None
        if self.ai.available and (ingredients or benefits):
            payload = {
                "product_name": req.product_name, "ingredients": ingredients, "claimed_benefits": benefits,
                "user_medications_for_caution_only": (req.medications or "")[:500],
                "evidence": [{"id": c.id, "source": c.source, "title": c.title, "study_type": c.study_type, "population": c.population,
                              "sample_size": c.sample_size, "findings": (c.key_findings or "")[:600]} for c in cits.values()],
            }
            try:
                ev = await self.ai.generate_json(SUPP_SYSTEM, f"<user_input>\n{json.dumps(payload)}\n</user_input>", SupplementEvalOut,
                                                 max_retries=self.s.ai_max_retries, max_tokens=3500)
            except AIOutputError:
                limitations.append("Automated interpretation failed; raw retrieved evidence is listed without interpretation.")
            except AIUnavailable:
                limitations.append("The AI provider was unavailable; raw retrieved evidence is listed without interpretation.")
        elif not self.ai.available:
            limitations.append("No AI provider is configured: evidence was retrieved but not interpreted, and interaction screening was not performed.")
        if req.medications and ev is None:
            limitations.append("Medication interaction screening was not performed.")

        valid = set(cits)
        findings: List[SupplementIngredientFinding] = []
        ev_by_name = {e.ingredient.lower(): e for e in (ev.ingredients if ev else [])}
        for ing in ingredients:
            ref = links(ing)
            notes = [f"NIH Office of Dietary Supplements (link only, not retrieved or cited): {ref['nih_ods']}"] if "nih_ods" in ref else []
            e = ev_by_name.get(ing.lower())
            cids = by_ing.get(ing, [])
            if e:
                cited = safety.filter_citation_ids(e.citation_ids, valid) or []
                findings.append(SupplementIngredientFinding(
                    ingredient=ing, evidence_summary=safety.sanitize_text(e.evidence_summary) or "", safety_concerns=safety.sanitize_list(e.safety_concerns),
                    possible_interactions=[_caution(x) for x in safety.sanitize_list(e.possible_interactions)],
                    regulatory_notes=safety.sanitize_list(e.regulatory_notes) + notes, citation_ids=cited))
            else:
                summ = (f"{len(cids)} record(s) were retrieved from public sources but not interpreted." if cids
                        else "No evidence records were retrieved for this ingredient.")
                findings.append(SupplementIngredientFinding(ingredient=ing, evidence_summary=summ, regulatory_notes=notes, citation_ids=cids))

        assessments: List[SupplementBenefitAssessment] = []
        ev_ben = {b.claim_text.strip().lower(): b for b in (ev.benefits if ev else [])}
        for b in benefits:
            e = ev_ben.get(b.strip().lower())
            floor = safety.harm_floor(b)
            if e:
                sup = safety.filter_citation_ids(e.supporting_citation_ids, valid)
                con = safety.filter_citation_ids(e.contradicting_citation_ids, valid)
                cited = sup + [c for c in con if c not in sup]
                evals = {c: {"supports_exact_claim": "yes", "relevance": "medium"} for c in sup}
                evals.update({c: {"supports_exact_claim": "no", "relevance": "medium"} for c in con})
                pops = {c: cits[c].population for c in cited}
                cls, note = safety.enforce_classification(e.classification, cited, evals, pops, len(cits), not cits and bool(failed))
                harm = e.harm_level if safety.harm_rank(e.harm_level) >= safety.harm_rank(floor) else floor
                expl = (safety.sanitize_text(e.explanation) or "") + (f" [Truveliq note: {note}]" if note else "")
                assessments.append(SupplementBenefitAssessment(claim_text=b, classification=cls, explanation=expl, harm_level=harm, citation_ids=cited))  # type: ignore[arg-type]
            else:
                assessments.append(SupplementBenefitAssessment(
                    claim_text=b, classification="unable_to_assess",
                    explanation="This claim was not evaluated because AI interpretation was unavailable; see the retrieved records.",
                    harm_level=floor if floor != "none" else "low", citation_ids=[]))  # type: ignore[arg-type]

        cure = safety.detect_cure_claims(" . ".join([req.claimed_benefits or "", req.product_name] + label_claims))
        warnings = list(safety.sanitize_list(ev.regulatory_warnings)) if ev else []
        if cure:
            warnings.append("Some marketing statements read as disease cure/treatment claims. In the US, dietary supplements may not claim to diagnose, treat, cure or prevent disease; treat such claims with caution.")
        used = {c for f in findings for c in f.citation_ids} | {c for a in assessments for c in a.citation_ids}
        shown = [cits[c] for c in cits if c in used]
        return SupplementReport(
            id=new_id(), product_name=req.product_name, ingredients=findings, benefit_assessments=assessments,
            unsupported_cure_claims=cure, regulatory_warnings=warnings, limitations=limitations, citations=shown,
            created_at=now_iso(), disclaimer=MEDICAL_DISCLAIMER)


def _caution(x: str) -> str:
    return x if re.search(r"clinician|pharmacist|doctor", x, re.I) else x.rstrip(".") + " (a caution only: discuss with a clinician or pharmacist)."


def _to_citation(cid: str, r: RetrievedRecord, retrieved_at: str) -> EvidenceCitation:
    return EvidenceCitation(
        id=cid, source=r.source, title=r.title, authors_or_org=r.authors_or_org, published_date=r.published_date, doi=r.doi,  # type: ignore[arg-type]
        url=r.url, study_type=r.study_type, population=r.population, sample_size=r.sample_size, key_findings=r.key_findings,  # type: ignore[arg-type]
        limitations=r.limitations, retrieved_at=retrieved_at, verified_retrieved=True)
