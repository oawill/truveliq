import httpx
import pytest

from app import net
from app.labels import CREDENTIAL_CAVEAT
from app.models import CredentialCheckRequest, CredentialMatch
from app.services.credentials import AdapterResult, CredentialService, RegisterAdapter, build_credential_service


class Mock(RegisterAdapter):
    country = "ZZ"
    register_name = "Mock register"

    def __init__(self, result):
        self.result = result

    async def lookup(self, req):
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


def req(country="ZZ"):
    return CredentialCheckRequest(name="Dr Jane Doe", country=country)


M = [CredentialMatch(name="Jane Doe", registration_number="1")]


@pytest.mark.parametrize("res,expected", [
    (AdapterResult("verified", "match", M), "verified"),
    (AdapterResult("possible_match", "maybe", M), "possible_match"),
    (AdapterResult("not_verified", "none found"), "not_verified"),
    (AdapterResult("source_unavailable", "down"), "source_unavailable"),
    (AdapterResult("verified", "claimed but no records"), "not_verified"),  # guard: cannot verify without a match
    (RuntimeError("boom"), "source_unavailable"),
])
async def test_statuses(res, expected):
    svc = CredentialService({"ZZ": Mock(res)})
    out = await svc.check(req())
    assert out.status == expected
    assert out.caveat == CREDENTIAL_CAVEAT and out.dispute_url == "/medical-disclaimer#disputes"


async def test_never_calls_anyone_fake():
    svc = CredentialService({"ZZ": Mock(AdapterResult("not_verified", "This person is a fake and a fraud"))})
    out = await svc.check(req())
    assert "fake" not in out.explanation.lower() and "fraud" not in out.explanation.lower()


async def test_uk_ng_and_unknown_are_honestly_unavailable():
    svc = build_credential_service()
    for c in ("GB", "NG", "FR"):
        out = await svc.check(req(c))
        assert out.status == "source_unavailable" and not out.matches
    assert (await svc.check(req("GB"))).register_url


async def test_us_npi_possible_match_never_verified():
    def handler(r: httpx.Request):
        assert r.url.host == "npiregistry.cms.hhs.gov"
        return httpx.Response(200, json={"result_count": 1, "results": [{"number": 1234567890, "basic": {"first_name": "JANE", "last_name": "DOE", "credential": "MD", "status": "A"},
                                                                         "taxonomies": [{"desc": "Cardiology", "state": "CA"}]}]})
    net.set_transport(httpx.MockTransport(handler))
    out = await build_credential_service().check(req("US"))
    assert out.status == "possible_match" and out.matches[0].registration_number == "1234567890"


async def test_us_no_record_is_not_verified_and_outage_is_unavailable():
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(200, json={"result_count": 0})))
    assert (await build_credential_service().check(req("US"))).status == "not_verified"
    net.set_transport(httpx.MockTransport(lambda r: httpx.Response(500)))
    assert (await build_credential_service().check(req("US"))).status == "source_unavailable"


def test_endpoint(make_env):
    e = make_env()
    r = e.client.post("/api/v1/credentials/verify", json={"name": "Dr A B", "country": "NG"}, headers=e.h())
    assert r.status_code == 200 and r.json()["status"] == "source_unavailable"
    assert e.client.post("/api/v1/credentials/check", json={"name": "Dr A B", "country": "NG"}, headers=e.h()).status_code == 200
