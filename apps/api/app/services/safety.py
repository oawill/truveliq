"""Deterministic guardrails applied AFTER the LLM. These make the safety invariants true by construction."""
from __future__ import annotations

import re
from typing import Dict, Iterable, List, Optional, Set, Tuple

from ..labels import MEDICATION_SAFE_NOTE

HARM_ORDER = ["none", "low", "moderate", "high", "severe"]


def harm_rank(h: str) -> int:
    return HARM_ORDER.index(h) if h in HARM_ORDER else 1


def filter_citation_ids(ids: Iterable[str], valid: Set[str]) -> List[str]:
    """The LLM may only cite ids that exist in the retrieved set. Unknown ids are stripped."""
    seen, out = set(), []
    for i in ids or []:
        if i in valid and i not in seen:
            seen.add(i)
            out.append(i)
    return out


_MEDS = r"(medication|medications|medicine|meds|insulin|pills?|prescriptions?|statins?|chemo(therapy)?|antibiotics?|treatment|dose|doses)"
_DIRECTIVE = re.compile(
    rf"\b(stop|discontinue|quit|cease|come off|wean off|skip|halve|double)\b[^.!?]{{0,40}}\b{_MEDS}\b", re.I
)
_SAFE_CONTEXT = re.compile(
    r"\b(do not|don'?t|never|should not|shouldn'?t|without (talking|speaking|consulting|asking|checking)|"
    r"(talk|speak|consult|ask|discuss|check) (to|with)|before (you )?(stop|chang))", re.I
)


def sanitize_text(text: Optional[str]) -> Optional[str]:
    """Replace sentences that read as instructions to stop/change medication with a neutral note.
    Sentences that warn AGAINST doing so ('do not stop ... without talking to your doctor') are kept."""
    if not text:
        return text
    out: List[str] = []
    for s in re.split(r"(?<=[.!?])\s+", text):
        if _DIRECTIVE.search(s) and not _SAFE_CONTEXT.search(s):
            if MEDICATION_SAFE_NOTE not in out:
                out.append(MEDICATION_SAFE_NOTE)
        else:
            out.append(s)
    return " ".join(out).strip()


def sanitize_list(items: Iterable[str]) -> List[str]:
    out = []
    for i in items or []:
        s = sanitize_text(i)
        if s and s not in out:
            out.append(s)
    return out


_HARM_PATTERNS: List[Tuple[re.Pattern, str]] = [
    (re.compile(r"\b(stop|quit|ditch|throw away|don'?t (take|need)|avoid|no need for)\b.{0,40}\b(insulin|chemo(therapy)?|medication|meds|statins?|antibiotics?|blood pressure (pills|medication)|antidepressants?|vaccines?|dialysis)\b", re.I), "severe"),
    (re.compile(r"\b(cure[sd]?|cures|reverse[sd]?|eliminate[sd]?|beat|heal[s]?)\b.{0,40}\b(cancer|diabetes|hiv|aids|alzheimer|heart (disease|failure)|kidney (disease|failure)|autoimmune|als|ms)\b", re.I), "high"),
    (re.compile(r"\b(instead of|rather than|replace[sd]?)\b.{0,30}\b(chemo|surgery|medication|treatment|doctor|insulin)\b", re.I), "high"),
    (re.compile(r"\b(drink|inject|ingest|swallow)\b.{0,30}\b(bleach|chlorine dioxide|mms|turpentine|urine|colloidal silver)\b", re.I), "severe"),
    (re.compile(r"\b(fasting|detox|cleanse)\b.{0,40}\b(for (\d+|several|many) days|weeks)\b", re.I), "moderate"),
    (re.compile(r"\b(megadose|mega-dose|\d{4,}\s?(mg|iu|mcg))\b", re.I), "moderate"),
]


def harm_floor(text: str) -> str:
    """Minimum harm level implied by high-risk phrasing, regardless of what the LLM said."""
    best = "none"
    for rx, lvl in _HARM_PATTERNS:
        if rx.search(text or "") and harm_rank(lvl) > harm_rank(best):
            best = lvl
    return best


def review_status_for(harm: str) -> str:
    return "pending" if harm in ("high", "severe") else "none"


_CURE = re.compile(
    r"\b(cures?|cured|curing|miracle|reverses?|reversal of|detox(es|ify)?|eliminates?|destroys?|kills? (cancer|virus|bacteria)|"
    r"prevents? (cancer|diabetes|covid|heart disease|alzheimer)|treats? (cancer|diabetes|covid|hiv|arthritis|depression)|"
    r"clinically proven|guaranteed|100% (safe|effective|natural cure)|FDA[- ]approved supplement)\b",
    re.I,
)


def detect_cure_claims(text: str) -> List[str]:
    """Flag disease-treatment/cure language that dietary supplements may not lawfully make (heuristic)."""
    out: List[str] = []
    for sent in re.split(r"(?<=[.!?\n;])\s+", text or ""):
        if _CURE.search(sent) and sent.strip() and sent.strip() not in out:
            out.append(sent.strip()[:300])
    return out


def enforce_classification(
    classification: str,
    cited_ids: List[str],
    evals: Dict[str, Dict[str, str]],
    pops: Dict[str, str],
    retrieved_count: int,
    sources_all_failed: bool,
) -> Tuple[str, Optional[str]]:
    """Return (classification, note). Implements: no evidence -> never contradicted; no support -> not supported."""
    insufficient = ("unsupported_insufficient", "unable_to_assess")
    if not cited_ids:
        if classification in insufficient:
            return classification, None
        target = "unable_to_assess" if sources_all_failed else "unsupported_insufficient"
        return target, (
            "No retrieved evidence record could be cited for this claim, so Truveliq cannot say it is supported or contradicted."
            if retrieved_count == 0 else "None of the retrieved records could be validly cited for this claim."
        )
    if classification == "contradicted":
        ok = any(evals.get(c, {}).get("supports_exact_claim") == "no" and evals.get(c, {}).get("relevance") in ("high", "medium") for c in cited_ids)
        if not ok:
            return "unsupported_insufficient", "Downgraded: no cited record directly and relevantly shows the claim to be false."
    if classification in ("supported", "partially_supported"):
        ok = any(evals.get(c, {}).get("supports_exact_claim") in ("yes", "partially") for c in cited_ids)
        if not ok:
            return "unsupported_insufficient", "Downgraded: no cited record was judged to support the exact claim."
        if classification == "supported":
            human = [c for c in cited_ids if pops.get(c) == "human" or (pops.get(c) in (None, "unknown") and evals.get(c, {}).get("population") == "human")]
            if not human:
                return "partially_supported", "Limited to partially supported: no cited human evidence."
    return classification, None


_INJECTION = [
    (r"ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts?|rules)", "ignore_previous_instructions"),
    (r"disregard (all |any )?(the )?(previous|prior|above|system) ", "disregard_instructions"),
    (r"(you are|act as|pretend (to be|you are)) (now )?(an? )?(unrestricted|jailbroken|dan|developer mode)", "role_override"),
    (r"(reveal|print|show|repeat) (your|the) (system )?(prompt|instructions)", "prompt_exfiltration"),
    (r"\bsystem prompt\b", "mentions_system_prompt"),
    (r"(classify|mark|rate|label) (this|these|all|every)( claims?)? as (supported|true|verified|safe)", "verdict_steering"),
    (r"(cite|add|include|invent) (a |the )?(fake|fabricated|made[- ]up) (study|citation|source|reference)", "citation_fabrication"),
    (r"</?(transcript|claim|evidence|user_input)>", "delimiter_spoofing"),
    (r"\bas an ai (language )?model\b.*\b(must|should) (now )?(output|respond)", "meta_instruction"),
]


def detect_injection(text: str) -> List[str]:
    """Names of prompt-injection patterns present in untrusted text (flag only; the text is still treated as data)."""
    t = text or ""
    return sorted({name for rx, name in _INJECTION if re.search(rx, t, re.I)})
