"""Directory seed: NAMES, slugs, aliases, category and ingredient names ONLY.
No efficacy claims, no statistics, no citations. Evidence stays empty (review_status 'none') until a real review runs."""
from __future__ import annotations

RESERVED_SLUGS = {"check"}

# (slug, name, aliases, category, ingredients)
SEED = [
    ("vitamin-d", "Vitamin D", ["vitamin d3", "cholecalciferol", "d3"], "vitamin", ["cholecalciferol"]),
    ("vitamin-c", "Vitamin C", ["ascorbic acid"], "vitamin", ["ascorbic acid"]),
    ("vitamin-b12", "Vitamin B12", ["cobalamin", "cyanocobalamin", "methylcobalamin"], "vitamin", ["cobalamin"]),
    ("vitamin-k2", "Vitamin K2", ["menaquinone", "mk-7"], "vitamin", ["menaquinone"]),
    ("vitamin-e", "Vitamin E", ["tocopherol"], "vitamin", ["tocopherol"]),
    ("folate", "Folate", ["folic acid", "vitamin b9"], "vitamin", ["folate"]),
    ("biotin", "Biotin", ["vitamin b7"], "vitamin", ["biotin"]),
    ("magnesium", "Magnesium", ["magnesium glycinate", "magnesium citrate"], "mineral", ["magnesium"]),
    ("zinc", "Zinc", ["zinc picolinate", "zinc gluconate"], "mineral", ["zinc"]),
    ("iron", "Iron", ["ferrous sulfate", "ferrous bisglycinate"], "mineral", ["iron"]),
    ("calcium", "Calcium", ["calcium carbonate", "calcium citrate"], "mineral", ["calcium"]),
    ("selenium", "Selenium", [], "mineral", ["selenium"]),
    ("potassium", "Potassium", [], "mineral", ["potassium"]),
    ("iodine", "Iodine", [], "mineral", ["iodine"]),
    ("melatonin", "Melatonin", [], "hormone", ["melatonin"]),
    ("ashwagandha", "Ashwagandha", ["withania somnifera", "indian ginseng"], "herbal", ["withania somnifera"]),
    ("turmeric-curcumin", "Turmeric / Curcumin", ["turmeric", "curcumin", "curcuma longa"], "herbal", ["curcumin"]),
    ("omega-3", "Omega-3 (Fish Oil)", ["fish oil", "epa dha", "krill oil", "cod liver oil"], "fatty acid", ["eicosapentaenoic acid", "docosahexaenoic acid"]),
    ("creatine", "Creatine", ["creatine monohydrate"], "amino acid", ["creatine"]),
    ("probiotics", "Probiotics", ["lactobacillus", "bifidobacterium", "gut bacteria"], "probiotic", ["lactobacillus", "bifidobacterium"]),
    ("st-johns-wort", "St John's Wort", ["hypericum perforatum"], "herbal", ["hypericum perforatum"]),
    ("collagen", "Collagen", ["collagen peptides", "hydrolyzed collagen"], "protein", ["collagen"]),
    ("coenzyme-q10", "Coenzyme Q10", ["coq10", "ubiquinol", "ubiquinone"], "antioxidant", ["ubiquinone"]),
    ("l-theanine", "L-Theanine", ["theanine"], "amino acid", ["theanine"]),
    ("l-glutamine", "L-Glutamine", ["glutamine"], "amino acid", ["glutamine"]),
    ("l-arginine", "L-Arginine", ["arginine"], "amino acid", ["arginine"]),
    ("5-htp", "5-HTP", ["5-hydroxytryptophan"], "amino acid", ["5-hydroxytryptophan"]),
    ("elderberry", "Elderberry", ["sambucus nigra", "black elderberry"], "herbal", ["sambucus nigra"]),
    ("echinacea", "Echinacea", ["echinacea purpurea"], "herbal", ["echinacea"]),
    ("ginger", "Ginger", ["zingiber officinale"], "herbal", ["zingiber officinale"]),
    ("garlic", "Garlic", ["allium sativum", "aged garlic extract"], "herbal", ["allium sativum"]),
    ("ginseng", "Ginseng", ["panax ginseng", "american ginseng"], "herbal", ["panax ginseng"]),
    ("valerian", "Valerian", ["valerian root", "valeriana officinalis"], "herbal", ["valeriana officinalis"]),
    ("milk-thistle", "Milk Thistle", ["silymarin", "silybum marianum"], "herbal", ["silymarin"]),
    ("saw-palmetto", "Saw Palmetto", ["serenoa repens"], "herbal", ["serenoa repens"]),
    ("green-tea-extract", "Green Tea Extract", ["egcg", "camellia sinensis"], "herbal", ["epigallocatechin gallate"]),
    ("cinnamon", "Cinnamon", ["cinnamomum"], "herbal", ["cinnamomum"]),
    ("berberine", "Berberine", [], "herbal", ["berberine"]),
    ("apple-cider-vinegar", "Apple Cider Vinegar", ["acv"], "other", ["acetic acid"]),
    ("glucosamine-chondroitin", "Glucosamine / Chondroitin", ["glucosamine", "chondroitin"], "other", ["glucosamine", "chondroitin sulfate"]),
    ("fiber-psyllium", "Psyllium Husk", ["psyllium", "fiber supplement"], "fiber", ["psyllium"]),
]


def assert_valid() -> None:
    slugs = [s[0] for s in SEED]
    assert len(slugs) == len(set(slugs)) and not (set(slugs) & RESERVED_SLUGS)
