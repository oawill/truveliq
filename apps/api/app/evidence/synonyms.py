"""Small, transparent synonym table for query expansion (query-side only; never used as evidence)."""
from __future__ import annotations

import re
from typing import Dict, List

SYNONYMS: Dict[str, List[str]] = {
    "vitamin d": ["cholecalciferol", "25-hydroxyvitamin D", "ergocalciferol"],
    "vitamin c": ["ascorbic acid"],
    "vitamin b12": ["cobalamin", "cyanocobalamin"],
    "vitamin e": ["tocopherol"],
    "omega-3": ["fish oil", "eicosapentaenoic acid", "docosahexaenoic acid"],
    "fish oil": ["omega-3 fatty acids"],
    "turmeric": ["curcumin", "Curcuma longa"],
    "curcumin": ["turmeric"],
    "apple cider vinegar": ["acetic acid", "vinegar"],
    "ashwagandha": ["Withania somnifera"],
    "melatonin": ["N-acetyl-5-methoxytryptamine"],
    "magnesium": ["magnesium supplementation"],
    "zinc": ["zinc supplementation"],
    "probiotics": ["Lactobacillus", "Bifidobacterium"],
    "garlic": ["Allium sativum"],
    "ginger": ["Zingiber officinale"],
    "green tea": ["Camellia sinensis", "epigallocatechin gallate"],
    "cinnamon": ["Cinnamomum"],
    "st john's wort": ["Hypericum perforatum"],
    "ivermectin": ["ivermectin treatment"],
    "keto": ["ketogenic diet"],
    "intermittent fasting": ["time-restricted eating"],
    "diabetes": ["diabetes mellitus", "type 2 diabetes", "glycemic control", "HbA1c"],
    "high blood pressure": ["hypertension", "blood pressure"],
    "cholesterol": ["hypercholesterolemia", "LDL cholesterol", "dyslipidemia"],
    "heart disease": ["cardiovascular disease", "coronary artery disease"],
    "cancer": ["neoplasms", "tumor"],
    "depression": ["major depressive disorder", "depressive symptoms"],
    "anxiety": ["anxiety disorders", "anxiety symptoms"],
    "weight loss": ["body weight", "obesity", "body mass index"],
    "belly fat": ["abdominal obesity", "visceral fat"],
    "inflammation": ["inflammatory markers", "C-reactive protein"],
    "covid": ["COVID-19", "SARS-CoV-2"],
    "covid-19": ["SARS-CoV-2", "coronavirus disease 2019"],
    "immune system": ["immune function", "immunity"],
    "arthritis": ["osteoarthritis", "rheumatoid arthritis"],
    "insomnia": ["sleep disorders", "sleep quality"],
    "memory": ["cognitive function", "cognition"],
    "detox": ["detoxification"],
}


def expand(term: str, max_extra: int = 3) -> List[str]:
    """Return [term, *synonyms] (deduped, lowercase-insensitive)."""
    t = re.sub(r"\s+", " ", (term or "").strip())
    if not t:
        return []
    out = [t]
    key = t.lower()
    for k, vals in SYNONYMS.items():
        if k == key or k in key.split(",") or (len(k) > 4 and k in key):
            for v in vals:
                if v.lower() not in {o.lower() for o in out}:
                    out.append(v)
    return out[: 1 + max_extra]
