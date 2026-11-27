"""Serverless (Vercel) mode: jobs finish inside the request, stale jobs fail, dependency pins agree."""
import re
from pathlib import Path

import pytest
from conftest import make_settings

from app.config import Settings

API = "/api/v1"
ROOT = Path(__file__).resolve().parents[1]
URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"


def _inline():
    s = make_settings()
    s.inline_jobs = True
    return s


def test_inline_job_is_finished_when_create_returns(make_env):
    e = make_env(settings=_inline())
    r = e.client.post(f"{API}/analyses", json={"url": URL}, headers=e.h())
    assert r.status_code == 202
    # no polling: the very next read must already be final
    assert e.client.get(f"{API}/analyses/{r.json()['id']}", headers=e.h()).json()["status"] == "completed"


def test_stale_inline_job_is_marked_failed(make_env):
    e = make_env(settings=_inline())
    aid = e.client.post(f"{API}/analyses", json={"url": URL}, headers=e.h()).json()["id"]
    e.c.store.update("analysis_jobs", aid, {"status": "retrieving", "updated_at": "2020-01-01T00:00:00+00:00"})
    j = e.client.get(f"{API}/analyses/{aid}", headers=e.h()).json()
    assert j["status"] == "failed" and "too long" in j["error_message"]


def test_vercel_dependencies_match_requirements():
    req = {ln.strip() for ln in (ROOT / "requirements.txt").read_text().splitlines() if ln.strip() and not ln.startswith(("#", "pytest", "ruff"))}
    block = (ROOT / "pyproject.toml").read_text().split("dependencies = [")[1].split("\n]")[0]
    assert set(re.findall(r'"([^"]+)"', block)) == req


@pytest.mark.parametrize("var", ["VERCEL", "VERCEL_ENV"])
def test_vercel_is_always_production(monkeypatch, var):
    monkeypatch.setenv("TRUVELIQ_ENV", "development")
    monkeypatch.setenv(var, "1")
    s = Settings.from_env()
    assert s.is_production and not s.dev_auth_allowed and s.inline_jobs
    s.supabase_url = ""
    s.supabase_jwt_secret = ""
    with pytest.raises(RuntimeError):  # refuses to start without real auth configuration
        s.validate_for_startup()
