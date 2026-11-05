"""Evidence matching for supplements/experiences. Reuses Phase 1 retrieval hub + AI abstraction.
Rules: LLM may cite only retrieved ids; no retrieval or no AI = honest 'no review', never invented content;
strength is capped deterministically from the cited records' properties."""
from __future__ import annotations

import json
import re
from typing import Dict, List, Optional

from ...ai import AIOutputError, AIProvider, AIUnavailable
from ...ai.prompts import BENEFIT_SYSTEM, SUPP_EVIDENCE_SYSTEM
from ...ai.schemas import BenefitExtractOut, SupplementEvidenceOut
from ...community_models import EvidenceNote
from ...config import Settings
from ...evidence.base import QueryPlan, RetrievedRecord
from ...evidence.hub import EvidenceHub
from ...evidence.rerank import tokens
from ...evidence.synonyms import expand
from ...store.base import Row, Store, new_id, now_iso
from .. import safety
from ..pipeline import ANALYSIS_VERSION

STRONG_TYPES = ("systematic review", "meta-analysis", "randomized controlled trial")
INGREDIENT_NOTE = ("Evidence applies to the ingredient(s) studied. Brands, products, doses and formulations are not interchangeable "
                   "unless a cited record studied them.")


def cap_strength(strength: str, cited: List[Row]) -> str:
    """Deterministic ceiling on what the model may claim, based on the records it actually cited."""
    if not cited:
        return "insufficient"
    human = [c for c in cited if c.get("population") in ("human", "mixed")]
    if strength == "evidence_against":
        return "evidence_against" if human else "insufficient"
    if strength == "strong":
        good = [c for c in human if any(t in (c.get("study_type") or "") for t in STRONG_TYPES)]
        if len(human) >= 2 and good:
            return "strong"
        strength = "moderate"
    if strength == "moderate":
        return "moderate" if human else "limited"
    return strength


class EvidenceMatcher:
    def __init__(self, store: Store, ai: AIProvider, hub: EvidenceHub, settings: Settings):
        self.store, self.ai, self.hub, self.s = store, ai, hub, settings

    async def refresh(self, sup: Row, actor_id: Optional[str]) -> Row:
        """Run retrieval + evaluation for a directory supplement and record evidence_review_history."""
        ings = [i["name"] for i in self.store.find("supplement_ingredients", {"supplement_id": sup["id"]}, order_by="name", desc=False)] or [sup["name"]]
        records: List[RetrievedRecord] = []
        seen = set()
        failed: Dict[str, str] = {}
        ok = set()
        for ing in ings[:4]:
            for safety_focus in (False, True):
                plan = QueryPlan(treatment_terms=expand(ing), mode="supplement", safety_focus=safety_focus, free_text=ing)
                out = await self.hub.search(plan, per_source=4, query_text=f"{ing} supplement")
                failed.update(out.errors)
                ok.update(out.sources_ok)
                for r in out.records:
                    k = (r.source, r.source_record_id)
                    if k not in seen:
                        seen.add(k)
                        records.append(r)
        records = records[:24]
        ref_links = [f"NIH Office of Dietary Supplements (link only, not retrieved): {self.hub.reference_links(ings[0]).get('nih_ods', '')}",
                     f"NIH NCCIH (link only, not retrieved): {self.hub.reference_links(ings[0]).get('nccih', '')}"]

        def history(status: str, message: str, snapshot: Optional[dict] = None) -> Row:
            return self.store.insert("evidence_review_history", {
                "id": new_id(), "supplement_id": sup["id"], "run_by": actor_id, "status": status, "message": message,
                "ai_provider": self.ai.label, "retrieved_count": len(records), "snapshot": snapshot, "created_at": now_iso()})

        if not ok and failed:
            return history("retrieval_failed", "No evidence source could be reached, so no review was produced. Existing stored evidence (if any) is unchanged.")
        if not records:
            return history("no_records", "The searched sources returned no records for this supplement. No evidence review was produced; this is not a finding that evidence does not exist.")
        if not self.ai.available:
            return history("no_ai", f"{len(records)} records were retrieved but no AI provider is configured, so they were not evaluated. No review was produced.")

        retrieved_at = now_iso()
        cits: Dict[str, Row] = {}
        for r in records:
            cid = new_id()
            cits[cid] = {"id": cid, "source": r.source, "title": r.title, "authors_or_org": r.authors_or_org, "published_date": r.published_date,
                         "doi": r.doi, "url": r.url, "study_type": r.study_type, "population": r.population, "sample_size": r.sample_size,
                         "key_findings": r.key_findings, "limitations": r.limitations, "retrieved_at": retrieved_at, "verified_retrieved": True}
        payload = {"supplement": sup["name"], "ingredients": ings,
                   "evidence": [{"id": c["id"], "source": c["source"], "title": c["title"], "study_type": c["study_type"], "population": c["population"],
                                 "sample_size": c["sample_size"], "date": c["published_date"],
                                 "findings": (c["key_findings"] or "")[:700]} for c in cits.values()]}
        try:
            ev = await self.ai.generate_json(SUPP_EVIDENCE_SYSTEM, f"<evidence>\n{json.dumps(payload)}\n</evidence>", SupplementEvidenceOut,
                                             max_retries=self.s.ai_max_retries, max_tokens=4000)
        except (AIOutputError, AIUnavailable) as e:
            return history("evaluation_failed", f"Evidence was retrieved but could not be evaluated ({type(e).__name__}). No review was produced.")

        valid = set(cits)
        outcomes, used = [], set()
        for o in ev.outcomes:
            ids = safety.filter_citation_ids(o.citation_ids, valid)
            strength = cap_strength(o.strength, [cits[i] for i in ids])
            note = safety.sanitize_text(o.applicability_note) or ""
            if INGREDIENT_NOTE not in note:
                note = (note + " " if note else "") + INGREDIENT_NOTE
            summary = safety.sanitize_text(o.summary) or ""
            if not ids:
                summary = (summary + " " if summary else "") + "[No retrieved record could be cited for this outcome.]"
            used.update(ids)
            outcomes.append({"outcome": o.outcome[:200], "strength": strength, "summary": summary, "applicability_note": note, "citation_ids": ids})
        limitations = safety.sanitize_list(ev.limitations) + [
            "AI-generated from abstracts and registry/regulatory summaries; not independently clinically reviewed.",
            "Evidence strength describes research quality, not whether any individual's experience is accurate.", *ref_links]
        if failed:
            limitations.append(f"Some sources could not be reached in this run ({', '.join(sorted(failed))}).")
        row = {
            "supplement_id": sup["id"], "evidence_by_outcome": outcomes, "safety_concerns": safety.sanitize_list(ev.safety_concerns),
            "medication_interactions": [x if re.search(r"clinician|pharmacist|doctor", x, re.I) else x.rstrip(".") + " (a caution only: discuss with a clinician or pharmacist)."
                                        for x in safety.sanitize_list(ev.medication_interactions)],
            "regulatory_warnings": safety.sanitize_list(ev.regulatory_warnings), "limitations": limitations,
            "citations": [cits[i] for i in cits if i in used] if used else [], "review_status": "ai_generated_unreviewed",
            "ai_provider": self.ai.label, "analysis_version": ANALYSIS_VERSION, "updated_at": now_iso()}
        existing = self.store.find_one("supplement_evidence", {"supplement_id": sup["id"]})
        if existing:
            self.store.update("supplement_evidence", existing["id"], row)
        else:
            self.store.insert("supplement_evidence", {"id": new_id(), **row})
        self.store.update("supplements", sup["id"], {"review_status": "ai_generated_unreviewed", "last_evidence_review": retrieved_at, "updated_at": now_iso()})
        return history("completed", f"Reviewed {len(records)} retrieved records; {len(outcomes)} outcome(s) assessed.", {k: row[k] for k in ("evidence_by_outcome", "safety_concerns", "citations")})

    # ---------- experiences ----------
    async def extract_benefit(self, reason_for_use: str, description: str) -> str:
        """Untrusted user text -> short neutral benefit phrase. Falls back to reason_for_use without AI."""
        if self.ai.available:
            try:
                out = await self.ai.generate_json(BENEFIT_SYSTEM, f"<user_input>\n{reason_for_use}\n{description[:1500]}\n</user_input>", BenefitExtractOut, max_retries=1, max_tokens=300)
                if out.benefit.strip():
                    return out.benefit.strip()[:120]
            except (AIOutputError, AIUnavailable):
                pass
        return reason_for_use

    def note_for(self, sup: Optional[Row], benefit: str) -> Optional[EvidenceNote]:
        """Attach stored evidence (never generate). Only ids already stored on the supplement can appear."""
        if sup is None:
            return None
        ev = self.store.find_one("supplement_evidence", {"supplement_id": sup["id"]})
        if not ev or not ev.get("evidence_by_outcome"):
            return EvidenceNote(strength=None, ingredient_level_only=True,
                                summary="No evidence review has been run for this supplement yet. This does not mean evidence exists or does not exist.")
        b = set(tokens(benefit))
        best, score = None, 0
        for o in ev["evidence_by_outcome"]:
            sc = len(b & set(tokens(o["outcome"])))
            if sc > score:
                best, score = o, sc
        if best is None:
            return EvidenceNote(strength=None, ingredient_level_only=True, citation_ids=[],
                                summary="The stored evidence review does not cover this specific purpose. See the supplement page for the outcomes that were reviewed.")
        valid = {c["id"] for c in ev.get("citations") or []}
        return EvidenceNote(strength=best["strength"], summary=best["summary"], citation_ids=[i for i in best["citation_ids"] if i in valid],
                            ingredient_level_only=True)
