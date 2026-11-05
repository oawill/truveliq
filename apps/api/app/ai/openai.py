from __future__ import annotations

from typing import List, Optional

from .anthropic import _media_type, _strip
from .base import AIProvider, AIUnavailable


class OpenAIProvider(AIProvider):
    name = "openai"
    available = True

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model
        self._client = None

    def _c(self):
        if self._client is None:
            from openai import AsyncOpenAI

            self._client = AsyncOpenAI(api_key=self.api_key, timeout=90.0, max_retries=1)
        return self._client

    async def complete(self, system: str, user: str, images_b64: Optional[List[str]] = None, max_tokens: int = 4096) -> str:
        content: list = [{"type": "text", "text": user}]
        for img in images_b64 or []:
            content.append({"type": "image_url", "image_url": {"url": f"data:{_media_type(img)};base64,{_strip(img)}"}})
        try:
            r = await self._c().chat.completions.create(
                model=self.model,
                max_tokens=max_tokens,
                response_format={"type": "json_object"},
                messages=[{"role": "system", "content": system}, {"role": "user", "content": content}],
            )
        except Exception as e:
            raise AIUnavailable(f"OpenAI request failed ({type(e).__name__})")
        return r.choices[0].message.content or ""
