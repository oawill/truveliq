"""Research matching, change detection, AI-assisted appraisal (candidate versions only) and reviewer decisions."""
from __future__ import annotations

import json
import re
from typing import Dict, List

from ..ai import AIOutputError, AIProvider, AIUnavailable
from ..ai.prompts import APPRAISAL_SYSTEM
from ..ai.schemas import AppraisalOut
from ..config import Settings
from ..errors import ApiError
from ..evidence.rerank import tokens
from ..services import safety
from ..services.community.evidence_match import cap_strength
from ..store.base import Row, Store, new_id, now_iso
from .matching import decide_change_type, load_directory, match_research

RANK = {"evidence_against": 0, "insufficient": 1, "limited": 2, "moderate": 3, "strong": 4}
_OVERCLAIM = re.compile(r"[^.!?]*\b(prove[sd]?|proof|disprove[sd]?|conclusively|definitively|settles?|debunk\w*|confirmed? that)\b[^.!?]*[.!?]?", re.I)
PENDING_PREFIX = "Candidate change proposed by AI-assisted appraisal of newly published records; pending clinical review. The published assessment is unchanged. "


def neutralize(text: str) -> str:
    """No sentence may claim that a single study proves/disproves a supplement."""
    out = _OVERCLAIM.sub("", text or "").strip()
    return out or "The new record(s) were considered alongside the existing evidence."


def _norm(s: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", (s or "").lower()).split())


class WatchEngine:
    def __init__(self, store: Store, ai: AIProvider, settings: Settings):
        self.store, self.ai, self.s = store, ai, settings

    # ---------- baseline ----------
    def published(self, slug: str) -> List[Row]:
        return self.store.find("evidence_assessment_versions", {"supplement_slug": slug, "status": "published"}, order_by="version", desc=True)

    def ensure_baseline(self, slug: str) -> List[Row]:
        """Version 1 of each stored outcome (from the Phase 2 evidence review, which is AI-generated and not clinically reviewed)."""
        cur = self.published(slug)
        if cur or self.store.find_one("evidence_assessment_versions", {"supplement_slug": slug}):
            return cur
        sup = self.store.find_one("supplements", {"slug": slug})
        ev = self.store.find_one("supplement_evidence", {"supplement_id": sup["id"]}) if sup else None
        for o in (ev or {}).get("evidence_by_outcome") or []:
            self.store.insert("evidence_assessment_versions", {
                "id": new_id(), "supplement_slug": slug, "outcome": o["outcome"], "version": 1, "strength": o["strength"], "summary": o["summary"],
                "citation_ids": o.get("citation_ids") or [], "citations": [c for c in ev.get("citations") or [] if c["id"] in (o.get("citation_ids") or [])],
                "status": "published", "trigger_update_ids": [], "supersedes_id": None, "created_by": "system:evidence_import", "ai_provider": ev.get("ai_provider"),
                "reviewer_note": "Imported from the stored AI-generated evidence review; not clinically reviewed.", "approved_at": None})
        return self.published(slug)

    # ---------- matching + change type ----------
    def process_updates(self) -> Dict[str, int]:
        directory = load_directory(self.store)
        benefits = [tokens(s["benefit"]) for s in self.store.find("evidence_watch_subscriptions", {"deleted_at": None}) if s.get("benefit")]
        n = matched = 0
        for r in self.store.find("research_updates", {"processed": False, "duplicate_of": None}, order_by="created_at", desc=False, limit=2000):
            slugs = match_research(r["title"], r.get("abstract"), directory)
            n += 1
            if not slugs:
                self.store.update("research_updates", r["id"], {"processed": True, "change_type": "no_material_change", "note": "Not matched to any supplement in the Truveliq directory."})
                continue
            text = f"{r['title']} {r.get('abstract') or ''}"
            tk = set(tokens(text))
            has_assess, overlap = False, False
            for slug in slugs:
                pub = self.ensure_baseline(slug)
                has_assess = has_assess or bool(pub)
                overlap = overlap or any(len(tk & set(tokens(v["outcome"]))) >= 1 for v in pub)
            fb = any(len(tk & set(b)) >= 2 for b in benefits)
            ct, note = decide_change_type(r["title"], r.get("abstract"), r.get("study_type"), r.get("population") or "unknown", has_assess, overlap, fb)
            self.store.update("research_updates", r["id"], {"processed": True, "matched_supplement_slugs": slugs, "change_type": ct, "note": note})
            matched += 1
        return {"processed": n, "matched": matched}

    # ---------- AI-assisted appraisal ----------
    async def appraise(self) -> Dict[str, object]:
        cands = [r for r in self.store.find("research_updates", {"processed": True, "appraised": False, "duplicate_of": None}, limit=1000)
                 if r["change_type"] in ("requires_expert_review", "potentially_relevant", "safety_updated") and r.get("matched_supplement_slugs")]
        if not cands:
            return {"candidates": 0, "versions_created": 0}
        if not self.ai.available:
            for r in cands:
                if "No AI-assisted appraisal" not in r["note"]:
                    self.store.update("research_updates", r["id"], {"note": r["note"] + " No AI-assisted appraisal was run because no AI provider is configured; a human reviewer should assess it."})
            return {"candidates": len(cands), "versions_created": 0, "skipped": "no_ai"}
        by_slug: Dict[str, List[Row]] = {}
        for r in cands:
            for s in r["matched_supplement_slugs"]:
                by_slug.setdefault(s, []).append(r)
        created = 0
        for slug, ups in by_slug.items():
            created += await self._appraise_slug(slug, ups)
        return {"candidates": len(cands), "versions_created": created}

    async def _appraise_slug(self, slug: str, ups: List[Row]) -> int:
        cur = self.ensure_baseline(slug)
        if not cur:
            for u in ups:
                self.store.update("research_updates", u["id"], {"appraised": True, "note": u["note"] + " There is no published assessment for this supplement to compare against."})
            return 0
        sup = self.store.find_one("supplements", {"slug": slug})
        ev = self.store.find_one("supplement_evidence", {"supplement_id": sup["id"]}) if sup else None
        rows: Dict[str, Row] = {}
        for c in (ev or {}).get("citations") or []:
            rows[c["id"]] = {**c, "new": False}
        for u in ups:
            rows[u["id"]] = {"id": u["id"], "source": {"fda": "openfda", "nih_ods": "nih", "nccih": "other"}.get(u["source"], u["source"]), "title": u["title"],
                             "authors_or_org": u.get("authors_or_org"), "published_date": u.get("published_date"), "doi": u.get("doi"), "url": u["url"],
                             "study_type": u.get("study_type"), "population": u.get("population") or "unknown", "sample_size": u.get("sample_size"),
                             "key_findings": (u.get("abstract") or "")[:700] or None, "limitations": "Abstract-level information only.",
                             "retrieved_at": u["retrieved_at"], "verified_retrieved": True, "new": True}
        payload = {"supplement": slug, "current_assessment": [{"outcome": v["outcome"], "strength": v["strength"], "summary": v["summary"]} for v in cur],
                   "evidence": [{"id": r["id"], "new": r["new"], "title": r["title"], "study_type": r.get("study_type"), "population": r.get("population"),
                                 "sample_size": r.get("sample_size"), "findings": (r.get("key_findings") or "")[:600]} for r in rows.values()]}
        try:
            out = await self.ai.generate_json(APPRAISAL_SYSTEM, f"<evidence>\n{json.dumps(payload)}\n</evidence>", AppraisalOut, max_retries=self.s.ai_max_retries, max_tokens=3000)
        except (AIOutputError, AIUnavailable):
            return 0  # leave unappraised; retried next run
        valid, new_ids = set(rows), {i for i, r in rows.items() if r["new"]}
        by_outcome = {_norm(v["outcome"]): v for v in cur}
        created, changed_ids = 0, set()
        for o in out.outcomes:
            base = by_outcome.get(_norm(o.outcome))
            if not base:
                continue  # only outcomes of the published assessment can be proposed for change
            ids = safety.filter_citation_ids(o.citation_ids, valid)
            trig = [i for i in ids if i in new_ids]
            if not trig:
                continue  # no cited NEW record -> no change proposal
            strength = cap_strength(o.proposed_strength, [rows[i] for i in ids])
            if strength == base["strength"]:
                continue
            if self.store.find_one("evidence_assessment_versions", {"supplement_slug": slug, "outcome": base["outcome"], "status": "pending_clinical_review"}):
                continue
            ver = max(v["version"] for v in self.store.find("evidence_assessment_versions", {"supplement_slug": slug, "outcome": base["outcome"]}))
            direction = "assessment_strengthened" if RANK[strength] > RANK[base["strength"]] else "assessment_weakened"
            self.store.insert("evidence_assessment_versions", {
                "id": new_id(), "supplement_slug": slug, "outcome": base["outcome"], "version": ver + 1, "strength": strength,
                "summary": PENDING_PREFIX + neutralize(safety.sanitize_text(o.rationale) or ""), "citation_ids": ids,
                "citations": [{k: v for k, v in rows[i].items() if k != "new"} for i in ids],
                "status": "pending_clinical_review", "trigger_update_ids": trig, "supersedes_id": base["id"], "created_by": "ai", "ai_provider": self.ai.label,
                "reviewer_note": None, "approved_at": None})
            created += 1
            for t in trig:
                changed_ids.add(t)
                self.store.update("research_updates", t, {"change_type": direction, "note": (
                    f"A new study was published. An AI-assisted appraisal suggests the assessment of '{base['outcome']}' could change; a candidate version is awaiting clinical review. "
                    "The published assessment is unchanged, and a single study does not by itself change Truveliq's assessment.")})
        for u in ups:
            patch = {"appraised": True}
            if u["id"] not in changed_ids and u["change_type"] != "safety_updated":
                patch.update(change_type="no_material_change" if u["change_type"] != "requires_expert_review" else "requires_expert_review",
                             note=u["note"] + " AI-assisted appraisal proposed no change to the published assessment; this is not a verdict on the study.")
            self.store.update("research_updates", u["id"], patch)
        return created

    # ---------- reviewer decision ----------
    def decide(self, version_id: str, decision: str, note: str, actor_id: str) -> Row:
        v = self.store.get("evidence_assessment_versions", version_id)
        if not v:
            raise ApiError(404, "not_found", "Assessment version not found.")
        if v["status"] != "pending_clinical_review":
            raise ApiError(409, "invalid_state", "Only versions pending clinical review can be decided.")
        if decision == "reject":
            return self.store.update("evidence_assessment_versions", version_id, {"status": "rejected", "reviewer_note": note, "approved_by": actor_id})
        for old in self.published(v["supplement_slug"]):
            if _norm(old["outcome"]) == _norm(v["outcome"]):
                self.store.update("evidence_assessment_versions", old["id"], {"status": "superseded"})
        new = self.store.update("evidence_assessment_versions", version_id, {"status": "published", "reviewer_note": note, "approved_at": now_iso(), "approved_by": actor_id})
        self._link_to_evidence(new)
        return new

    def _link_to_evidence(self, v: Row) -> None:
        sup = self.store.find_one("supplements", {"slug": v["supplement_slug"]})
        ev = self.store.find_one("supplement_evidence", {"supplement_id": sup["id"]}) if sup else None
        if not ev:
            return
        outs = [o for o in ev["evidence_by_outcome"] if _norm(o["outcome"]) != _norm(v["outcome"])]
        prev = next((o for o in ev["evidence_by_outcome"] if _norm(o["outcome"]) == _norm(v["outcome"])), {})
        outs.append({"outcome": v["outcome"], "strength": v["strength"], "summary": v["summary"].replace(PENDING_PREFIX, ""), "applicability_note": prev.get("applicability_note"),
                     "citation_ids": [i for i in v["citation_ids"] if i in {c["id"] for c in (ev.get("citations") or []) + (v.get("citations") or [])}]})
        cits = {c["id"]: c for c in ev.get("citations") or []}
        for c in v.get("citations") or []:
            cits.setdefault(c["id"], c)
        lim = list(ev.get("limitations") or []) + [f"Outcome '{v['outcome']}' updated to assessment version {v['version']} after clinical reviewer approval."]
        self.store.update("supplement_evidence", ev["id"], {"evidence_by_outcome": outs, "citations": list(cits.values()), "limitations": lim, "updated_at": now_iso()})
