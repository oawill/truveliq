from app.services.supplements import parse_ingredients


def test_parse_ingredients():
    assert parse_ingredients("Vitamin D3 (cholecalciferol) 5000 IU, Zinc 15mg; Proprietary Blend\n and Magnesium") == ["Vitamin D3", "Zinc", "Magnesium"]


def test_endpoint_flags_cure_claims_without_ai(make_env):
    from app.ai.none import NoneProvider
    e = make_env(ai=NoneProvider())
    r = e.client.post("/api/v1/products/check", json={"product_name": "Miracle Tonic", "ingredients": "Turmeric 500mg, Zinc",
                                                      "claimed_benefits": "Cures diabetes. Supports joint comfort.", "medications": "warfarin"}, headers=e.h())
    assert r.status_code == 200, r.text
    b = r.json()
    assert "Cures diabetes." in b["unsupported_cure_claims"]
    assert [i["ingredient"] for i in b["ingredients"]] == ["Turmeric", "Zinc"]
    assert all(x["classification"] == "unable_to_assess" for x in b["benefit_assessments"])
    assert any("interaction screening" in l.lower() for l in b["limitations"]) and "not medical advice" in b["disclaimer"]
    assert any("link only" in n for n in b["ingredients"][0]["regulatory_notes"])
    assert e.client.post("/api/v1/supplements/check", json={"product_name": "X"}, headers=e.h()).status_code == 200


def test_bad_label_image_rejected(make_env):
    e = make_env()
    r = e.client.post("/api/v1/products/check", json={"product_name": "X", "label_image_base64": "!!notbase64"}, headers=e.h())
    assert r.status_code == 422
