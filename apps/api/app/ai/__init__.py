from __future__ import annotations

from ..config import Settings
from .base import AIOutputError, AIProvider, AIUnavailable  # noqa: F401
from .none import NoneProvider


def build_ai(s: Settings) -> AIProvider:
    """Pick the provider named by AI_PROVIDER; fall back to the other if only its key exists.
    Model IDs come only from env (ANTHROPIC_MODEL / OPENAI_MODEL)."""
    order = ["anthropic", "openai"] if s.ai_provider != "openai" else ["openai", "anthropic"]
    for name in order:
        if name == "anthropic" and s.anthropic_api_key:
            from .anthropic import AnthropicProvider

            return AnthropicProvider(s.anthropic_api_key, s.anthropic_model)
        if name == "openai" and s.openai_api_key:
            from .openai import OpenAIProvider

            return OpenAIProvider(s.openai_api_key, s.openai_model)
    return NoneProvider("No AI API key is configured (set ANTHROPIC_API_KEY or OPENAI_API_KEY).")
