from __future__ import annotations

from .base import Metadata, PlatformAdapter
from .oembed import oembed
from .urls import ParsedUrl


class TikTokAdapter(PlatformAdapter):
    platform = "tiktok"

    async def fetch_metadata(self, parsed: ParsedUrl) -> Metadata:
        return await oembed("https://www.tiktok.com/oembed", parsed.canonical_url)
