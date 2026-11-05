"""Robust URL validation + platform detection. Pure string parsing - never fetches anything."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import parse_qs, urlsplit

MAX_URL_LEN = 2048


class UrlError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code  # invalid_url | unsupported_platform
        self.message = message


@dataclass
class ParsedUrl:
    platform: str
    canonical_url: str
    video_id: Optional[str]
    original_url: str
    is_short_link: bool = False


_YT_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"}
_TT_HOSTS = {"tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"}
_IG_HOSTS = {"instagram.com", "www.instagram.com", "m.instagram.com", "instagr.am", "www.instagr.am"}
_FB_HOSTS = {"facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "mbasic.facebook.com", "fb.watch", "fb.com", "www.fb.com"}

_YT_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_NUM_ID = re.compile(r"^\d{5,25}$")
_IG_CODE = re.compile(r"^[A-Za-z0-9_-]{5,40}$")
_SHORT_CODE = re.compile(r"^[A-Za-z0-9_-]{3,40}$")


def _normalise(raw: str) -> str:
    raw = (raw or "").strip()
    if not raw:
        raise UrlError("invalid_url", "Please paste a video link.")
    if len(raw) > MAX_URL_LEN:
        raise UrlError("invalid_url", "That link is too long.")
    if any(ch in raw for ch in ("\n", "\r", "\t", " ", "\x00")):
        raise UrlError("invalid_url", "That does not look like a single valid link.")
    if "://" not in raw:
        raw = "https://" + raw
    return raw


def parse_video_url(raw: str) -> ParsedUrl:
    url = _normalise(raw)
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower().rstrip(".")
        port = parts.port
    except ValueError:
        raise UrlError("invalid_url", "That does not look like a valid link.")
    if parts.scheme not in ("http", "https") or not host or "." not in host:
        raise UrlError("invalid_url", "Only http(s) links to public videos are supported.")
    if parts.username or parts.password:
        raise UrlError("invalid_url", "Links containing credentials are not accepted.")
    if port not in (None, 80, 443):
        raise UrlError("invalid_url", "Links with custom ports are not accepted.")
    # IP literals are never platform hosts
    if re.fullmatch(r"[\d.]+|\[.*\]", host):
        raise UrlError("invalid_url", "IP-address links are not accepted.")

    segs = [s for s in parts.path.split("/") if s]
    qs = parse_qs(parts.query)

    if host in _YT_HOSTS:
        vid = None
        if host == "youtu.be":
            vid = segs[0] if segs else None
        elif segs and segs[0] in ("shorts", "embed", "live", "v") and len(segs) > 1:
            vid = segs[1]
        elif segs and segs[0] == "watch":
            vid = (qs.get("v") or [None])[0]
        if not vid or not _YT_ID.match(vid):
            raise UrlError("invalid_url", "This does not look like a YouTube video link.")
        return ParsedUrl("youtube", f"https://www.youtube.com/watch?v={vid}", vid, raw, host == "youtu.be")

    if host in _TT_HOSTS:
        if host in ("vm.tiktok.com", "vt.tiktok.com"):
            if not segs or not _SHORT_CODE.match(segs[0]):
                raise UrlError("invalid_url", "This does not look like a TikTok video link.")
            return ParsedUrl("tiktok", f"https://{host}/{segs[0]}/", segs[0], raw, True)
        vid = None
        if len(segs) >= 3 and segs[0].startswith("@") and segs[1] in ("video", "photo") and _NUM_ID.match(segs[2]):
            vid = segs[2]
            return ParsedUrl("tiktok", f"https://www.tiktok.com/{segs[0]}/video/{vid}", vid, raw)
        if len(segs) >= 2 and segs[0] == "t" and _SHORT_CODE.match(segs[1]):
            return ParsedUrl("tiktok", f"https://www.tiktok.com/t/{segs[1]}/", segs[1], raw, True)
        raise UrlError("invalid_url", "This does not look like a TikTok video link.")

    if host in _IG_HOSTS:
        if len(segs) >= 2 and segs[0] in ("p", "reel", "reels", "tv") and _IG_CODE.match(segs[1]):
            kind = "reel" if segs[0] in ("reel", "reels") else segs[0]
            return ParsedUrl("instagram", f"https://www.instagram.com/{kind}/{segs[1]}/", segs[1], raw)
        if len(segs) >= 3 and segs[1] in ("p", "reel", "tv") and _IG_CODE.match(segs[2]):  # /username/reel/CODE
            return ParsedUrl("instagram", f"https://www.instagram.com/{segs[1]}/{segs[2]}/", segs[2], raw)
        raise UrlError("invalid_url", "This does not look like an Instagram post or reel link.")

    if host in _FB_HOSTS:
        if host == "fb.watch":
            if not segs or not _SHORT_CODE.match(segs[0]):
                raise UrlError("invalid_url", "This does not look like a Facebook video link.")
            return ParsedUrl("facebook", f"https://fb.watch/{segs[0]}/", segs[0], raw, True)
        vid = None
        if segs and segs[0] == "watch":
            vid = (qs.get("v") or [None])[0]
        elif segs and segs[0] in ("reel", "videos") and len(segs) > 1:
            vid = segs[1]
        elif len(segs) >= 3 and segs[1] == "videos":
            vid = segs[2]
        elif len(segs) >= 3 and segs[0] == "share" and segs[1] in ("v", "r", "p"):
            return ParsedUrl("facebook", f"https://www.facebook.com/share/{segs[1]}/{segs[2]}/", segs[2], raw, True)
        elif segs and segs[0] == "permalink.php":
            vid = (qs.get("story_fbid") or [None])[0]
        if vid and _NUM_ID.match(str(vid)):
            return ParsedUrl("facebook", f"https://www.facebook.com/watch/?v={vid}", str(vid), raw)
        raise UrlError("invalid_url", "This does not look like a public Facebook video link.")

    raise UrlError("unsupported_platform", "Truveliq currently supports YouTube, TikTok, Instagram and Facebook video links.")
