"""Instagram and Facebook: Meta's oEmbed endpoints require an app access token (META_OEMBED_TOKEN)."""
from __future__ import annotations

from ..config import Settings
from .base import Metadata, PlatformAdapter
from .oembed import oembed
from .urls import ParsedUrl


class InstagramAdapter(PlatformAdapter):
    platform = "instagram"

    def __init__(self, settings: Settings):
        self.s = settings

    async def fetch_metadata(self, parsed: ParsedUrl) -> Metadata:
        if not self.s.meta_oembed_token:
            return Metadata(available=False, note="Instagram metadata needs a Meta oEmbed app token (not configured).")
        return await oembed("https://graph.facebook.com/v19.0/instagram_oembed", parsed.canonical_url, {"access_token": self.s.meta_oembed_token})


class FacebookAdapter(PlatformAdapter):
    platform = "facebook"

    def __init__(self, settings: Settings):
        self.s = settings

    async def fetch_metadata(self, parsed: ParsedUrl) -> Metadata:
        if not self.s.meta_oembed_token:
            return Metadata(available=False, note="Facebook metadata needs a Meta oEmbed app token (not configured).")
        return await oembed("https://graph.facebook.com/v19.0/oembed_video", parsed.canonical_url, {"access_token": self.s.meta_oembed_token})
