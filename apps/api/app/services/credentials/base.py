"""Credential register adapters. Truthful by design: where a register cannot be lawfully/technically
checked, the adapter says `source_unavailable` and provides a deep link for the user to check manually."""
from __future__ import annotations

import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from ...labels import CREDENTIAL_CAVEAT, DISPUTE_URL
from ...models import CredentialCheckRequest, CredentialCheckResponse, CredentialMatch
from ...store.base import now_iso


@dataclass
class AdapterResult:
    status: str  # verified | possible_match | not_verified | source_unavailable
    explanation: str
    matches: List[CredentialMatch] = field(default_factory=list)


class RegisterAdapter(ABC):
    country = ""  # ISO 3166-1 alpha-2
    register_name = ""
    register_url: Optional[str] = None  # official lookup deep link

    @abstractmethod
    async def lookup(self, req: CredentialCheckRequest) -> AdapterResult: ...


class UnavailableRegisterAdapter(RegisterAdapter):
    """For registers with no official programmatic access we may lawfully use."""

    def __init__(self, country: str, register_name: str, register_url: Optional[str], reason: str):
        self.country, self.register_name, self.register_url, self.reason = country, register_name, register_url, reason

    async def lookup(self, req: CredentialCheckRequest) -> AdapterResult:
        link = f" Please search the official register directly: {self.register_url}" if self.register_url else ""
        return AdapterResult("source_unavailable", f"{self.reason} Truveliq did not check this register automatically, so no conclusion is drawn.{link}")


_BAD_WORDS = re.compile(r"\b(fake|fraud(ulent)?|impostor|imposter|quack|charlatan|scammer|bogus)\b", re.I)
TITLES = {"dr", "doctor", "prof", "professor", "mr", "mrs", "ms", "miss", "md", "m.d", "do", "d.o", "phd", "dds", "dmd", "np", "pa", "rn", "mbbs", "frcp", "frcs"}


def split_name(name: str):
    toks = [t.strip(".,") for t in re.split(r"[\s,]+", name.strip()) if t.strip(".,")]
    toks = [t for t in toks if t.lower().strip(".") not in TITLES]
    if len(toks) < 2:
        return (toks[0] if toks else "", "")
    return toks[0], toks[-1]


class CredentialService:
    def __init__(self, adapters: Optional[Dict[str, RegisterAdapter]] = None):
        self.adapters: Dict[str, RegisterAdapter] = dict(adapters or {})

    def register(self, adapter: RegisterAdapter) -> None:
        self.adapters[adapter.country.upper()] = adapter

    def adapter_for(self, country: str) -> RegisterAdapter:
        a = self.adapters.get(country.upper())
        if a:
            return a
        return UnavailableRegisterAdapter(
            country.upper(), f"No supported professional register for country '{country.upper()}'", None,
            "Truveliq has no register adapter for this country yet.",
        )

    async def check(self, req: CredentialCheckRequest) -> CredentialCheckResponse:
        adapter = self.adapter_for(req.country)
        try:
            res = await adapter.lookup(req)
        except Exception:
            res = AdapterResult("source_unavailable", "The register could not be reached or returned an unexpected response, so no conclusion is drawn.")
        status, expl = res.status, res.explanation
        # guards: statuses must be consistent with evidence, and wording must never accuse
        if status == "verified" and not res.matches:
            status = "not_verified"
            expl = "The register adapter reported a verification without a matching record; treated as not verified."
        if status == "possible_match" and not res.matches:
            status = "not_verified"
        if status == "source_unavailable":
            res.matches = []
        expl = _BAD_WORDS.sub("[removed]", expl)
        return CredentialCheckResponse(
            status=status, register_name=adapter.register_name, register_url=adapter.register_url, matches=res.matches,  # type: ignore[arg-type]
            explanation=expl, checked_at=now_iso(), caveat=CREDENTIAL_CAVEAT, dispute_url=DISPUTE_URL,
        )
