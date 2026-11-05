"""Delivery channel providers behind interfaces. A delivery is only ever reported as sent from a provider success response."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from .. import net
from ..config import Settings


@dataclass
class ProviderResult:
    ok: bool
    provider_id: Optional[str] = None
    error: Optional[str] = None
    transient: bool = False  # worth retrying with backoff
    invalid_token: bool = False
    raw: Dict[str, Any] = field(default_factory=dict)


class EmailProvider(ABC):
    @property
    @abstractmethod
    def configured(self) -> bool: ...

    @abstractmethod
    async def send(self, to: str, subject: str, text: str, html: Optional[str] = None) -> ProviderResult: ...


class PushProvider(ABC):
    @property
    def configured(self) -> bool:
        return True

    @abstractmethod
    async def send(self, tokens: List[str], title: str, body: str, data: Dict[str, Any]) -> List[ProviderResult]: ...


class ResendEmail(EmailProvider):
    """Resend over HTTP. Configured only when RESEND_API_KEY and EMAIL_FROM are set."""

    def __init__(self, s: Settings):
        self.key = s.resend_api_key
        # display name "Truveliq" on the configured address; an EMAIL_FROM that already has a display name is left alone
        self.sender = s.email_from if (not s.email_from or "<" in s.email_from) else f"Truveliq <{s.email_from}>"

    @property
    def configured(self) -> bool:
        return bool(self.key and self.sender)

    async def send(self, to, subject, text, html=None) -> ProviderResult:
        try:
            r = await net.safe_post("https://api.resend.com/emails", json={"from": self.sender, "to": [to], "subject": subject, "text": text, **({"html": html} if html else {})},
                                    headers={"Authorization": f"Bearer {self.key}"})
        except Exception as e:
            return ProviderResult(False, error=f"{type(e).__name__}", transient=True)
        if r.status_code == 200:
            try:
                pid = r.json().get("id")
            except Exception:
                pid = None
            if pid:
                return ProviderResult(True, provider_id=str(pid))
            return ProviderResult(False, error="Resend returned 200 without a message id")
        return ProviderResult(False, error=f"Resend HTTP {r.status_code}", transient=r.status_code == 429 or r.status_code >= 500)


class NotConfiguredEmail(EmailProvider):
    @property
    def configured(self) -> bool:
        return False

    async def send(self, to, subject, text, html=None) -> ProviderResult:  # never called
        return ProviderResult(False, error="email not configured")


class ExpoPush(PushProvider):
    URL = "https://exp.host/--/api/v2/push/send"

    def __init__(self, s: Settings):
        self.token = s.expo_access_token

    async def send(self, tokens, title, body, data) -> List[ProviderResult]:
        msgs = [{"to": t, "title": title, "body": body, "data": data, "sound": "default"} for t in tokens]
        headers = {"Authorization": f"Bearer {self.token}"} if self.token else {}
        try:
            r = await net.safe_post(self.URL, json=msgs, headers=headers)
        except Exception as e:
            return [ProviderResult(False, error=type(e).__name__, transient=True) for _ in tokens]
        if r.status_code != 200:
            return [ProviderResult(False, error=f"Expo HTTP {r.status_code}", transient=r.status_code == 429 or r.status_code >= 500) for _ in tokens]
        try:
            data_ = r.json().get("data", [])
        except Exception:
            data_ = []
        out = []
        for i, _ in enumerate(tokens):
            t = data_[i] if i < len(data_) else {}
            if t.get("status") == "ok" and t.get("id"):
                out.append(ProviderResult(True, provider_id=t["id"]))
            else:
                code = (t.get("details") or {}).get("error")
                out.append(ProviderResult(False, error=t.get("message") or code or "Expo did not confirm the push", invalid_token=code == "DeviceNotRegistered"))
        return out
