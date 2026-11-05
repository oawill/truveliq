from __future__ import annotations

from .. import net
from ..config import Settings
from .base import Metadata, PlatformAdapter, TranscriptOutcome
from .oembed import oembed
from .urls import ParsedUrl


class YouTubeAdapter(PlatformAdapter):
    platform = "youtube"

    def __init__(self, settings: Settings):
        self.s = settings

    async def fetch_metadata(self, parsed: ParsedUrl) -> Metadata:
        if self.s.youtube_api_key and parsed.video_id:
            try:
                r = await net.safe_get(
                    "https://www.googleapis.com/youtube/v3/videos",
                    params={"part": "snippet", "id": parsed.video_id, "key": self.s.youtube_api_key},
                    timeout=8.0,
                )
                if r.status_code == 200:
                    items = r.json().get("items") or []
                    if items:
                        sn = items[0].get("snippet", {})
                        th = sn.get("thumbnails", {})
                        thumb = (th.get("high") or th.get("medium") or th.get("default") or {}).get("url")
                        return Metadata(title=sn.get("title"), author=sn.get("channelTitle"), thumbnail_url=thumb, available=True)
            except Exception:
                pass  # fall through to oEmbed
        return await oembed("https://www.youtube.com/oembed", parsed.canonical_url)

    async def fetch_transcript(self, parsed: ParsedUrl) -> TranscriptOutcome:
        # The YouTube Data API's captions.list/download require OAuth authorization from the
        # video owner. Truveliq does not scrape timedtext endpoints or use unofficial caption
        # libraries, so no transcript is obtainable for third-party videos.
        return TranscriptOutcome(
            None,
            "YouTube only releases captions to the video owner through its API, and Truveliq does not use unofficial "
            "caption scrapers. Please paste the transcript (or the part you want checked).",
        )
