"""Conservative supplement matching and change-type decisions for research items and safety notices."""
from __future__ import annotations

import re
from difflib import SequenceMatcher
from typing import Dict, List, Optional, Tuple

from ..evidence.rerank import tokens
from ..store.base import Store

SAFETY_WORDS = re.compile(r"\b(adverse|toxicity|toxic|hepatotox\w*|liver injury|safety|contraindicat\w*|interaction|overdose|poisoning|warning|harm)\b", re.I)
STRONG_DESIGNS = ("systematic review", "meta-analysis", "randomized controlled trial")
NEUTRAL = "This does not by itself change Truveliq's assessment."

_UNDECLARED_DRUGS = ["sildenafil", "tadalafil", "vardenafil", "sibutramine", "phenolphthalein", "dexamethasone", "prednisone", "fluoxetine",
                     "metformin", "glibenclamide", "diclofenac", "ibuprofen", "lorcaserin", "yohimbine"]


def _norm(s: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", (s or "").lower().replace("'", "")).split())


def word_in(term: str, text: str) -> bool:
    t = _norm(term)
    return len(t) >= 3 and re.search(rf"(?<![a-z0-9]){re.escape(t)}(?![a-z0-9])", _norm(text)) is not None


def load_directory(store: Store) -> List[Dict]:
    """[{slug, name, terms(specific first), ingredients}] for all live supplements."""
    ings: Dict[str, List[str]] = {}
    for i in store.find("supplement_ingredients", None):
        ings.setdefault(i["supplement_id"], []).append(i["name"])
    out = []
    for s in store.find("supplements", {"deleted_at": None}, order_by="name", desc=False):
        terms = [s["name"]] + list(s.get("aliases") or []) + ings.get(s["id"], [])
        # a slash name like "Turmeric / Curcumin" is split into usable terms
        extra = [p.strip() for p in re.split(r"[/(),]", s["name"]) if p.strip() and p.strip() != s["name"]]
        seen, uniq = set(), []
        for t in extra + terms:
            if _norm(t) not in seen and len(_norm(t)) >= 3:
                seen.add(_norm(t))
                uniq.append(t)
        out.append({"slug": s["slug"], "id": s["id"], "name": s["name"], "terms": uniq, "ingredients": ings.get(s["id"], [])})
    return out


def match_research(title: str, abstract: Optional[str], directory: List[Dict]) -> List[str]:
    """Match only when a supplement term is in the TITLE, or is repeated (>=2x) in the abstract. Nothing fuzzy."""
    slugs = []
    ab = _norm(abstract or "")
    for d in directory:
        hit = False
        for t in d["terms"]:
            if word_in(t, title):
                hit = True
                break
            tt = _norm(t)
            if len(tt) >= 4 and len(re.findall(rf"(?<![a-z0-9]){re.escape(tt)}(?![a-z0-9])", ab)) >= 2:
                hit = True
                break
        if hit:
            slugs.append(d["slug"])
    return slugs


def decide_change_type(title: str, abstract: Optional[str], study_type: Optional[str], population: str, has_published_assessment: bool,
                       outcome_overlap: bool, followed_benefit: bool) -> Tuple[str, str]:
    """Return (change_type, note). Never returns assessment_strengthened/weakened: those come only from AI-assisted appraisal."""
    st = (study_type or "").lower()
    if population in ("animal", "in_vitro"):
        return "no_material_change", f"A new {population.replace('_', ' ')} study was published. {NEUTRAL}"
    if SAFETY_WORDS.search(title):
        return "safety_updated", f"A new publication that discusses safety was published. A single report does not establish that a supplement is safe or unsafe; it is flagged for review. {NEUTRAL}"
    if any(d in st for d in STRONG_DESIGNS) and population in ("human", "mixed", "unknown") and (has_published_assessment or outcome_overlap):
        return "requires_expert_review", f"A new {st or 'study'} was published on a topic Truveliq covers. It is flagged for expert review; {NEUTRAL[0].lower() + NEUTRAL[1:]}"
    if outcome_overlap or followed_benefit:
        return "potentially_relevant", f"A new study was published on a topic related to an outcome Truveliq covers. {NEUTRAL}"
    return "new_research", f"A new study was published. {NEUTRAL}"


# ---------------- safety alert matching ----------------
def classify_reason(reason: str, classification: Optional[str], title: str) -> str:
    t = f"{reason} {title}".lower()
    if any(d in t for d in _UNDECLARED_DRUGS) or re.search(r"undeclared|hidden (?:drug )?ingredient|contains .{0,40}(?:sildenafil|tadalafil)", t):
        return "undeclared_ingredient"
    if re.search(r"salmonella|listeria|e\. coli|lead|heavy metal|mercury|arsenic|thallium|cadmium|microbial|mold|contaminat|foreign", t):
        return "contamination"
    if (classification or "").strip().lower() == "class i" or re.search(r"serious|death|life[- ]threatening|hospitali", t):
        return "serious_notice"
    if re.search(r"recall|withdraw", t):
        return "recall"
    return "enforcement"


def extract_product_names(title: str, product_description: str) -> List[str]:
    names = []
    m = re.search(r"\bRecalls?\s+(.+?)\s+(?:Due to|Because|For|After|Over|Containing|Following)\b", title, re.I)
    if m:
        names.append(m.group(1).strip())
    pd = (product_description or "").strip()
    if pd and pd != title:
        names.append(pd.split(",")[0][:140].strip())
    return list(dict.fromkeys(n for n in names if n))


def extract_ingredients(text: str, directory: List[Dict]) -> List[str]:
    found = [d for d in _UNDECLARED_DRUGS if word_in(d, text)]
    for d in directory:
        for ing in d["ingredients"] + [d["name"]]:
            if word_in(ing, text) and ing.lower() not in [f.lower() for f in found]:
                found.append(ing)
    return found


def match_alert(product_names: List[str], title: str, description: str, firm: str, directory: List[Dict], store: Store) -> Tuple[List[str], str]:
    """Conservative. verified: exact product name AND manufacturer match a known product record.
    ingredient_match: a directory ingredient/name/alias is explicitly named in the product names/title.
    possible_name_match: only fuzzy similarity (or named only in the description); always unverified. Never merges similar products."""
    prods = store.find("supplement_products", {"deleted_at": None})
    if prods and firm:
        sup_by_id = {s["id"]: s["slug"] for s in store.find("supplements", {"deleted_at": None})}
        for p in prods:
            if p.get("manufacturer") and _norm(p["name"]) in {_norm(n) for n in product_names} and _norm(p["manufacturer"]) == _norm(firm):
                if p["supplement_id"] in sup_by_id:
                    return [sup_by_id[p["supplement_id"]]], "verified"
    head = " ".join(product_names + [title])
    ing, fuzzy = [], []
    for d in directory:
        if any(word_in(t, head) for t in d["terms"]):
            ing.append(d["slug"])
            continue
        if any(word_in(t, description) for t in d["terms"]):
            fuzzy.append(d["slug"])
            continue
        heads = tokens(head)
        for t in d["terms"]:
            tt = _norm(t)
            if len(tt) >= 5 and any(SequenceMatcher(None, tt, h).ratio() >= 0.86 for h in heads if abs(len(h) - len(tt)) <= 2):
                fuzzy.append(d["slug"])
                break
    if ing:
        return ing, "ingredient_match"
    if fuzzy:
        return list(dict.fromkeys(fuzzy)), "possible_name_match"
    return [], "possible_name_match"
