import jwt

from conftest import make_settings


def test_dev_bearer_accepted_in_development(make_env):
    e = make_env()
    r = e.client.get("/api/v1/me", headers=e.h("bob@example.com"))
    assert r.status_code == 200 and r.json()["role"] == "user"
    assert e.client.get("/api/v1/me", headers=e.h("bob+admin@example.com")).json()["role"] == "admin"


def test_dev_bearer_rejected_in_production(make_env):
    e = make_env(settings=make_settings("production"))
    r = e.client.get("/api/v1/me", headers={"Authorization": "Bearer dev:bob@example.com"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "unauthorized"


def test_missing_and_bad_tokens(make_env):
    e = make_env()
    assert e.client.get("/api/v1/me").status_code == 401
    assert e.client.get("/api/v1/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_supabase_jwt_hs256(make_env):
    e = make_env()
    tok = jwt.encode({"sub": "11111111-1111-1111-1111-111111111111", "email": "j@x.com", "aud": "authenticated", "exp": 4102444800}, "test-secret", algorithm="HS256")
    assert e.client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"}).json()["email"] == "j@x.com"
    bad = jwt.encode({"sub": "x", "aud": "authenticated", "exp": 4102444800}, "other", algorithm="HS256")
    assert e.client.get("/api/v1/me", headers={"Authorization": f"Bearer {bad}"}).status_code == 401


def test_public_endpoints_and_legacy_alias(make_env):
    e = make_env()
    assert e.client.get("/api/v1/health").json()["status"] == "ok"
    assert e.client.get("/v1/health").status_code == 200
    assert e.client.get("/api/v1/shared/nope").status_code == 404


def test_per_user_isolation(make_env):
    e = make_env()
    aid = e.client.post("/api/v1/analyses", json={"url": "https://youtu.be/dQw4w9WgXcQ"}, headers=e.h("alice@example.com")).json()["id"]
    e.wait(aid)
    assert e.client.get(f"/api/v1/analyses/{aid}", headers=e.h("alice@example.com")).status_code == 200
    for path in (f"/api/v1/analyses/{aid}", f"/api/v1/analyses/{aid}/report", f"/api/v1/analyses/{aid}/status"):
        assert e.client.get(path, headers=e.h("mallory@example.com")).status_code == 404
    assert e.client.post(f"/api/v1/analyses/{aid}/share", headers=e.h("mallory@example.com")).status_code == 404
    assert e.client.get("/api/v1/analyses", headers=e.h("mallory@example.com")).json()["items"] == []
    assert len(e.client.get("/api/v1/analyses", headers=e.h("alice@example.com")).json()["items"]) == 1


def test_admin_requires_role(make_env):
    e = make_env()
    assert e.client.get("/api/v1/admin/users", headers=e.h("alice@example.com")).status_code == 403
    assert e.client.get("/api/v1/admin/users", headers=e.h("root+admin@example.com")).status_code == 200


def test_rate_limit_and_input_limits(make_env):
    s = make_settings()
    s.analyses_per_hour_user = 2
    e = make_env(settings=s)
    for _ in range(2):
        assert e.client.post("/api/v1/analyses", json={"url": "https://youtu.be/dQw4w9WgXcQ"}, headers=e.h()).status_code == 202
    assert e.client.post("/api/v1/analyses", json={"url": "https://youtu.be/dQw4w9WgXcQ"}, headers=e.h()).status_code == 429
    r = e.client.post("/api/v1/analyses", json={"url": "https://example.com/x"}, headers=e.h("zed@example.com"))
    assert r.status_code == 422 and r.json()["error"]["code"] == "unsupported_platform"
    big = "x" * (s.max_transcript_chars + 1)
    assert e.client.post("/api/v1/analyses", json={"url": "https://youtu.be/dQw4w9WgXcQ", "transcript": big}, headers=e.h("zed@example.com")).status_code == 413
