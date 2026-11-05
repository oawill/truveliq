import json
import re

import httpx

from app import net
from app.config import Settings
from app.labels import CREDENTIAL_CAVEAT, MEDICAL_DISCLAIMER
from app.watch import emails
from app.watch.channels import ResendEmail
from app.watch.notify import render_digest

N = [{"category": "new_research", "title": "New <b>research</b> on Zinc", "body": "A new study & more.", "created_at": "1", "deep_link": {"kind": "update", "ref": "u1"}},
     {"category": "official_safety_alert", "title": "Official safety notice: Acme", "body": "Check the notice.", "created_at": "2", "deep_link": {"kind": "alert", "ref": "a1"}}]


def test_user_facing_constants_use_new_brand():
    assert MEDICAL_DISCLAIMER.startswith("Truveliq is an educational fact-checking tool, not medical advice.")
    assert "Truveliq does not label anyone" in CREDENTIAL_CAVEAT
    assert "TRUVEXA" not in MEDICAL_DISCLAIMER + CREDENTIAL_CAVEAT


def test_openapi_metadata_and_health(make_env):
    e = make_env()
    spec = e.client.get("/openapi.json").json()
    assert spec["info"]["title"] == "Truveliq API" and "Health Claim Verification" in spec["info"]["description"] and "Question the Claim" in spec["info"]["description"]
    assert "TRUVEXA" not in json.dumps(spec)
    assert e.client.get("/api/v1/health").json()["status"] == "ok"


def test_user_agent_and_pubmed_tool_name():
    assert net.USER_AGENT.startswith("Truveliq/")
    from app.evidence.pubmed import PubMedClient
    assert PubMedClient(Settings())._params({})["tool"] == "truveliq"


def test_env_alias_truveliq_env_wins_and_old_name_still_works(monkeypatch):
    monkeypatch.delenv("TRUVELIQ_ENV", raising=False)
    monkeypatch.setenv("TRUVEXA_ENV", "production")
    assert Settings.from_env().env == "production"
    monkeypatch.setenv("TRUVELIQ_ENV", "development")
    assert Settings.from_env().env == "development"
    monkeypatch.delenv("TRUVEXA_ENV")
    assert Settings.from_env().env == "development"


def test_dev_bearer_still_rejected_in_production_regardless_of_alias(make_env):
    from conftest import make_settings
    e = make_env(settings=make_settings("production"))
    assert e.client.get("/api/v1/me", headers={"Authorization": "Bearer dev:a@b.co"}).status_code == 401


def test_digest_email_html_and_text_are_branded_and_safe():
    m = render_digest(N, "https://app.example", "weekly")
    assert m["subject"] == "Truveliq — weekly digest: 2 update(s)"
    assert m["text"].index("OFFICIAL SAFETY ALERTS") < m["text"].index("NEW RESEARCH")
    h = m["html"]
    assert emails.NAVY in h and emails.TEAL in h and "Truveliq — Question the Claim. Trust the Evidence." in h and "Cicerah Technologies Limited" in h
    assert "<b>research</b>" not in h and "&lt;b&gt;research&lt;/b&gt;" in h            # dynamic text is escaped
    assert "<img" not in h and "<link" not in h and "@import" not in h and "url(" not in h   # no external dependencies
    assert all(u.startswith("https://app.example") for u in re.findall(r'href="([^"]+)"', h))
    assert "TRUVEXA" not in h + m["text"]


def test_notification_and_other_email_templates():
    n = emails.notification_email(N[1], "https://app.example")
    assert n["subject"] == "Truveliq — Official safety notice: Acme" and "Open in Truveliq" in n["html"] and "https://app.example/evidence-watch/alerts/a1" in n["text"]
    a = emails.analysis_completed_email("A <video>", "https://app.example/report/1", "https://app.example")
    assert "&lt;video&gt;" in a["html"] and a["subject"].startswith("Truveliq — ")
    w = emails.welcome_email("https://app.example")
    assert "Welcome to Truveliq" in w["html"] and "not medical advice" in w["text"].lower()


def test_resend_from_display_name_keeps_configured_address():
    seen = {}

    def h(r: httpx.Request):
        seen.update(json.loads(r.content))
        return httpx.Response(200, json={"id": "em_1"})
    net.set_transport(httpx.MockTransport(h))
    import asyncio
    s = Settings(resend_api_key="k", email_from="alerts@mail.example.org")
    r = asyncio.new_event_loop().run_until_complete(ResendEmail(s).send("u@x.com", "Truveliq — hi", "t", "<p>t</p>"))
    assert r.ok and seen["from"] == "Truveliq <alerts@mail.example.org>" and seen["html"] == "<p>t</p>"
    assert ResendEmail(Settings(resend_api_key="k", email_from="Custom Name <a@b.org>")).sender == "Custom Name <a@b.org>"
    assert ResendEmail(Settings()).configured is False
