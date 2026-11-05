from __future__ import annotations

from .base import AdapterResult, CredentialService, RegisterAdapter, UnavailableRegisterAdapter  # noqa: F401
from .us import UsNpiAdapter


def build_credential_service() -> CredentialService:
    svc = CredentialService()
    svc.register(UsNpiAdapter())
    # UK: the GMC List of Registered Medical Practitioners (LRMP) is a public web search; we are not aware of a
    # public API licensed for automated third-party lookups, and Truveliq does not scrape. Deep link only.
    svc.register(UnavailableRegisterAdapter(
        "GB", "UK General Medical Council (LRMP)", "https://www.gmc-uk.org/registrants",
        "The GMC register is published for manual search; no public programmatic API for third-party automated lookup is available to Truveliq."))
    # Nigeria: MDCN publishes a register for manual consultation; no official API is known.
    svc.register(UnavailableRegisterAdapter(
        "NG", "Medical and Dental Council of Nigeria (MDCN) register", "https://www.mdcnigeria.org/",
        "The MDCN register has no public programmatic API available to Truveliq."))
    return svc
