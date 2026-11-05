from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional

from .urls import ParsedUrl


@dataclass
class Metadata:
    title: Optional[str] = None
    author: Optional[str] = None
    thumbnail_url: Optional[str] = None
    available: bool = False
    note: Optional[str] = None


@dataclass
class TranscriptResult:
    text: str
    source: str = "platform_authorized"


@dataclass
class TranscriptOutcome:
    result: Optional[TranscriptResult] = None
    reason: str = ""


class PlatformAdapter(ABC):
    platform = ""

    @abstractmethod
    async def fetch_metadata(self, parsed: ParsedUrl) -> Metadata:
        """Permitted metadata only (official API / oEmbed). Must never raise on upstream failure."""

    async def fetch_transcript(self, parsed: ParsedUrl) -> TranscriptOutcome:
        """Authorized transcript retrieval only. Default: not available (user must paste one)."""
        return TranscriptOutcome(None, "This platform does not provide transcripts through any permitted public API.")
