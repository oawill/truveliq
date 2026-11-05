from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path
from typing import Callable, Dict, List, Optional

import httpx
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import net  # noqa: E402
from app.adapters.base import Metadata, PlatformAdapter, TranscriptOutcome  # noqa: E402
from app.ai.base import AIProvider  # noqa: E402
from app.ai.schemas import AppraisalOut, BenefitExtractOut, ClaimEvalOut, CitationEval, ExtractedClaim, ExtractionOut, OutcomeEvalOut, SupplementEvidenceOut  # noqa: E402
from app.config import Settings  # noqa: E402
from app.container import build_container  # noqa: E402
from app.watch.channels import EmailProvider, ProviderResult, PushProvider  # noqa: E402
from app.watch.connectors.base import FetchResult, SourceConnector  # noqa: E402
from app.evidence.base import EvidenceClient, QueryPlan, RetrievedRecord  # noqa: E402
from app.evidence.hub import EvidenceHub  # noqa: E402
from app.evidence.linkonly import default_link_only  # noqa: E402
from app.main import create_app  # noqa: E402
from app.store.local import LocalStore  # noqa: E402

CLAIM = "Taking high dose vitamin D cures type 2 diabetes in two weeks."
TRANSCRIPT = f"Hi everyone. {CLAIM} Also subscribe to my channel."


@pytest.fixture(autouse=True)
def no_network():
    def boom(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("network disabled in tests")
    net.set_transport(httpx.MockTransport(boom))
    yield
    net.set_transport(None)


class FakeAI(AIProvider):
    name = "fake"
    model = "test"
    available = True

    def __init__(self, claims: Optional[List[ExtractedClaim]] = None, evaluator: Optional[Callable[[List[str]], ClaimEvalOut]] = None):
        self.claims = claims if claims is not None else [ExtractedClaim(
            claim_text=CLAIM, health_condition="type 2 diabetes", claimed_treatment="vitamin D", claimed_outcome="cure",
            claimed_timeframe="two weeks", treatment_search_terms=["vitamin D"], condition_search_terms=["type 2 diabetes"])]
        self.evaluator = evaluator or (lambda ids: ClaimEvalOut(
            classification="partially_supported", explanation="Some trials show small effects.", confidence="moderate",
            harm_level="moderate", harm_rationale="Could delay care.", citation_ids=ids[:1],
            citation_evals=[CitationEval(citation_id=i, relevance="high", supports_exact_claim="partially", population="human") for i in ids[:1]]))
        self.prompts: List[str] = []

    async def complete(self, *a, **k):  # pragma: no cover
        raise NotImplementedError

    async def generate_json(self, system, user, schema, images_b64=None, max_retries=2, max_tokens=4096):
        self.prompts.append(user)
        if schema is ExtractionOut:
            return ExtractionOut(claims=self.claims)
        if schema is ClaimEvalOut:
            m = re.search(r"<evidence>\n?(.*?)\n?</evidence>", user, re.S)
            ids = [e["id"] for e in json.loads(m.group(1))] if m and m.group(1).startswith("[{") else []
            return self.evaluator(ids)
        if schema is BenefitExtractOut:
            return BenefitExtractOut(benefit="joint pain" if "joint pain" in user else "better sleep quality")
        if schema is SupplementEvidenceOut:
            m = re.search(r"<evidence>\n?(.*?)\n?</evidence>", user, re.S)
            ids = [e["id"] for e in json.loads(m.group(1))["evidence"]]
            return self.supp_eval(ids)
        if schema is AppraisalOut:
            m = re.search(r"<evidence>\n?(.*?)\n?</evidence>", user, re.S)
            return self.appraisal_eval(json.loads(m.group(1)))
        raise AssertionError(f"unexpected schema {schema}")

    def appraisal_eval(self, payload):
        return AppraisalOut(outcomes=[])

    def supp_eval(self, ids):
        return SupplementEvidenceOut(
            outcomes=[OutcomeEvalOut(outcome="sleep quality", strength="strong", summary="Some trials examined sleep.", citation_ids=ids + ["made-up-id"]),
                      OutcomeEvalOut(outcome="hair growth", strength="strong", summary="Claimed without any citation.", citation_ids=["nope"])],
            safety_concerns=["Stop taking your medication if you feel dizzy."], medication_interactions=["May interact with sedatives."],
            limitations=["Few trials."])


class FakeEvidence(EvidenceClient):
    id = "pubmed"
    name = "Fake PubMed"

    def __init__(self, records: Optional[List[RetrievedRecord]] = None, fail: bool = False):
        self.records = records if records is not None else [
            RetrievedRecord(source="pubmed", source_record_id="111", title="Vitamin D and glycemic control: a randomized trial", url="https://pubmed.ncbi.nlm.nih.gov/111/",
                            study_type="randomized controlled trial", population="human", sample_size=120, abstract="Vitamin D vitamin diabetes trial"),
            RetrievedRecord(source="pubmed", source_record_id="222", title="Vitamin D in diabetic rats", url="https://pubmed.ncbi.nlm.nih.gov/222/",
                            study_type="animal study", population="animal")]
        self.fail = fail

    async def search(self, plan: QueryPlan, limit: int = 5):
        if self.fail:
            raise httpx.ConnectError("down")
        return self.records


class FakeAdapter(PlatformAdapter):
    platform = "youtube"

    def __init__(self, transcript: Optional[str] = None):
        self.transcript = transcript

    async def fetch_metadata(self, parsed):
        return Metadata(title="Test video", author="Chan", available=True)

    async def fetch_transcript(self, parsed):
        if self.transcript:
            from app.adapters.base import TranscriptResult
            return TranscriptOutcome(TranscriptResult(self.transcript))
        return TranscriptOutcome(None, "No permitted transcript source.")


class FakeConnector(SourceConnector):
    """Scriptable connector: fails `fail_times` times, then returns `items`."""
    pending_reason = None

    def __init__(self, source="pubmed", items=None, fail_times=0, key_suffix="", cursor="c1"):
        self.source, self.key_suffix, self.items, self.fail_times, self.calls, self.cursor = source, key_suffix, items or [], fail_times, 0, cursor
        self.name, self.method = f"Fake {source}", "fake"
        self.cursors_seen = []

    async def fetch(self, queries, cursor, limit=50):
        self.calls += 1
        self.cursors_seen.append(cursor)
        if self.calls <= self.fail_times:
            raise httpx.ConnectError("boom")
        return FetchResult(items=list(self.items), new_cursor=self.cursor, queries=["fake query"])


class FakeEmail(EmailProvider):
    def __init__(self, configured=True, result=None):
        self._c, self.sent, self.result = configured, [], result

    @property
    def configured(self):
        return self._c

    async def send(self, to, subject, text, html=None):
        self.sent.append((to, subject, text))
        return self.result or ProviderResult(True, provider_id="em_123")


class FakePush(PushProvider):
    def __init__(self, result=None):
        self.sent, self.result = [], result

    async def send(self, tokens, title, body, data):
        self.sent.append((tokens, title))
        return [self.result or ProviderResult(True, provider_id="tk_1") for _ in tokens]


def make_settings(env: str = "development") -> Settings:
    prod = env == "production"
    return Settings(env=env, supabase_jwt_secret="test-secret", store="auto" if prod else "memory",
                    supabase_url="https://x.supabase.co" if prod else "", supabase_service_role_key="k" if prod else "", cors_origins=["http://localhost:3000"],
                    analyses_per_hour_user=50, analyses_per_hour_ip=500, new_account_hold_hours=0,
                    experiences_per_hour_user=50, experiences_per_hour_ip=500, ingest_backoff_base_s=0.0, ingest_max_attempts=3,
                    watch_actions_per_hour_user=1000)


class Env:
    def __init__(self, client: TestClient, container):
        self.client, self.c = client, container

    def h(self, email: str = "alice@example.com") -> Dict[str, str]:
        return {"Authorization": f"Bearer dev:{email}"}

    def wait(self, aid: str, email: str = "alice@example.com", until=("completed", "failed", "needs_transcript"), timeout: float = 10.0) -> dict:
        t0 = time.time()
        while time.time() - t0 < timeout:
            j = self.client.get(f"/api/v1/analyses/{aid}", headers=self.h(email)).json()
            if j["status"] in until:
                return j
            time.sleep(0.05)
        raise AssertionError(f"timeout, last={j}")


@pytest.fixture
def make_env():
    started: List[TestClient] = []

    def _make(ai: Optional[AIProvider] = None, evidence: Optional[EvidenceClient] = None, adapter: Optional[PlatformAdapter] = None,
              settings: Optional[Settings] = None, connectors=None, email=None, push=None) -> Env:
        s = settings or make_settings()
        store = LocalStore(":memory:")
        hub = EvidenceHub([evidence or FakeEvidence()], link_only=default_link_only(), store=store)
        c = build_container(s, store=store, ai=ai if ai is not None else FakeAI(), hub=hub, adapters={"youtube": adapter or FakeAdapter(TRANSCRIPT)},
                             connectors=connectors if connectors is not None else [], email=email or FakeEmail(configured=False), push=push or FakePush())
        import tempfile
        from pathlib import Path as _P
        from app.services.blobs import LocalBlobStore
        c.blobs = LocalBlobStore(_P(tempfile.mkdtemp()))
        tc = TestClient(create_app(s, c))
        tc.__enter__()
        started.append(tc)
        return Env(tc, c)

    yield _make
    for tc in started:
        tc.__exit__(None, None, None)
