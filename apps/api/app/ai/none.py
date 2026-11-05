from __future__ import annotations

from typing import List, Optional

from .base import AIProvider, AIUnavailable


class NoneProvider(AIProvider):
    """Used when no API key is configured. It never invents output."""

    name = "none"
    available = False

    def __init__(self, reason: str = "No AI provider is configured."):
        self.reason = reason

    async def complete(self, system: str, user: str, images_b64: Optional[List[str]] = None, max_tokens: int = 4096) -> str:
        raise AIUnavailable(self.reason)
