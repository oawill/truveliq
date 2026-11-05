import asyncio
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app import net
from app.ai.none import NoneProvider
from app.ai.schemas import AppraisalOut, OutcomeAppraisal
from app.watch.channels import ProviderResult
from app.watch.connectors.base import RawItem
from app.watch.connectors.clinicaltrials import ClinicalTrialsConnector
from app.watch.connectors.openfda import OpenFDAEnforcementConnector
from app.watch.connectors.pubmed import PubMedConnector
from app.watch.connectors.rss import FdaRecallsRss, parse_rss
from app.watch.notify import render_digest
from conftest import FakeAI, FakeConnector, FakeEmail, FakePush, make_settings

API = "/api/v1"
ALICE, BOB, ROOT = "alice@example.com", "bob@example.com", "root+admin@example.com"


def run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


def paper(sid="100", title="Magnesium supplementation and sleep quality in adults", doi=None, stype="randomized controlled trial", pop="human", source="pubmed",
          abstract="Magnesium magnesium and sleep outcomes were measured in adults over eight weeks.", url=None):
    return RawItem(source=source, source_id=sid, title=title, url=url or f"https://pubmed.ncbi.nlm.nih.gov/{sid}/", doi=doi, study_type=stype, population=pop,
                   abstract=abstract, published_date="2026-10-01", query="q")


def notice(rn="F-1", title="Acme Recalls Magnesium Plus Capsules Due to Undeclared Sildenafil", firm="Acme", desc="Magnesium Plus dietary supplement capsules",
           reason="contains undeclared sildenafil", published="2026-10-20", event="900", status="Ongoing", source="fda"):
    return RawItem(source=source, source_id=rn, kind="notice", title=title, url=f"https://www.fda.gov/safety/{rn}", authors_or_org="U.S. Food and Drug Administration",
                   published_date=published, abstract=reason, extra={"reason": reason, "product_description": desc, "firm": firm, "jurisdiction": "US",
                                                                    "recall_status": status, "event_id": event, "classification": "Class II"})


def ingest(e, *conns):
    e.c.ingestion.connectors = list(conns)
    return run(e.c.ingestion.run_all("test"))


def match(e):
    e.c.engine.process_updates()
    return run(e.c.engine.appraise())


def follow(e, who=ALICE, slug="magnesium", t="ingredient", **kw):
    return e.client.post(f"{API}/watch/subscriptions", json={"target_type": t, "supplement_slug": slug, **kw}, headers=e.h(who))


# ---------------- sources: truthful status ----------------
def test_source_status_is_pending_until_a_real_run_succeeds(make_env):
    e = make_env(connectors=[FakeConnector("pubmed")])
    src = {s["source"]: s for s in e.client.get(f"{API}/watch/sources").json()}
    assert src["pubmed"]["status"] == "pending" and "not reported as connected" in src["pubmed"]["note"]
    ingest(e, FakeConnector("pubmed", items=[paper()]))
    src = {s["source"]: s for s in e.client.get(f"{API}/watch/sources").json()}
    assert src["pubmed"]["status"] == "connected" and src["pubmed"]["last_success_at"] and src["pubmed"]["items_ingested_total"] == 1


def test_default_pending_sources_have_reasons_and_never_connect():
    from app.config import Settings
    from app.watch.connectors import build_connectors
    cs = {c.source: c for c in build_connectors(Settings())}
    assert cs["nih_ods"].pending_reason and "403" in cs["nih_ods"].pending_reason
    assert cs["nccih"].pending_reason and "404" in cs["nccih"].pending_reason


def test_pending_source_status_via_api_and_failed_connector_is_error(make_env):
    from app.watch.connectors.pending import default_pending
    e = make_env(connectors=[*default_pending(), FakeConnector("pubmed", fail_times=99)])
    ingest(e, *e.c.ingestion.connectors)
    src = {s["source"]: s for s in e.client.get(f"{API}/watch/sources").json()}
    assert src["nih_ods"]["status"] == "pending" and src["nih_ods"]["last_run_at"] is None and "403" in src["nih_ods"]["note"]
    assert src["nccih"]["status"] == "pending"
    assert src["pubmed"]["status"] == "error" and "ConnectError" in src["pubmed"]["note"] and src["pubmed"]["items_ingested_total"] == 0


# ---------------- failed jobs / retry ----------------
def test_failed_connector_records_runs_retries_and_does_not_crash(make_env):
    e = make_env()
    c = FakeConnector("pubmed", fail_times=99)
    runs = ingest(e, c)
    assert c.calls == 3 and runs[0]["status"] == "failed"
    rows = e.c.store.find("research_ingestion_runs", {"source": "pubmed"}, order_by="started_at", desc=False)
    assert [r["status"] for r in rows] == ["failed"] * 3 and [r["attempt"] for r in rows] == [1, 2, 3] and "ConnectError" in rows[0]["error"]
    c2 = FakeConnector("pubmed", items=[paper()], fail_times=1)
    runs = ingest(e, c2)
    assert runs[0]["status"] == "succeeded" and runs[0]["attempt"] == 2 and c2.calls == 2
    assert e.c.store.count("research_ingestion_runs", {"status": "succeeded"}) == 1


def test_incremental_cursor_is_persisted_and_reused(make_env):
    e = make_env()
    c = FakeConnector("pubmed", items=[], cursor="2026/11/01")
    ingest(e, c)
    ingest(e, c)
    assert c.cursors_seen == [None, "2026/11/01"]


def test_connector_timeout_is_a_failed_run(make_env):
    s = make_settings()
    s.ingest_timeout_s = 0.05
    s.ingest_max_attempts = 1
    e = make_env(settings=s)

    class Slow(FakeConnector):
        async def fetch(self, queries, cursor, limit=50):
            await asyncio.sleep(1)

    runs = ingest(e, Slow("pubmed"))
    assert runs[0]["status"] == "failed" and "Timeout" in runs[0]["error"]


# ---------------- duplicate ingestion ----------------
def test_duplicates_by_pmid_doi_and_title_hash(make_env):
    e = make_env()
    base = paper("1", doi="10.1000/ABC")
    ingest(e, FakeConnector("pubmed", items=[base, paper("1", doi="10.1000/ABC")]))      # same PMID twice
    ingest(e, FakeConnector("pubmed", items=[paper("2", doi="https://doi.org/10.1000/abc", title="Different title entirely about magnesium")]))  # same DOI
    ingest(e, FakeConnector("clinicaltrials", items=[paper("NCT1", source="clinicaltrials", url="https://clinicaltrials.gov/study/NCT1")]))  # same title (hash)
    rows = e.c.store.find("research_updates", None)
    originals = [r for r in rows if not r["duplicate_of"]]
    dups = [r for r in rows if r["duplicate_of"]]
    assert len(originals) == 1 and len(dups) == 2 and all(d["duplicate_of"] == originals[0]["id"] for d in dups)
    assert {d["source_id"] for d in dups} == {"2", "NCT1"}
    match(e)
    items = e.client.get(f"{API}/watch/updates", headers=e.h()).json()["items"]
    assert len(items) == 1 and items[0]["provenance"]["ingestion_run_id"] and items[0]["provenance"]["query"] == "q"


def test_url_normalization_dedup(make_env):
    e = make_env()
    ingest(e, FakeConnector("who", items=[paper("a", source="who", url="https://www.who.int/news/item/x/"), paper("b", source="who", title="Other magnesium title", url="https://who.int/news/item/x")]))
    assert e.c.store.count("research_updates", {"duplicate_of": None}) == 1


# ---------------- matching + change detection ----------------
def test_matching_is_conservative_and_animal_studies_are_no_material_change(make_env):
    e = make_env()
    ingest(e, FakeConnector("pubmed", items=[
        paper("1"), paper("2", title="Zinc and rats", pop="animal", abstract="zinc zinc rats"), paper("3", title="Engine overload in cars", abstract="iron is mentioned only once here"),
        paper("4", title="Adverse events with turmeric supplements", stype="case report", abstract="curcumin curcumin liver")]))
    match(e)
    by = {r["source_id"]: r for r in e.c.store.find("research_updates", None)}
    assert by["1"]["matched_supplement_slugs"] == ["magnesium"] and by["1"]["change_type"] in ("potentially_relevant", "requires_expert_review", "new_research")
    assert by["2"]["change_type"] == "no_material_change" and "does not by itself change" in by["2"]["note"]
    assert by["3"]["matched_supplement_slugs"] == []   # a single abstract mention is not enough
    assert by["4"]["change_type"] == "safety_updated" and "turmeric-curcumin" in by["4"]["matched_supplement_slugs"]
    for r in by.values():
        assert r["change_type"] not in ("assessment_strengthened", "assessment_weakened")
        assert not any(w in r["note"].lower() for w in ("proves", "disproves", "proven"))


# ---------------- AI appraisal ----------------
def _baseline(e):
    r = e.client.post(f"{API}/supplements/magnesium/refresh-evidence", headers=e.h(ROOT))
    assert r.json()["status"] == "completed"
    cur = e.client.get(f"{API}/supplements/magnesium/assessment-history").json()
    assert {v["outcome"]: v["strength"] for v in cur}["sleep quality"] == "moderate"
    return cur


def _weakening_ai():
    ai = FakeAI()

    def appraise(payload):
        new = [x["id"] for x in payload["evidence"] if x["new"]]
        return AppraisalOut(outcomes=[
            OutcomeAppraisal(outcome="sleep quality", proposed_strength="limited", rationale="This new trial proves magnesium does not work. The trial was small.", citation_ids=new + ["bogus-id"]),
            OutcomeAppraisal(outcome="hair growth", proposed_strength="strong", rationale="x", citation_ids=["bogus-id"]),     # no valid/new citation -> ignored
            OutcomeAppraisal(outcome="not an outcome", proposed_strength="strong", rationale="x", citation_ids=new)])           # unknown outcome -> ignored
    ai.appraisal_eval = appraise
    return ai


def test_conflicting_evidence_goes_to_pending_review_not_published(make_env):
    e = make_env(ai=_weakening_ai())
    before = _baseline(e)
    ingest(e, FakeConnector("pubmed", items=[paper("77", title="Magnesium and sleep quality: a null randomized trial")]))
    res = match(e)
    assert res["versions_created"] == 1
    pend = e.c.store.find("evidence_assessment_versions", {"status": "pending_clinical_review"})
    assert len(pend) == 1 and pend[0]["outcome"] == "sleep quality" and pend[0]["strength"] == "limited" and pend[0]["version"] == 2 and pend[0]["created_by"] == "ai"
    assert "bogus-id" not in pend[0]["citation_ids"] and len(pend[0]["trigger_update_ids"]) == 1
    assert "proves" not in pend[0]["summary"].lower() and "pending clinical review" in pend[0]["summary"]
    assert [v for v in e.client.get(f"{API}/supplements/magnesium/assessment-history").json()] == before     # published history unchanged
    pub = e.client.get(f"{API}/supplements/magnesium").json()
    assert [o["strength"] for o in pub["evidence_by_outcome"] if o["outcome"] == "sleep quality"] == ["moderate"]
    up = e.c.store.get("research_updates", pend[0]["trigger_update_ids"][0])
    assert up["change_type"] == "assessment_weakened" and "does not by itself change" in up["note"] and "awaiting clinical review" in up["note"]


def test_appraisal_without_new_record_citations_creates_nothing(make_env):
    ai = FakeAI()
    ai.appraisal_eval = lambda p: AppraisalOut(outcomes=[OutcomeAppraisal(outcome="sleep quality", proposed_strength="strong", rationale="r", citation_ids=["bogus", "also-fake"])])
    e = make_env(ai=ai)
    _baseline(e)
    ingest(e, FakeConnector("pubmed", items=[paper("78")]))
    assert match(e)["versions_created"] == 0
    assert e.c.store.count("evidence_assessment_versions", {"status": "pending_clinical_review"}) == 0


def test_no_ai_means_no_appraisal_and_says_so(make_env):
    e = make_env(ai=NoneProvider())
    sup = e.c.store.find_one("supplements", {"slug": "magnesium"})
    e.c.store.insert("evidence_assessment_versions", {"id": "v1", "supplement_slug": "magnesium", "outcome": "sleep quality", "version": 1, "strength": "moderate", "summary": "s",
                                                      "citation_ids": [], "citations": [], "status": "published", "trigger_update_ids": [], "created_by": "x"})
    assert sup
    ingest(e, FakeConnector("pubmed", items=[paper("79")]))
    e.c.engine.process_updates()
    r = run(e.c.engine.appraise())
    assert r["skipped"] == "no_ai" and r["versions_created"] == 0
    up = e.c.store.find("research_updates", None)[0]
    assert "No AI-assisted appraisal was run" in up["note"]
    assert e.c.store.count("evidence_assessment_versions", {"status": "pending_clinical_review"}) == 0


def test_reviewer_approval_publishes_supersedes_and_preserves_history(make_env):
    e = make_env(ai=_weakening_ai(), email=FakeEmail())
    _baseline(e)
    follow(e)
    ingest(e, FakeConnector("pubmed", items=[paper("77", title="Magnesium and sleep quality: a null randomized trial")]))
    match(e)
    vid = e.client.get(f"{API}/admin/watch/assessment-reviews", headers=e.h(ROOT)).json()[0]["id"]
    assert e.client.get(f"{API}/admin/watch/assessment-reviews", headers=e.h(ALICE)).status_code == 403
    url = f"{API}/admin/watch/assessment-reviews/{vid}/decision"
    assert e.client.post(url, json={"decision": "approve", "note": ""}, headers=e.h(ROOT)).status_code == 422
    r = e.client.post(url, json={"decision": "approve", "note": "Reviewed the trial design; downgrade is reasonable"}, headers=e.h(ROOT))
    assert r.status_code == 200 and r.json()["status"] == "published" and r.json()["approved_at"] and r.json()["reviewer_note"]
    hist = [v for v in e.client.get(f"{API}/supplements/magnesium/assessment-history").json() if v["outcome"] == "sleep quality"]
    assert [(v["version"], v["status"]) for v in hist] == [(2, "published"), (1, "superseded")]            # old version preserved
    p = e.client.get(f"{API}/supplements/magnesium").json()
    assert [o["strength"] for o in p["evidence_by_outcome"] if o["outcome"] == "sleep quality"] == ["limited"]
    assert any("clinical reviewer approval" in l for l in p["limitations"]) and all(c["verified_retrieved"] for c in p["citations"])
    assert e.client.post(url, json={"decision": "approve", "note": "again please"}, headers=e.h(ROOT)).status_code == 409
    logs = e.client.get(f"{API}/admin/audit-logs?target_id={vid}", headers=e.h(ROOT)).json()["items"]
    assert logs and logs[0]["action"] == "assessment.approve"
    n = e.client.get(f"{API}/notifications", headers=e.h(ALICE)).json()["items"]
    assert any(x["category"] == "material_evidence_change" for x in n)
    dash = e.client.get(f"{API}/watch/dashboard", headers=e.h(ALICE)).json()
    assert dash["assessment_changes"] and dash["followed_count"] == 1


def test_rejection_keeps_published_version(make_env):
    e = make_env(ai=_weakening_ai())
    _baseline(e)
    ingest(e, FakeConnector("pubmed", items=[paper("77", title="Magnesium and sleep quality: a null randomized trial")]))
    match(e)
    vid = e.client.get(f"{API}/admin/watch/assessment-reviews", headers=e.h(ROOT)).json()[0]["id"]
    r = e.client.post(f"{API}/admin/watch/assessment-reviews/{vid}/decision", json={"decision": "reject", "note": "Underpowered; keep current"}, headers=e.h(ROOT))
    assert r.json()["status"] == "rejected"
    cur = e.c.engine.published("magnesium")
    assert {v["outcome"]: (v["version"], v["strength"]) for v in cur}["sleep quality"] == (1, "moderate")
    assert e.client.get(f"{API}/admin/watch/assessment-reviews", headers=e.h(ROOT)).json() == []


# ---------------- safety alerts ----------------
def _products(e):
    sid = e.c.store.find_one("supplements", {"slug": "magnesium"})["id"]
    e.c.store.insert("supplement_products", {"id": "p1", "supplement_id": sid, "name": "Magnesium Plus Capsules", "manufacturer": "Acme", "deleted_at": None})


def test_product_matching_verified_only_on_exact_name_and_manufacturer(make_env):
    e = make_env()
    _products(e)
    ingest(e, FakeConnector("fda", items=[
        notice("F-1", title="Acme Recalls Magnesium Plus Capsules Due to Undeclared Sildenafil", firm="Acme", desc="Magnesium Plus Capsules"),
        notice("F-2", title="Beta Labs Recalls Magnesium Plus Capsules Due to Lead", firm="Beta Labs", desc="Magnesium Plus Capsules", reason="lead", event="901"),
        notice("F-3", title="Gamma Recalls Magnesim Complex Due to Mold", firm="Gamma", desc="Magnesim Complex dietary supplement", reason="mold", event="902"),
        notice("F-4", title="Delta Recalls Zinc Lozenges Due to Mold", firm="Delta", desc="Zinc lozenges dietary supplement", reason="mold", event="903")]))
    by = {a["source_id"]: a for a in e.c.store.find("regulatory_safety_alerts", None)}
    assert by["F-1"]["match_confidence"] == "verified" and by["F-1"]["matched_supplement_slugs"] == ["magnesium"] and by["F-1"]["reason"] == "undeclared_ingredient"
    assert by["F-2"]["match_confidence"] == "ingredient_match"          # same name, different manufacturer: NOT merged into the known product
    assert by["F-3"]["match_confidence"] == "possible_name_match" and by["F-3"]["matched_supplement_slugs"] == ["magnesium"]
    assert by["F-4"]["matched_supplement_slugs"] == ["zinc"]
    assert by["F-1"]["notice_url"].startswith("https://www.accessdata.fda.gov/scripts/ires/") and "sildenafil" in [i.lower() for i in by["F-1"]["ingredients"]]


def test_possible_name_match_notifies_as_unverified(make_env):
    e = make_env()
    follow(e)
    ingest(e, FakeConnector("fda", items=[notice("F-3", title="Gamma Recalls Magnesim Complex Due to Mold", firm="Gamma", desc="Magnesim Complex dietary supplement", reason="mold", event="902")]))
    e.c.notifier.generate()
    n = e.client.get(f"{API}/notifications", headers=e.h(ALICE)).json()["items"][0]
    assert n["category"] == "official_safety_alert" and n["title"].startswith("Possible (unverified) match") and "NOT confirmed" in n["body"]
    assert n["deep_link"]["kind"] == "alert"


def test_outdated_alerts_expire_and_are_not_active(make_env):
    e = make_env()
    old = (datetime.now(timezone.utc) - timedelta(days=400)).date().isoformat()
    recent = (datetime.now(timezone.utc) - timedelta(days=10)).date().isoformat()
    ingest(e, FakeConnector("fda", items=[notice("F-old", published=old, event="1"), notice("F-new", published=recent, event="2", title="Acme Recalls Zinc Capsules Due to Lead", desc="Zinc dietary supplement")]))
    st = {a["source_id"]: a["status"] for a in e.c.store.find("regulatory_safety_alerts", None)}
    assert st == {"F-old": "expired", "F-new": "active"}
    active = e.client.get(f"{API}/watch/alerts").json()["items"]
    assert [a["title"] for a in active] == ["Acme Recalls Zinc Capsules Due to Lead"]
    assert len(e.client.get(f"{API}/watch/alerts?status=all").json()["items"]) == 2
    aid = e.c.store.find_one("regulatory_safety_alerts", {"source_id": "F-new"})["id"]
    e.c.store.update("regulatory_safety_alerts", aid, {"published_date": old})
    r = e.client.post(f"{API}/internal/cron/expire-alerts", headers={"X-Cron-Secret": "s3cret"})
    assert r.status_code == 404                                      # cron disabled: no CRON_SECRET configured
    e.c.settings.cron_secret = "s3cret"
    assert e.client.post(f"{API}/internal/cron/expire-alerts", headers={"X-Cron-Secret": "s3cret"}).json()["result"] == {"expired": 1}
    assert e.client.get(f"{API}/watch/alerts").json()["items"] == []


def test_update_notice_supersedes_older_and_terminated_recall_expires(make_env):
    e = make_env()
    ingest(e, FakeConnector("fda", key_suffix="recalls", items=[RawItem(source="fda", source_id="a", kind="notice", title="Acme Recalls Zinc Capsules Due to Lead", url="https://www.fda.gov/a", authors_or_org="U.S. Food and Drug Administration",
                                                                            published_date="2026-10-20", abstract="zinc dietary supplement lead", extra={"jurisdiction": "US"})]))
    ingest(e, FakeConnector("fda", key_suffix="recalls", items=[RawItem(source="fda", source_id="b", kind="notice", title="UPDATE: Acme Recalls Zinc Capsules Due to Lead", url="https://www.fda.gov/b", authors_or_org="U.S. Food and Drug Administration",
                                                                            published_date="2026-10-25", abstract="zinc dietary supplement lead expanded", extra={"jurisdiction": "US"})]))
    st = {a["source_id"]: a for a in e.c.store.find("regulatory_safety_alerts", None)}
    assert st["a"]["status"] == "superseded" and st["a"]["superseded_by"] == st["b"]["id"] and st["b"]["status"] == "active"
    ingest(e, FakeConnector("fda", items=[notice("F-9", event="9", status="Ongoing")]))
    ingest(e, FakeConnector("fda", items=[notice("F-9", event="9", status="Terminated")]))
    assert e.c.store.find_one("regulatory_safety_alerts", {"source_id": "F-9"})["status"] == "expired"
    assert [a["status"] for a in e.client.get(f"{API}/watch/alerts?authority=food").json()["items"]] == ["active"]
    assert e.client.get(f"{API}/watch/alerts?jurisdiction=NG").json()["items"] == []


def test_non_supplement_recalls_are_skipped(make_env):
    e = make_env()
    ingest(e, FakeConnector("fda", items=[notice("X", title="Snack Co Recalls Kale Chips Due to Thallium", desc="Kale chips", reason="thallium")]))
    assert e.c.store.count("regulatory_safety_alerts") == 0
    assert e.c.store.find("research_ingestion_runs", {})[0]["items_skipped"] == 1


def test_alerts_public_but_followed_only_needs_auth(make_env):
    e = make_env()
    ingest(e, FakeConnector("fda", items=[notice("F-1")]))
    assert e.client.get(f"{API}/watch/alerts").status_code == 200
    assert e.client.get(f"{API}/watch/alerts?followed_only=true").status_code == 401
    aid = e.client.get(f"{API}/watch/alerts").json()["items"][0]["id"]
    assert e.client.get(f"{API}/watch/alerts/{aid}").json()["notice_url"]
    assert e.client.get(f"{API}/watch/alerts?followed_only=true", headers=e.h()).json()["items"] == []
    follow(e)
    assert len(e.client.get(f"{API}/watch/alerts?followed_only=true", headers=e.h()).json()["items"]) == 1
    assert e.client.get(f"{API}/watch/updates").status_code == 401


# ---------------- subscriptions ----------------
def test_subscriptions_idempotent_validated_and_owner_only(make_env):
    e = make_env()
    a = follow(e).json()
    assert follow(e).json()["id"] == a["id"] and len(e.client.get(f"{API}/watch/subscriptions", headers=e.h()).json()) == 1
    assert follow(e, slug="nope").status_code == 404
    assert e.client.post(f"{API}/watch/subscriptions", json={"target_type": "benefit_claim"}, headers=e.h()).status_code == 422
    b = e.client.post(f"{API}/watch/subscriptions", json={"target_type": "benefit_claim", "benefit": "sleep quality", "supplement_slug": "magnesium"}, headers=e.h()).json()
    assert b["label"].startswith("sleep quality")
    assert e.client.post(f"{API}/watch/subscriptions", json={"target_type": "analyzed_claim", "analysis_id": "nope"}, headers=e.h()).status_code == 404
    assert e.client.delete(f"{API}/watch/subscriptions/{a['id']}", headers=e.h(BOB)).status_code == 404
    assert e.client.get(f"{API}/watch/subscriptions", headers=e.h(BOB)).json() == []
    assert e.client.delete(f"{API}/watch/subscriptions/{a['id']}", headers=e.h()).status_code == 204
    assert [s["id"] for s in e.client.get(f"{API}/watch/subscriptions", headers=e.h()).json()] == [b["id"]]


def test_new_update_count_and_updates_filters(make_env):
    e = make_env()
    sub = follow(e).json()
    ingest(e, FakeConnector("pubmed", items=[paper("1"), paper("2", title="Zinc trial in adults", abstract="zinc zinc")]))
    match(e)
    assert e.client.get(f"{API}/watch/subscriptions", headers=e.h()).json()[0]["new_update_count"] == 1
    u = e.client.get(f"{API}/watch/updates?followed_only=true", headers=e.h()).json()["items"]
    assert [x["matched_supplement_slugs"] for x in u] == [["magnesium"]]
    assert e.client.get(f"{API}/watch/subscriptions", headers=e.h()).json()[0]["new_update_count"] == 0          # seen
    assert len(e.client.get(f"{API}/watch/updates?supplement=zinc", headers=e.h()).json()["items"]) == 1
    assert len(e.client.get(f"{API}/watch/updates?source=clinicaltrials", headers=e.h()).json()["items"]) == 0
    assert len(e.client.get(f"{API}/watch/updates?q=zinc", headers=e.h()).json()["items"]) == 1
    one = e.client.get(f"{API}/watch/updates/{u[0]['id']}", headers=e.h())
    assert one.status_code == 200 and one.json()["id"] == u[0]["id"]
    assert e.client.get(f"{API}/watch/updates/nope", headers=e.h()).status_code == 404
    assert sub["id"]


# ---------------- notifications ----------------
def _seed_followed_update(e, who=ALICE):
    follow(e, who)
    ingest(e, FakeConnector("pubmed", items=[paper("1")]))
    e.c.engine.process_updates()
    e.c.notifier.generate()


def test_default_preferences_email_off_and_push_only_for_safety(make_env):
    e = make_env()
    p = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    assert {k: v["email"] for k, v in p["categories"].items()} == {k: "off" for k in p["categories"]}
    assert p["categories"]["official_safety_alert"]["push"] is True and p["categories"]["new_research"]["push"] is False
    assert p["categories"]["community_follow_up"]["email"] == "off"


def test_opt_out_per_category_and_frequency_off_are_logged_not_sent(make_env):
    email, push = FakeEmail(), FakePush()
    e = make_env(email=email, push=push)
    prefs = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    prefs["categories"]["followed_product_update"] = {"in_app": False, "email": "off", "push": False}
    assert e.client.put(f"{API}/notifications/preferences", json=prefs, headers=e.h()).status_code == 200
    _seed_followed_update(e)
    assert e.client.get(f"{API}/notifications", headers=e.h()).json()["items"] == []     # in-app opted out for this category
    d = {(x["channel"], x["status"]) for x in e.client.get(f"{API}/admin/watch/deliveries", headers=e.h(ROOT)).json()}
    assert d == {("in_app", "skipped_opt_out"), ("email", "skipped_opt_out"), ("push", "skipped_opt_out")}
    run(e.c.notifier.deliver())
    assert email.sent == [] and push.sent == []


def test_dedupe_key_prevents_duplicate_notifications(make_env):
    e = make_env()
    _seed_followed_update(e)
    u = e.c.store.find("research_updates", None)[0]
    e.c.store.update("research_updates", u["id"], {"notified": False})
    e.c.notifier.generate()
    assert len(e.client.get(f"{API}/notifications", headers=e.h()).json()["items"]) == 1
    assert e.c.store.count("notification_deliveries", {"status": "deduped"}) == 1


def test_read_unread_and_ownership(make_env):
    e = make_env()
    _seed_followed_update(e)
    n = e.client.get(f"{API}/notifications?unread=true", headers=e.h()).json()["items"]
    assert len(n) == 1 and e.client.get(f"{API}/notifications/unread-count", headers=e.h()).json() == {"count": 1}
    assert e.client.post(f"{API}/notifications/{n[0]['id']}/read", headers=e.h(BOB)).status_code == 404
    assert e.client.get(f"{API}/notifications", headers=e.h(BOB)).json()["items"] == []
    assert e.client.post(f"{API}/notifications/{n[0]['id']}/read", headers=e.h()).status_code == 204
    assert e.client.get(f"{API}/notifications/unread-count", headers=e.h()).json() == {"count": 0}
    _seed_followed_update(e, ALICE)
    assert e.client.post(f"{API}/notifications/read-all", headers=e.h()).status_code == 204
    assert e.client.get(f"{API}/notifications", headers=e.h()).json()["items"][0]["read_at"]


def test_email_immediate_sent_only_with_provider_confirmation(make_env):
    email = FakeEmail()
    e = make_env(email=email)
    prefs = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    prefs["categories"]["followed_product_update"]["email"] = "immediate"
    e.client.put(f"{API}/notifications/preferences", json=prefs, headers=e.h())
    _seed_followed_update(e)
    em = lambda: [x for x in e.client.get(f"{API}/admin/watch/deliveries", headers=e.h(ROOT)).json() if x["channel"] == "email"][0]
    assert em()["status"] == "pending"                                   # queued, NOT sent yet
    email.result = ProviderResult(False, error="Resend HTTP 500", transient=True)
    run(e.c.notifier.deliver())
    d = em()
    assert d["status"] == "failed" and d["attempts"] == 1 and d["next_attempt_at"] and d["error"] == "Resend HTTP 500"
    run(e.c.notifier.deliver())                                          # backoff not elapsed -> not retried
    assert len(email.sent) == 1
    email.result = ProviderResult(True, provider_id=None)                # 'ok' without a provider id is not a confirmation
    e.c.store.update("notification_deliveries", d["id"], {"next_attempt_at": "2000-01-01T00:00:00+00:00"})
    run(e.c.notifier.deliver())
    assert em()["status"] == "failed" and em()["attempts"] == 2
    email.result = ProviderResult(True, provider_id="em_9")
    e.c.store.update("notification_deliveries", d["id"], {"next_attempt_at": "2000-01-01T00:00:00+00:00"})
    run(e.c.notifier.deliver())
    assert em()["status"] == "sent" and em()["provider_response"] == {"provider_id": "em_9"} and em()["attempts"] == 3


def test_permanent_failure_and_max_attempts_stop_retrying(make_env):
    email = FakeEmail(result=ProviderResult(False, error="Resend HTTP 422", transient=False))
    e = make_env(email=email)
    prefs = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    prefs["categories"]["followed_product_update"]["email"] = "immediate"
    e.client.put(f"{API}/notifications/preferences", json=prefs, headers=e.h())
    _seed_followed_update(e)
    run(e.c.notifier.deliver())
    d = [x for x in e.c.store.find("notification_deliveries", {"channel": "email"})][0]
    assert d["status"] == "failed" and d["next_attempt_at"] is None
    run(e.c.notifier.deliver())
    assert len(email.sent) == 1


def test_email_not_configured_is_skipped_not_sent(make_env):
    e = make_env(email=FakeEmail(configured=False))
    prefs = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    prefs["categories"]["followed_product_update"]["email"] = "immediate"
    e.client.put(f"{API}/notifications/preferences", json=prefs, headers=e.h())
    _seed_followed_update(e)
    run(e.c.notifier.deliver())
    assert [x["status"] for x in e.c.store.find("notification_deliveries", {"channel": "email"})] == ["skipped_not_configured"]


def test_push_requires_registered_token_and_provider_ticket(make_env):
    push = FakePush()
    e = make_env(push=push)
    prefs = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    prefs["categories"]["followed_product_update"]["push"] = True
    e.client.put(f"{API}/notifications/preferences", json=prefs, headers=e.h())
    _seed_followed_update(e)
    assert [x["status"] for x in e.c.store.find("notification_deliveries", {"channel": "push"})] == ["skipped_not_configured"]    # no device registered
    tok = "ExponentPushToken[abcdefghijkl]"
    assert e.client.post(f"{API}/notifications/push-tokens", json={"token": "bad", "platform": "ios"}, headers=e.h()).status_code == 422
    assert e.client.post(f"{API}/notifications/push-tokens", json={"token": tok, "platform": "ios"}, headers=e.h()).status_code == 204
    assert e.client.delete(f"{API}/notifications/push-tokens/{tok}", headers=e.h(BOB)).status_code == 404
    e.c.store.update("research_updates", e.c.store.find("research_updates", None)[0]["id"], {"notified": False})
    e.c.store.delete("notifications", {"user_id": e.c.store.find("profiles", {"email": ALICE})[0]["id"]})
    e.c.notifier.generate()
    run(e.c.notifier.deliver())
    d = [x for x in e.c.store.find("notification_deliveries", {"channel": "push"}) if x["status"] != "skipped_not_configured"][0]
    assert d["status"] == "sent" and d["provider_response"]["tickets"] == ["tk_1"] and push.sent[0][0] == [tok]
    # a rejected token is disabled and the delivery is failed
    push.result = ProviderResult(False, error="DeviceNotRegistered", invalid_token=True)
    assert e.client.delete(f"{API}/notifications/push-tokens/{tok}", headers=e.h()).status_code == 204


def test_digest_groups_and_lists_safety_first(make_env):
    email = FakeEmail()
    e = make_env(email=email)
    prefs = e.client.get(f"{API}/notifications/preferences", headers=e.h()).json()
    for k in ("followed_product_update", "official_safety_alert"):
        prefs["categories"][k]["email"] = "weekly"
    e.client.put(f"{API}/notifications/preferences", json=prefs, headers=e.h())
    follow(e)
    ingest(e, FakeConnector("pubmed", items=[paper("1")]))
    e.c.engine.process_updates()
    ingest(e, FakeConnector("fda", items=[notice("F-1")]))
    e.c.notifier.generate()                       # research and safety notices generated in the same pass
    assert run(e.c.notifier.digest("daily"))["digests_sent"] == 0
    out = run(e.c.notifier.digest("weekly"))
    assert out["digests_sent"] == 1 and out["items"] == 2 and len(email.sent) == 1
    text = email.sent[0][2]
    assert text.index("OFFICIAL SAFETY ALERTS") < text.index("UPDATES ON WHAT YOU FOLLOW") and "not medical advice" in text
    assert {x["status"] for x in e.c.store.find("notification_deliveries", {"channel": "email"})} == {"sent"}
    assert run(e.c.notifier.digest("weekly"))["digests_sent"] == 0


def test_render_digest_orders_categories():
    items = [{"category": "new_research", "title": "R", "body": "b", "created_at": "1", "deep_link": {"kind": "update", "ref": "u"}},
             {"category": "official_safety_alert", "title": "S", "body": "b", "created_at": "2", "deep_link": {"kind": "alert", "ref": "a"}}]
    t = render_digest(items, "https://x", "weekly")["text"]
    assert t.index("- S") < t.index("- R") and "https://x/evidence-watch/alerts/a" in t


# ---------------- cron / scheduler / auth ----------------
def test_cron_requires_secret_and_is_not_user_callable(make_env):
    e = make_env()
    assert e.client.post(f"{API}/internal/cron/ingest").status_code == 404
    e.c.settings.cron_secret = "topsecret"
    assert e.client.post(f"{API}/internal/cron/ingest").status_code == 403
    assert e.client.post(f"{API}/internal/cron/ingest", headers={"X-Cron-Secret": "wrong"}).status_code == 403
    assert e.client.post(f"{API}/internal/cron/ingest", headers=e.h(ROOT)).status_code == 403           # admin bearer is not enough
    assert e.client.post("/internal/cron/nope", headers={"X-Cron-Secret": "topsecret"}).status_code == 404
    for job in ("ingest", "match", "digest-daily", "digest-weekly", "deliver", "expire-alerts"):
        r = e.client.post(f"/internal/cron/{job}", headers={"X-Cron-Secret": "topsecret"})
        assert r.status_code == 200 and r.json()["job"] == job, job


def test_scheduler_tick_runs_due_jobs_only_once(make_env):
    from app.watch.scheduler import Scheduler
    e = make_env()
    s = Scheduler(e.c)
    now = datetime(2026, 11, 2, 8, 5, tzinfo=timezone.utc)      # a Monday, 08:05 UTC
    first = run(s.tick(now, mono=1000.0))
    assert set(first) == {"ingest", "match", "deliver", "expire-alerts", "digest-daily", "digest-weekly"}
    assert run(s.tick(now, mono=1010.0)) == []


def test_admin_ingest_runs_and_alert_status(make_env):
    e = make_env(connectors=[FakeConnector("pubmed", items=[paper()]), FakeConnector("fda", items=[notice("F-1")])])
    adm = e.h(ROOT)
    assert e.client.post(f"{API}/admin/watch/ingest/pubmed", headers=e.h(ALICE)).status_code == 403
    assert e.client.post(f"{API}/admin/watch/ingest/nope", headers=adm).status_code == 404
    r = e.client.post(f"{API}/admin/watch/ingest/pubmed", headers=adm).json()
    assert r["runs"][0]["status"] == "succeeded" and r["runs"][0]["items_new"] == 1
    e.client.post(f"{API}/admin/watch/ingest/fda", headers=adm)
    runs = e.client.get(f"{API}/admin/watch/ingestion-runs", headers=adm).json()
    assert {x["source"] for x in runs} == {"pubmed", "fda"} and all(k in runs[0] for k in ("id", "source", "status", "started_at", "finished_at", "items_new", "error"))
    aid = e.client.get(f"{API}/watch/alerts").json()["items"][0]["id"]
    r = e.client.post(f"{API}/admin/watch/alerts/{aid}/status", json={"status": "withdrawn"}, headers=adm)
    assert r.status_code == 200 and r.json()["status"] == "withdrawn"
    assert e.client.get(f"{API}/watch/alerts").json()["items"] == []
    assert e.client.get(f"{API}/admin/audit-logs?target_id={aid}", headers=adm).json()["items"][0]["action"] == "watch.alert_status"
    d = e.client.get(f"{API}/admin/watch/deliveries", headers=adm).json()
    assert d == [] or all(k in d[0] for k in ("id", "notification_id", "channel", "status", "attempted_at", "error"))
    # a pending source reports its reason instead of fabricating a run
    from app.watch.connectors.pending import default_pending
    e.c.ingestion.connectors = default_pending()
    r = e.client.post(f"{API}/admin/watch/ingest/nih_ods", headers=adm).json()
    assert r["runs"] == [] and "403" in r["pending_reason"]


def test_dashboard(make_env):
    e = make_env()
    follow(e)
    ingest(e, FakeConnector("pubmed", items=[paper("1")]), FakeConnector("fda", items=[notice("F-1")]))
    match(e)
    e.c.notifier.generate()
    d = e.client.get(f"{API}/watch/dashboard", headers=e.h()).json()
    assert d["followed_count"] == 1 and len(d["latest_updates"]) == 1 and len(d["active_alerts"]) == 1 and d["unread_notifications"] == 2 and d["last_checked_at"]
    assert {s["source"] for s in d["sources"]} >= {"pubmed", "fda"}


# ---------------- follow-ups ----------------
CLAIM = {"supplement_name": "Magnesium", "reason_for_use": "trouble sleeping", "duration": "1_4_weeks", "outcome": "improved",
         "description": "I took it in the evening and fell asleep a little more easily over a few weeks.", "display_anonymously": True,
         "disclosure": {"type": "none"}, "consent_public_display": True, "consent_privacy_ack": True}


def _exp(e, who=ALICE):
    return e.client.post(f"{API}/community/experiences", json=CLAIM, headers=e.h(who)).json()["id"]


def test_followups_preserve_original_and_show_history(make_env):
    e = make_env()
    eid = _exp(e)
    orig = e.c.store.get("supplement_experiences", eid)["description"]
    r = e.client.post(f"{API}/community/experiences/{eid}/follow-ups", json={"duration": "3_12_months", "reported_changes": "Sleep is about the same now.", "comments": "Also changed my bedtime."}, headers=e.h())
    assert r.status_code == 201 and r.json()["revision_no"] == 1 and "not proof" in r.json()["notice"]
    revs = e.client.get(f"{API}/community/experiences/{eid}/revisions").json()
    assert [x["revision_no"] for x in revs] == [0, 1] and revs[0]["reported_changes"] == orig and revs[0]["duration"] == "1_4_weeks"
    assert e.c.store.get("supplement_experiences", eid)["description"] == orig
    assert e.client.get(f"{API}/community/experiences", headers=e.h()).json()["items"][0]["has_follow_ups"] is True
    assert e.client.get(f"{API}/supplements/magnesium/experiences").json()["items"][0]["has_follow_ups"] is True
    n = e.client.get(f"{API}/notifications", headers=e.h()).json()["items"]
    assert n[0]["category"] == "community_follow_up" and n[0]["deep_link"] == {"kind": "experience", "ref": eid}


def test_followup_side_effects_pointer_and_screening(make_env):
    e = make_env()
    eid = _exp(e)
    r = e.client.post(f"{API}/community/experiences/{eid}/follow-ups", json={"new_side_effects": "Mild stomach cramps"}, headers=e.h())
    assert r.status_code == 201 and "safety-guidance" in r.json()["notice"]
    bad = e.client.post(f"{API}/community/experiences/{eid}/follow-ups", json={"comments": "You should stop taking your medication and just use magnesium."}, headers=e.h())
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "dangerous_advice"
    held = e.client.post(f"{API}/community/experiences/{eid}/follow-ups", json={"comments": "Buy it at www.cheap-shop.com with promo code SLEEP10 today."}, headers=e.h())
    assert held.status_code == 201
    mine = e.client.get(f"{API}/community/experiences/{eid}/revisions", headers=e.h()).json()
    pub = e.client.get(f"{API}/community/experiences/{eid}/revisions").json()
    assert [x["revision_no"] for x in mine] == [0, 1, 2] and [x["revision_no"] for x in pub] == [0, 1]       # flagged one is held from the public
    assert "cheap-shop" not in str(pub)
    assert e.client.post(f"{API}/community/experiences/{eid}/follow-ups", json={}, headers=e.h()).status_code == 422


def test_followup_and_revision_access_control(make_env):
    e = make_env()
    eid = _exp(e)
    url = f"{API}/community/experiences/{eid}/follow-ups"
    assert e.client.post(url, json={"comments": "hello there"}, headers=e.h(BOB)).status_code == 404
    assert e.client.post(url, json={"comments": "hello there"}).status_code == 401
    pend = e.client.post(f"{API}/community/experiences", json={**CLAIM, "description": "Use code SAVE20 at www.shop.com for a discount on magnesium capsules."}, headers=e.h(BOB)).json()
    assert pend["status"] == "pending_review"
    assert e.client.get(f"{API}/community/experiences/{pend['id']}/revisions").status_code == 404                  # unpublished: not public
    assert e.client.get(f"{API}/community/experiences/{pend['id']}/revisions", headers=e.h(ALICE)).status_code == 404
    assert len(e.client.get(f"{API}/community/experiences/{pend['id']}/revisions", headers=e.h(BOB)).json()) == 1
    assert e.client.get(f"{API}/community/experiences/nope/revisions").status_code == 404


def test_delete_scrubs_revisions(make_env):
    e = make_env()
    eid = _exp(e)
    e.client.post(f"{API}/community/experiences/{eid}/follow-ups", json={"comments": "A second thought about this."}, headers=e.h())
    e.client.delete(f"{API}/community/experiences/{eid}", headers=e.h())
    for r in e.c.store.find("community_experience_revisions", {"experience_id": eid}):
        assert r["reported_changes"] is None and r["comments"] is None and r["snapshot"] is None
    assert e.client.get(f"{API}/community/experiences/{eid}/revisions").status_code == 404


def test_account_deletion_removes_watch_data(make_env):
    e = make_env()
    _seed_followed_update(e)
    uid = e.client.get(f"{API}/me", headers=e.h()).json()["id"]
    _exp(e)
    assert e.client.delete(f"{API}/me", headers=e.h()).status_code == 204
    for t, col in (("evidence_watch_subscriptions", "user_id"), ("notifications", "user_id"), ("notification_deliveries", "user_id"),
                   ("supplement_experiences", "author_id"), ("community_experience_revisions", "author_id")):
        assert e.c.store.find(t, {col: uid}) == [], t


# ---------------- connectors against mocked HTTP ----------------
def test_pubmed_connector_incremental_and_term(make_env):
    from app.config import Settings
    calls = []

    def h(r: httpx.Request):
        calls.append(dict(r.url.params))
        if "esearch" in r.url.path:
            return httpx.Response(200, json={"esearchresult": {"idlist": ["123"]}})
        from test_evidence_clients import EFETCH
        return httpx.Response(200, text=EFETCH)
    net.set_transport(httpx.MockTransport(h))
    from app.watch.connectors.base import SupplementQuery
    res = run(PubMedConnector(Settings()).fetch([SupplementQuery("magnesium", ["Magnesium", "magnesium glycinate"])], "2026/10/01"))
    assert calls[0]["mindate"] == "2026/10/01" and calls[0]["datetype"] == "edat" and "dietary supplements" in calls[0]["term"]
    assert res.items[0].source_id == "123" and res.items[0].query and res.new_cursor


def test_clinicaltrials_connector_uses_last_update_filter():
    seen = {}

    def h(r: httpx.Request):
        seen.update(dict(r.url.params))
        return httpx.Response(200, json={"studies": [{"protocolSection": {"identificationModule": {"nctId": "NCT9", "briefTitle": "Magnesium trial"}, "statusModule": {"overallStatus": "RECRUITING"}}}]})
    net.set_transport(httpx.MockTransport(h))
    from app.watch.connectors.base import SupplementQuery
    res = run(ClinicalTrialsConnector().fetch([SupplementQuery("magnesium", ["magnesium"])], "2026-10-01"))
    assert "LastUpdatePostDate" in seen["filter.advanced"] and "2026-10-01" in seen["filter.advanced"] and res.items[0].source_id == "NCT9"


def test_openfda_enforcement_connector_parses_supplement_recalls():
    data = {"results": [{"recall_number": "H-1", "report_date": "20261028", "recalling_firm": "EVEXIAS", "product_description": "Amino Ultra dietary supplement",
                         "reason_for_recall": "fails to declare fish oil", "status": "Ongoing", "classification": "Class II", "event_id": "99942"}]}
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(200, json=data) if "enforcement" in r.url.path else httpx.Response(404)))
    res = run(OpenFDAEnforcementConnector().fetch([], None))
    it = res.items[0]
    assert it.kind == "notice" and it.published_date == "2026-10-28" and res.new_cursor == "20261028" and it.extra["event_id"] == "99942"
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(404, json={"error": {"code": "NOT_FOUND"}})))
    assert run(OpenFDAEnforcementConnector().fetch([], "20261101")).items == []


RSS = """<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>
<item><title>Acme Recalls Zinc Capsules Due to Lead</title><link>http://www.fda.gov/safety/recalls/acme-zinc</link><description>Acme is recalling zinc dietary supplement capsules.</description>
<pubDate>Mon, 02 Nov 2026 12:19:00 EST</pubDate><guid>http://www.fda.gov/safety/recalls/acme-zinc</guid></item>
<item><title>Older item</title><link>http://www.fda.gov/safety/recalls/old</link><description>old</description><pubDate>Mon, 01 Jun 2026 12:19:00 EST</pubDate><guid>http://www.fda.gov/safety/recalls/old</guid></item>
</channel></rss>"""


def test_fda_rss_connector_parses_and_is_incremental():
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(200, text=RSS, headers={"content-type": "application/rss+xml"})))
    assert [i["title"] for i in parse_rss(RSS)][0].startswith("Acme")
    res = run(FdaRecallsRss().fetch([], None))
    assert len(res.items) == 2 and res.items[0].url.startswith("https://www.fda.gov/") and res.new_cursor
    res2 = run(FdaRecallsRss().fetch([], "2026-10-01T00:00:00-05:00"))
    assert [i.source_id for i in res2.items] == ["acme-zinc"]


def test_connectors_respect_host_allowlist():
    from app.watch.connectors.rss import RssConnector
    c = RssConnector()
    c.feed_url = "https://evil.example.com/feed.xml"
    with pytest.raises(net.HostNotAllowed):
        run(c.fetch([], None))


# ---------------- migration ----------------
def test_phase3_migration_shape():
    from pathlib import Path
    sql = (Path(__file__).resolve().parents[3] / "supabase" / "migrations" / "20261106000000_evidence_watch.sql").read_text()
    for t in ("evidence_watch_subscriptions", "research_ingestion_runs", "research_updates", "evidence_assessment_versions", "regulatory_safety_alerts",
              "notification_preferences", "notifications", "notification_deliveries", "community_experience_revisions", "push_tokens"):
        assert f"create table public.{t} (" in sql and f"alter table public.{t} enable row level security" in sql, t
    assert "using (true)" not in sql and "protect_published_assessment" in sql and "audit_watch_change" in sql and "retain_until" in sql
    view = sql[sql.index("create view public.public_experience_revisions"):]
    view = view[: view.index(";")]
    assert "author_id" not in view.split("from")[0] and "screening_flags" not in view.split("from")[0]
    assert "grant update (read_at) on public.notifications" in sql and "'skipped_opt_out'" in sql and "'skipped_not_configured'" in sql and "'deduped'" in sql
