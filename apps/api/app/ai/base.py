"""AI provider abstraction: structured JSON out, schema-validated with retries."""
from __future__ import annotations

import json
import re
from abc import ABC, abstractmethod
from typing import List, Optional, Type, TypeVar

from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)


class AIUnavailable(Exception):
    """No provider configured / provider unreachable."""


class AIOutputError(Exception):
    """Provider answered but never produced schema-valid JSON."""


def extract_json(text: str) -> str:
    t = text.strip()
    fence = re.search(r"```(?:json)?\s*(.*?)```", t, re.S)
    if fence:
        t = fence.group(1).strip()
    if t.startswith("{") or t.startswith("["):
        return t
    s, e = t.find("{"), t.rfind("}")
    if s != -1 and e > s:
        return t[s : e + 1]
    return t


class AIProvider(ABC):
    name = "none"
    model = ""
    available = False

    @property
    def label(self) -> Optional[str]:
        return f"{self.name}:{self.model}" if self.available else None

    @abstractmethod
    async def complete(self, system: str, user: str, images_b64: Optional[List[str]] = None, max_tokens: int = 4096) -> str:
        """Return raw model text. Raise AIUnavailable on config/network problems."""

    async def generate_json(self, system: str, user: str, schema: Type[T], images_b64: Optional[List[str]] = None,
                            max_retries: int = 2, max_tokens: int = 4096) -> T:
        schema_hint = json.dumps(schema.model_json_schema())
        sys2 = (
            f"{system}\n\nRespond with ONE JSON object only (no prose, no markdown) that validates against this JSON Schema:\n{schema_hint}"
        )
        last_err = ""
        prompt = user
        for attempt in range(max_retries + 1):
            raw = await self.complete(sys2, prompt, images_b64, max_tokens)
            try:
                return schema.model_validate_json(extract_json(raw))
            except (ValidationError, ValueError) as e:
                last_err = str(e)[:800]
                prompt = (
                    f"{user}\n\nYour previous reply was not valid against the schema. Error:\n{last_err}\n"
                    "Reply again with corrected JSON only."
                )
        raise AIOutputError(f"No schema-valid output after {max_retries + 1} attempts: {last_err}")
