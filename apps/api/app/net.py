"""Outbound HTTP with a strict host allow-list (SSRF guard).

The API NEVER fetches arbitrary user-supplied URLs. User URLs are only passed as a
*parameter* to allow-listed platform oEmbed/API hosts. Every outbound request goes
through `safe_get` / `safe_post`, which refuse any host not in ALLOWED_HOSTS.
"""
from __future__ import annotations

from typing import Any, Dict, Optional, Set
from urllib.parse import urlsplit

import httpx

ALLOWED_HOSTS: Set[str] = {
    # evidence
    "eutils.ncbi.nlm.nih.gov",
    "clinicaltrials.gov",
    "api.fda.gov",
    # platforms (oEmbed / official APIs only)
    "www.googleapis.com",
    "www.youtube.com",
    "www.tiktok.com",
    "graph.facebook.com",
    # AI / embeddings
    "api.anthropic.com",
    "api.openai.com",
    # credential registers with an official public API
    "npiregistry.cms.hhs.gov",
    # Phase 3 monitoring / delivery
    "www.fda.gov",
    "www.who.int",
    "api.resend.com",
    "exp.host",
}

_transport: Optional[httpx.AsyncBaseTransport] = None
_extra_allowed: Set[str] = set()
USER_AGENT = "TRUVEXA/0.1 (+https://truvexa.example; evidence-verification; contact via NCBI_EMAIL)"


def set_transport(transport: Optional[httpx.AsyncBaseTransport], extra_hosts: Optional[Set[str]] = None) -> None:
    """Test hook: route all outbound traffic through a mock transport."""
    global _transport, _extra_allowed
    _transport = transport
    _extra_allowed = set(extra_hosts or [])


class HostNotAllowed(Exception):
    pass


def check_host(url: str) -> None:
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    if parts.scheme != "https" or host not in (ALLOWED_HOSTS | _extra_allowed):
        raise HostNotAllowed(f"Outbound host not allow-listed: {host}")


def make_client(timeout: float = 15.0) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        transport=_transport,
        timeout=timeout,
        follow_redirects=False,  # never follow redirects to un-vetted hosts
        headers={"User-Agent": USER_AGENT},
    )


async def safe_get(url: str, params: Optional[Dict[str, Any]] = None, headers: Optional[Dict[str, str]] = None, timeout: float = 15.0) -> httpx.Response:
    check_host(url)
    async with make_client(timeout) as c:
        return await c.get(url, params=params, headers=headers)


async def safe_post(url: str, json: Any = None, headers: Optional[Dict[str, str]] = None, timeout: float = 30.0) -> httpx.Response:
    check_host(url)
    async with make_client(timeout) as c:
        return await c.post(url, json=json, headers=headers)
