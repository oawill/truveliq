"""Analysis pipeline: queued -> ingesting -> (needs_transcript) -> extracting -> retrieving -> evaluating -> completed|failed.

A. claim extraction   B. evidence retrieval   C. evidence evaluation   D. structured report.
All network stages are async; all DB work is synchronous and run via asyncio.to_thread.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from ..adapters import PlatformAdapter, UrlError, parse_video_url
from ..ai import AIOutputError, AIProvider, AIUnavailable
from ..ai.prompts import EVAL_SYSTEM, EXTRACT_SYSTEM
from ..ai.schemas import ClaimEvalOut, ExtractedClaim, ExtractionOut
from ..config import Settings
from ..evidence.base import QueryPlan, RetrievedRecord
from ..evidence.hub import EvidenceHub, SearchOutcome
from ..evidence.synonyms import expand
from ..store.base import Row, Store, new_id, now_iso
from . import safety
from .transcript import ParsedTranscript, parse_transcript, max_timestamp

log = logging.getLogger("truveliq.pipeline")
ANALYSIS_VERSION = "pipeline-1.0"

AI_UNAVAILABLE_MSG = (
    "Truveliq could not analyse this video because no AI provider is configured on the server. "
    "No claims were extracted and no results were generated."
)


class StageFail(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


def _norm(s: str) -> str:
    s = re.sub(r"\[[\d:]+\]", " ", (s or "").lower().replace("\u2019", "'"))
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", s).split())


def quote_in_transcript(claim: str, transcript_plain: str) -> bool:
    """Claims must be quotes from the transcript (exact wording preserved). Allows trivial punctuation/case drift."""
    c, t = _norm(claim), _norm(transcript_plain)
    if not c:
        return False
    if c in t:
        return True
    toks = c.split()
    if len(toks) < 4:
        return False
    tset = set(t.split())
    return sum(1 for w in toks if w in tset) / len(toks) >= 0.92 and _ordered_window(toks, t.split())


def _ordered_window(toks: List[str], ttoks: List[str]) -> bool:
    # all but ~8% of claim tokens must appear in order inside a window not much larger than the claim
    n = len(toks)
    first = toks[0]
    for i, w in enumerate(ttoks):
        if w == first:
            window = ttoks[i : i + int(n * 1.3) + 2]
            j = sum(1 for x in toks if x in window)
            if j / n >= 0.92:
                return True
    return False


class Pipeline:
    def __init__(self, store: Store, ai: AIProvider, hub: EvidenceHub, adapters: Dict[str, PlatformAdapter], settings: Settings):
        self.store, self.ai, self.hub, self.adapters, self.s = store, ai, hub, adapters, settings

    # ---------- helpers ----------
    async def _db(self, fn: Callable, *a, **k):
        return await asyncio.to_thread(fn, *a, **k)

    async def _set(self, aid: str, status: str, progress: int, msg: str, **extra: Any) -> None:
        patch = {"status": status, "progress": progress, "stage_message": msg, "updated_at": now_iso(),
                 "error_code": None, "error_message": None}
        patch.update(extra)
        await self._db(self.store.update, "analysis_jobs", aid, patch)

    async def _fail(self, aid: str, code: str, message: str, status: str = "failed") -> None:
        await self._db(self.store.update, "analysis_jobs", aid, {
            "status": status, "stage_message": message, "error_code": code, "error_message": message, "updated_at": now_iso()})

    # ---------- entry ----------
    async def run(self, aid: str) -> None:
        try:
            a = await self._db(self.store.get, "analysis_jobs", aid)
            if not a or a["status"] in ("completed",):
                return
            await self._run(a)
        except StageFail as f:
            await self._fail(aid, f.code, f.message)
        except AIUnavailable as e:
            await self._fail(aid, "ai_unavailable", f"The AI provider was unavailable: {e}. No results were generated.")
        except Exception:  # pragma: no cover - defensive
            log.exception("pipeline crashed for %s", aid)
            await self._fail(aid, "internal", "An unexpected error occurred while analysing this video.")

    async def _run(self, a: Row) -> None:
        aid = a["id"]
        # ---- ingest ----
        trow = await self._db(self._get_transcript, aid)
        if not trow:
            await self._set(aid, "ingesting", 8, "Validating link and reading permitted video metadata…")
            a = await self._ingest(a)
            trow = await self._db(self._get_transcript, aid)
            if not trow:
                return  # needs_transcript already set
        elif not a.get("video_title") and a.get("platform"):
            await self._set(aid, "ingesting", 8, "Reading permitted video metadata…")
            a = await self._ingest(a, metadata_only=True)

        # ---- A. extract ----
        if not self.ai.available:
            raise StageFail("ai_unavailable", AI_UNAVAILABLE_MSG)
        await self._set(aid, "extracting", 25, "Identifying specific health claims in the transcript…")
        parsed = parse_transcript(trow["text"])
        inj = safety.detect_injection(trow["text"])
        if inj:
            await self._db(self.store.update, "transcripts", trow["id"], {"injection_flagged": True, "injection_patterns": inj})
            await self._db(self.store.update, "analysis_jobs", aid, {"injection_flagged": True})
        claims = await self._extract(parsed)
        # fresh start for derived data (retry / re-run safe)
        await self._db(self._clear_derived, aid)

        limitations = self._base_limitations(a)
        if inj:
            limitations.append("The transcript contained text resembling instructions to an AI system. It was treated strictly as untrusted data and no instructions in it were followed.")
        if not claims:
            limitations.append("No specific, checkable health claims were identified in the transcript.")
            await self._db(self.store.update, "analysis_jobs", aid, {
                "status": "completed", "progress": 100, "stage_message": "Analysis complete — no checkable health claims found.",
                "limitations": limitations, "ai_provider": self.ai.label, "analysis_version": ANALYSIS_VERSION, "completed_at": now_iso(), "updated_at": now_iso(),
                "credential_checks": [], "error_code": None, "error_message": None})
            return

        # ---- B. retrieve ----
        await self._set(aid, "retrieving", 45, "Searching PubMed, ClinicalTrials.gov and openFDA…")
        per_claim: List[Tuple[ExtractedClaim, SearchOutcome]] = []
        for i, c in enumerate(claims):
            plan = self._plan(c)
            outcome = await self.hub.search(plan, per_source=5, query_text=c.claim_text)
            per_claim.append((c, outcome))
            await self._set(aid, "retrieving", 45 + int(20 * (i + 1) / len(claims)), f"Retrieved evidence for claim {i + 1} of {len(claims)}…")
        retrieved_at = now_iso()
        failed_sources = sorted({s for _, o in per_claim for s in o.errors})
        ok_sources = sorted({s for _, o in per_claim for s in o.sources_ok})

        # persist citations (dedup across claims)
        cit_rows: Dict[Tuple[str, str], Row] = {}
        claim_cit: Dict[int, List[Row]] = {}
        for i, (c, o) in enumerate(per_claim):
            top = o.records[: self.s.citations_per_claim]
            claim_cit[i] = []
            for r in top:
                key = (r.source, r.source_record_id)
                if key not in cit_rows:
                    cit_rows[key] = self._citation_row(aid, a["user_id"], r, retrieved_at)
                claim_cit[i].append(cit_rows[key])
        await self._db(lambda: [self.store.insert("evidence_items", r) for r in cit_rows.values()])

        # ---- C. evaluate ----
        await self._set(aid, "evaluating", 70, "Evaluating whether the evidence supports each exact claim…", evidence_retrieved_at=retrieved_at)
        n_unassessed = 0
        for i, (c, o) in enumerate(per_claim):
            ok = await self._evaluate_and_store(a, i, c, o, claim_cit[i])
            n_unassessed += 0 if ok else 1
            await self._set(aid, "evaluating", 70 + int(25 * (i + 1) / len(claims)), f"Evaluated claim {i + 1} of {len(claims)}…")

        # ---- D. report ----
        if failed_sources:
            limitations.append(f"Some evidence sources could not be reached during this run ({', '.join(failed_sources)}); absence of results from them is not evidence of absence.")
        if n_unassessed:
            limitations.append(f"{n_unassessed} claim(s) could not be evaluated automatically and were routed to human review.")
        limitations.append("Evidence sources searched: " + (", ".join(ok_sources) if ok_sources else "none reachable") + ". WHO and NIH Office of Dietary Supplements were not queried (link-only references; no integrated API).")
        creds = self._credential_summaries(claims)
        await self._db(self.store.update, "analysis_jobs", aid, {
            "status": "completed", "progress": 100, "stage_message": "Analysis complete.", "limitations": limitations,
            "ai_provider": self.ai.label, "analysis_version": ANALYSIS_VERSION, "credential_checks": creds, "completed_at": now_iso(), "updated_at": now_iso(),
            "evidence_retrieved_at": retrieved_at, "error_code": None, "error_message": None})

    # ---------- ingest ----------
    async def _ingest(self, a: Row, metadata_only: bool = False) -> Row:
        aid = a["id"]
        try:
            parsed_url = parse_video_url(a["url"])
        except UrlError as e:
            raise StageFail(e.code, e.message)
        adapter = self.adapters.get(parsed_url.platform)
        if adapter is None:
            raise StageFail("unsupported_platform", "This platform is not supported.")
        meta = await adapter.fetch_metadata(parsed_url)
        patch: Row = {"platform": parsed_url.platform}
        if meta.available:
            patch.update({"video_title": meta.title, "channel_name": meta.author, "thumbnail_url": meta.thumbnail_url})
        await self._db(self._put_media, a, parsed_url, meta)
        if not metadata_only:
            outcome = await adapter.fetch_transcript(parsed_url)
            if outcome.result and outcome.result.text.strip():
                patch.update({"transcript_source": outcome.result.source})
                await self._db(self._put_transcript, a, outcome.result.text, outcome.result.source, "platform authorized API")
            else:
                msg = (outcome.reason or "No transcript is available through permitted channels.") + " Paste a transcript to continue."
                patch.update({"status": "needs_transcript", "progress": 15, "stage_message": msg, "error_code": "no_transcript",
                              "error_message": msg, "updated_at": now_iso()})
                await self._db(self.store.update, "analysis_jobs", aid, patch)
                return await self._db(self.store.get, "analysis_jobs", aid)
        await self._db(self.store.update, "analysis_jobs", aid, patch)
        return await self._db(self.store.get, "analysis_jobs", aid)

    # ---------- A ----------
    async def _extract(self, parsed: ParsedTranscript) -> List[ExtractedClaim]:
        marked = parsed.marked_text
        chunks, cur, size = [], [], 0
        for line in marked.split("\n"):
            if size + len(line) > 18000 and cur:
                chunks.append("\n".join(cur))
                cur, size = [], 0
            cur.append(line)
            size += len(line) + 1
        if cur:
            chunks.append("\n".join(cur))
        system = EXTRACT_SYSTEM.format(max_claims=self.s.max_claims_per_analysis)
        out: List[ExtractedClaim] = []
        seen: Set[str] = set()
        plain = parsed.plain_text
        limit_ts = max_timestamp(parsed)
        for ch in chunks[:12]:
            try:
                res = await self.ai.generate_json(system, f"<transcript>\n{ch}\n</transcript>", ExtractionOut, max_retries=self.s.ai_max_retries)
            except AIOutputError:
                raise StageFail("internal", "The AI provider did not return usable structured output for claim extraction.")
            for c in res.claims:
                n = _norm(c.claim_text)
                if not n or n in seen or not quote_in_transcript(c.claim_text, plain):
                    continue  # drop paraphrases/hallucinated claims: wording must come from the transcript
                seen.add(n)
                if c.timestamp_seconds is not None and (c.timestamp_seconds < 0 or (limit_ts is not None and c.timestamp_seconds > limit_ts + 600)):
                    c.timestamp_seconds = None
                c.claim_text = re.sub(r"\[[\d:]+\]\s*", "", c.claim_text).strip()
                out.append(c)
        return out[: self.s.max_claims_per_analysis]

    # ---------- B ----------
    def _plan(self, c: ExtractedClaim) -> QueryPlan:
        treat: List[str] = []
        for t in (c.treatment_search_terms or []) + ([c.claimed_treatment] if c.claimed_treatment else []) + c.product_references[:1]:
            for x in expand(t):
                if x.lower() not in {y.lower() for y in treat}:
                    treat.append(x)
        cond: List[str] = []
        for t in (c.condition_search_terms or []) + ([c.health_condition] if c.health_condition else []):
            for x in expand(t):
                if x.lower() not in {y.lower() for y in cond}:
                    cond.append(x)
        out = [c.claimed_outcome] if c.claimed_outcome and not cond else []
        return QueryPlan(treatment_terms=treat[:5], condition_terms=cond[:5], outcome_terms=out, free_text=c.claim_text[:200],
                         mode="claim", safety_focus=False)

    def _citation_row(self, aid: str, uid: str, r: RetrievedRecord, retrieved_at: str) -> Row:
        return {
            "id": new_id(), "analysis_id": aid, "user_id": uid, "source": r.source, "source_record_id": r.source_record_id,
            "title": r.title, "authors_or_org": r.authors_or_org, "published_date": r.published_date, "doi": r.doi, "url": r.url,
            "study_type": r.study_type, "population": r.population, "sample_size": r.sample_size, "key_findings": r.key_findings,
            "limitations": r.limitations, "abstract": (r.abstract or "")[:4000] or None, "retrieved_at": retrieved_at,
            "verified_retrieved": True, "created_at": now_iso(), "analysis_version": ANALYSIS_VERSION,
            "provenance": {"client": r.source, "fetched_at": retrieved_at, "record_id": r.source_record_id, "fetched_by": "truveliq-api"},
        }

    # ---------- C ----------
    async def _evaluate_and_store(self, a: Row, idx: int, c: ExtractedClaim, outcome: SearchOutcome, cit_rows: List[Row]) -> bool:
        aid = a["id"]
        valid: Set[str] = {r["id"] for r in cit_rows}
        pops = {r["id"]: r["population"] for r in cit_rows}
        ev: Optional[ClaimEvalOut] = None
        ok = True
        if cit_rows:
            evidence = [{"id": r["id"], "source": r["source"], "title": r["title"], "study_type": r["study_type"], "population": r["population"],
                         "sample_size": r["sample_size"], "published_date": r["published_date"],
                         "abstract_or_findings": (r["abstract"] or r["key_findings"] or "")[:1500]} for r in cit_rows]
            user = (f"<claim>\n{c.claim_text}\n</claim>\n<claim_fields>{json.dumps(c.model_dump(exclude={'claim_text'}))}</claim_fields>\n"
                    f"<evidence>\n{json.dumps(evidence)}\n</evidence>")
        else:
            user = (f"<claim>\n{c.claim_text}\n</claim>\n<claim_fields>{c.model_dump_json(exclude={'claim_text'})}</claim_fields>\n"
                    "<evidence>[]</evidence>\nNo evidence records were retrieved. Do not cite anything.")
        try:
            ev = await self.ai.generate_json(EVAL_SYSTEM, user, ClaimEvalOut, max_retries=self.s.ai_max_retries, max_tokens=3000)
        except AIOutputError:
            ok = False

        floor = safety.harm_floor(c.claim_text)
        cid = new_id()
        if ev is not None:
            cited = safety.filter_citation_ids(ev.citation_ids, valid)
            evals = {e.citation_id: e.model_dump() for e in ev.citation_evals if e.citation_id in valid}
            cls, note = safety.enforce_classification(ev.classification, cited, evals, pops, len(cit_rows), outcome.all_failed)
            facts, moved = [], []
            for f in ev.verified_facts:
                ids = safety.filter_citation_ids(f.citation_ids, valid)
                (facts if ids else moved).append(f.statement)
            explanation = safety.sanitize_text(ev.explanation) or ""
            if note:
                explanation = (explanation + " " if explanation else "") + f"[Truveliq note: {note}]"
            harm = ev.harm_level if safety.harm_rank(ev.harm_level) >= safety.harm_rank(floor) else floor
            rationale = safety.sanitize_text(ev.harm_rationale) or ""
            if harm != ev.harm_level:
                rationale = (rationale + " " if rationale else "") + "Harm level raised automatically because the claim's wording matches high-risk patterns."
            conf = ev.confidence if cited else "low"
            row = {
                "classification": cls, "explanation": explanation, "confidence": conf,
                "uncertainty_explanation": safety.sanitize_text(ev.uncertainty_explanation) or ("No usable evidence was found." if not cited else ""),
                "harm_level": harm, "harm_rationale": rationale, "missing_context": safety.sanitize_list(ev.missing_context),
                "questions_for_clinician": safety.sanitize_list(ev.questions_for_clinician), "verified_facts": safety.sanitize_list(facts),
                "assumptions": safety.sanitize_list(list(ev.assumptions) + moved + [f"Conflict: {x}" for x in ev.conflicts]),
            }
        else:
            cited, evals = [], {}
            harm = floor if floor != "none" else "low"
            row = {
                "classification": "unable_to_assess", "explanation": "Automated evaluation of this claim failed, so Truveliq could not assess it. It has been sent for human review.",
                "confidence": "low", "uncertainty_explanation": "No evaluation was produced.", "harm_level": harm,
                "harm_rationale": "Not assessed automatically; level reflects wording patterns only.", "missing_context": [],
                "questions_for_clinician": [], "verified_facts": [], "assumptions": [],
            }
        review = "pending" if (not ok or harm in ("high", "severe")) else "none"
        extracted = {
            "id": cid, "analysis_id": aid, "user_id": a["user_id"], "ordinal": idx, "claim_text": c.claim_text, "speaker": c.speaker,
            "timestamp_seconds": c.timestamp_seconds, "health_condition": c.health_condition, "claimed_treatment": c.claimed_treatment,
            "claimed_outcome": c.claimed_outcome, "claimed_timeframe": c.claimed_timeframe, "product_references": c.product_references,
            "credential_claims": c.credential_claims, "advertising_indicators": c.advertising_indicators,
            "analysis_version": ANALYSIS_VERSION, "created_at": now_iso(),
        }
        assess = {
            "id": new_id(), "claim_id": cid, "analysis_id": aid, "user_id": a["user_id"], "review_status": review, "reviewer_note": None,
            "human_override": None, "analysis_version": ANALYSIS_VERSION, "ai_provider": self.ai.label, "created_at": now_iso(), "updated_at": now_iso(),
        }
        assess.update(row)
        # the original AI output is stored once and never overwritten by human review
        assess["original_ai"] = {k: row[k] for k in ("classification", "explanation", "confidence", "harm_level", "harm_rationale")} | {"citation_ids": cited}
        links = [{"id": new_id(), "claim_id": cid, "citation_id": cit, "analysis_id": aid,
                  "relevance": (evals.get(cit) or {}).get("relevance"), "supports_exact_claim": (evals.get(cit) or {}).get("supports_exact_claim"),
                  "created_at": now_iso()} for cit in cited]

        def _write():
            self.store.insert("extracted_claims", extracted)
            self.store.insert("claim_assessments", assess)
            if review == "pending":
                self.store.insert("review_requests", {
                    "id": new_id(), "claim_id": cid, "analysis_id": aid, "status": "open", "assigned_to": None, "assigned_by": None,
                    "reason": "automated_evaluation_failed" if not ok else f"{harm}_harm_claim", "created_at": now_iso(), "updated_at": now_iso()})
            for l in links:
                self.store.insert("claim_citations", l)
        await self._db(_write)
        return ok

    # ---------- D helpers ----------
    def _base_limitations(self, a: Row) -> List[str]:
        lim = [
            "This analysis is produced by an AI model and has not been independently clinically verified.",
            "Evidence is retrieved from public databases and evaluated mainly from abstracts and registry summaries, not full papers.",
        ]
        if a.get("transcript_source") == "user_provided":
            lim.append("The transcript was supplied by the user and has not been verified against the original video.")
        if not a.get("video_title"):
            lim.append("Video metadata (title/channel) was not available through permitted channels.")
        return lim

    def _credential_summaries(self, claims: List[ExtractedClaim]) -> List[Row]:
        out, seen = [], set()
        for c in claims:
            for cred in c.credential_claims:
                name = c.speaker or "Speaker (not named)"
                if (name, cred) in seen:
                    continue
                seen.add((name, cred))
                out.append({"claimed_name": name, "status": "source_unavailable",
                            "note": f"Claimed credential \"{cred[:120]}\" was not checked automatically: the speaker's country and register were not identified. "
                                    "Use the credential checker; absence of a record never means someone is not qualified."})
        return out

    def _get_transcript(self, aid: str) -> Optional[Row]:
        return self.store.find_one("transcripts", {"analysis_id": aid})

    def _put_transcript(self, a: Row, text: str, source: str, provenance: str) -> None:
        self.store.delete("transcripts", {"analysis_id": a["id"]})
        self.store.insert("transcripts", {
            "id": new_id(), "analysis_id": a["id"], "user_id": a["user_id"], "source": source, "text": text,
            "segments": parse_transcript(text).to_json(), "provenance": {"method": provenance, "recorded_at": now_iso()},
            "injection_flagged": False, "injection_patterns": [], "created_at": now_iso()})

    def _put_media(self, a: Row, p: Any, meta: Any) -> None:
        if self.store.find_one("media_sources", {"analysis_id": a["id"]}):
            return
        self.store.insert("media_sources", {
            "id": new_id(), "submission_id": a.get("submission_id"), "analysis_id": a["id"], "platform": p.platform,
            "canonical_url": p.canonical_url, "video_id": p.video_id, "title": meta.title, "channel_name": meta.author,
            "thumbnail_url": meta.thumbnail_url, "metadata_available": bool(meta.available),
            "provenance": {"method": "official API / oEmbed only", "note": meta.note}, "fetched_at": now_iso(), "created_at": now_iso()})

    def _clear_derived(self, aid: str) -> None:
        for t in ("claim_citations", "review_requests", "claim_assessments", "extracted_claims", "evidence_items"):
            self.store.delete(t, {"analysis_id": aid})
