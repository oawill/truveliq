"""Wiring of long-lived services (kept on app.state.c so tests can swap pieces)."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional

from .adapters import PlatformAdapter, build_adapters
from .ai import AIProvider, build_ai
from .config import Settings
from .evidence.hub import EvidenceHub, build_hub
from .ratelimit import RateLimiter
from .services.blobs import BlobStore, build_blobs
from .services.community.evidence_match import EvidenceMatcher
from .watch.assess import WatchEngine
from .watch.channels import EmailProvider, ExpoPush, NotConfiguredEmail, PushProvider, ResendEmail
from .watch.connectors import build_connectors
from .watch.connectors.base import SourceConnector
from .watch.ingest import IngestionService
from .watch.notify import NotificationService
from .services.credentials import CredentialService, build_credential_service
from .services.jobs import InlineJobRunner, InProcessJobRunner, JobRunner
from .services.pipeline import Pipeline
from .services.supplements import SupplementService
from .store import Store, build_store


@dataclass
class Container:
    settings: Settings
    store: Store
    ai: AIProvider
    hub: EvidenceHub
    adapters: Dict[str, PlatformAdapter]
    pipeline: Pipeline
    runner: JobRunner
    credentials: CredentialService
    supplements: SupplementService
    limiter: RateLimiter
    matcher: EvidenceMatcher = None  # type: ignore[assignment]
    blobs: BlobStore = None  # type: ignore[assignment]
    ingestion: IngestionService = None  # type: ignore[assignment]
    engine: WatchEngine = None  # type: ignore[assignment]
    notifier: NotificationService = None  # type: ignore[assignment]


def build_container(settings: Settings, store: Optional[Store] = None, ai: Optional[AIProvider] = None,
                    hub: Optional[EvidenceHub] = None, adapters: Optional[Dict[str, PlatformAdapter]] = None,
                    connectors: Optional[List[SourceConnector]] = None, email: Optional[EmailProvider] = None, push: Optional[PushProvider] = None) -> Container:
    store = store or build_store(settings)
    ai = ai or build_ai(settings)
    hub = hub or build_hub(settings, store)
    adapters = adapters or build_adapters(settings)
    pipeline = Pipeline(store, ai, hub, adapters, settings)
    runner = InlineJobRunner(pipeline.run) if settings.inline_jobs else InProcessJobRunner(pipeline.run)
    return Container(settings, store, ai, hub, adapters, pipeline, runner, build_credential_service(),
                     SupplementService(ai, hub, settings), RateLimiter(),
                     EvidenceMatcher(store, ai, hub, settings), build_blobs(settings),
                     IngestionService(store, connectors if connectors is not None else build_connectors(settings), settings), WatchEngine(store, ai, settings),
                     NotificationService(store, settings, email or (ResendEmail(settings) if settings.resend_api_key and settings.email_from else NotConfiguredEmail()),
                                         push or ExpoPush(settings)))
