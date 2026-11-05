from __future__ import annotations

from typing import Dict

from ..config import Settings
from .base import PlatformAdapter
from .meta import FacebookAdapter, InstagramAdapter
from .tiktok import TikTokAdapter
from .urls import ParsedUrl, UrlError, parse_video_url  # noqa: F401
from .youtube import YouTubeAdapter


def build_adapters(s: Settings) -> Dict[str, PlatformAdapter]:
    return {
        "youtube": YouTubeAdapter(s),
        "tiktok": TikTokAdapter(),
        "instagram": InstagramAdapter(s),
        "facebook": FacebookAdapter(s),
    }
