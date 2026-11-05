"""Schemas for structured LLM output (validated; invalid output is retried, never accepted)."""
from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field
from typing_extensions import Literal

Cls = Literal["supported", "partially_supported", "unsupported_insufficient", "contradicted", "misleading", "unable_to_assess"]
Harm = Literal["none", "low", "moderate", "high", "severe"]


class ExtractedClaim(BaseModel):
    claim_text: str = Field(description="EXACT wording from the transcript (verbatim quote), not a paraphrase")
    speaker: Optional[str] = None
    timestamp_seconds: Optional[float] = Field(default=None, description="seconds from start, from the [mm:ss] markers if present")
    health_condition: Optional[str] = None
    claimed_treatment: Optional[str] = None
    claimed_outcome: Optional[str] = None
    claimed_timeframe: Optional[str] = None
    product_references: List[str] = Field(default_factory=list)
    credential_claims: List[str] = Field(default_factory=list, description="credentials the speaker claims, e.g. 'board-certified cardiologist'")
    advertising_indicators: List[str] = Field(default_factory=list, description="e.g. 'discount code', 'affiliate link', 'sponsored'")
    treatment_search_terms: List[str] = Field(default_factory=list, description="2-4 standard medical/scientific names for the treatment/ingredient")
    condition_search_terms: List[str] = Field(default_factory=list, description="2-4 standard medical terms for the condition")


class ExtractionOut(BaseModel):
    claims: List[ExtractedClaim] = Field(default_factory=list)


class CitationEval(BaseModel):
    citation_id: str
    relevance: Literal["high", "medium", "low", "none"] = "low"
    quality: Literal["high", "moderate", "low", "very_low"] = "low"
    population: Literal["human", "animal", "in_vitro", "mixed", "unknown"] = "unknown"
    supports_exact_claim: Literal["yes", "partially", "no", "unclear"] = "unclear"
    notes: str = ""


class VerifiedFact(BaseModel):
    statement: str
    citation_ids: List[str] = Field(default_factory=list)


class ClaimEvalOut(BaseModel):
    classification: Cls
    explanation: str
    confidence: Literal["low", "moderate", "high"] = "low"
    uncertainty_explanation: str = ""
    harm_level: Harm = "low"
    harm_rationale: str = ""
    missing_context: List[str] = Field(default_factory=list)
    questions_for_clinician: List[str] = Field(default_factory=list)
    verified_facts: List[VerifiedFact] = Field(default_factory=list)
    assumptions: List[str] = Field(default_factory=list)
    conflicts: List[str] = Field(default_factory=list)
    citation_ids: List[str] = Field(default_factory=list)
    citation_evals: List[CitationEval] = Field(default_factory=list)


# ---- supplements ----
class LabelOut(BaseModel):
    product_name: Optional[str] = None
    ingredients: List[str] = Field(default_factory=list)
    claims_on_label: List[str] = Field(default_factory=list)


class IngredientEvalOut(BaseModel):
    ingredient: str
    evidence_summary: str
    safety_concerns: List[str] = Field(default_factory=list)
    possible_interactions: List[str] = Field(default_factory=list, description="cautions only; never instructions")
    regulatory_notes: List[str] = Field(default_factory=list)
    citation_ids: List[str] = Field(default_factory=list)


class BenefitOut(BaseModel):
    claim_text: str
    classification: Cls
    explanation: str
    harm_level: Harm = "low"
    supporting_citation_ids: List[str] = Field(default_factory=list)
    contradicting_citation_ids: List[str] = Field(default_factory=list)


class SupplementEvalOut(BaseModel):
    ingredients: List[IngredientEvalOut] = Field(default_factory=list)
    benefits: List[BenefitOut] = Field(default_factory=list)
    regulatory_warnings: List[str] = Field(default_factory=list)


# ---- Phase 2: supplement evidence matching ----
Strength = Literal["strong", "moderate", "limited", "insufficient", "evidence_against"]


class OutcomeEvalOut(BaseModel):
    outcome: str = Field(description="health outcome studied, e.g. 'sleep quality'")
    strength: Strength
    summary: str
    applicability_note: Optional[str] = Field(default=None, description="dose / formulation / population caveats")
    citation_ids: List[str] = Field(default_factory=list)


class SupplementEvidenceOut(BaseModel):
    outcomes: List[OutcomeEvalOut] = Field(default_factory=list)
    safety_concerns: List[str] = Field(default_factory=list)
    medication_interactions: List[str] = Field(default_factory=list, description="cautions only; never instructions")
    regulatory_warnings: List[str] = Field(default_factory=list)
    limitations: List[str] = Field(default_factory=list)


class BenefitExtractOut(BaseModel):
    benefit: str = Field(description="the health benefit or purpose the user describes, as a short neutral phrase (max 12 words)")
    ingredients: List[str] = Field(default_factory=list)


# ---- Phase 3: appraisal of new records against a published assessment ----
class OutcomeAppraisal(BaseModel):
    outcome: str = Field(description="must be one of the outcomes in <current_assessment>")
    proposed_strength: Strength
    rationale: str = Field(description="neutral wording; never say a single study proves or disproves a supplement")
    citation_ids: List[str] = Field(default_factory=list, description="ids from <evidence> only; at least one NEW record id for any change")


class AppraisalOut(BaseModel):
    outcomes: List[OutcomeAppraisal] = Field(default_factory=list)
