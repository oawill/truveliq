from __future__ import annotations

from typing import List, Optional

from .base import AIProvider, AIUnavailable


class AnthropicProvider(AIProvider):
    name = "anthropic"
    available = True

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model
        self._client = None

    def _c(self):
        if self._client is None:
            from anthropic import AsyncAnthropic  # lazy: keeps import cost off the test path

            self._client = AsyncAnthropic(api_key=self.api_key, timeout=90.0, max_retries=1)
        return self._client

    async def complete(self, system: str, user: str, images_b64: Optional[List[str]] = None, max_tokens: int = 4096) -> str:
        content: list = []
        for img in images_b64 or []:
            content.append({"type": "image", "source": {"type": "base64", "media_type": _media_type(img), "data": _strip(img)}})
        content.append({"type": "text", "text": user})
        try:
            msg = await self._c().messages.create(
                model=self.model, max_tokens=max_tokens, system=system, messages=[{"role": "user", "content": content}]
            )
        except Exception as e:
            raise AIUnavailable(f"Anthropic request failed ({type(e).__name__})")
        return "".join(getattr(b, "text", "") for b in msg.content)


def _strip(b64: str) -> str:
    return b64.split(",", 1)[1] if b64.startswith("data:") and "," in b64 else b64


def _media_type(b64: str) -> str:
    if b64.startswith("data:image/") and ";" in b64:
        return b64[5 : b64.index(";")]
    d = _strip(b64)[:12]
    if d.startswith("/9j/"):
        return "image/jpeg"
    if d.startswith("iVBOR"):
        return "image/png"
    if d.startswith("UklGR"):
        return "image/webp"
    return "image/jpeg"
