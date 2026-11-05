"""RSS connectors (FDA Recalls & Safety Alerts, FDA MedWatch, WHO news). Official feeds only; parsed with the stdlib."""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from typing import List, Optional

from ... import net
from .base import FetchResult, RawItem, SourceConnector, SupplementQuery

_TAGS = re.compile(r"<[^>]+>")


def parse_rss(xml_text: str):
    root = ET.fromstring(xml_text.lstrip("﻿"))
    for it in root.iter("item"):
        def g(tag, it=it):
            el = it.find(tag)
            return (el.text or "").strip() if el is not None and el.text else ""
        pub = None
        raw = g("pubDate")
        if raw:
            try:
                pub = parsedate_to_datetime(raw)
            except Exception:
                pub = None
        yield {"title": _TAGS.sub("", g("title")), "link": g("link"), "description": _TAGS.sub("", g("description")), "pub": pub, "guid": g("guid") or g("link")}


class RssConnector(SourceConnector):
    feed_url = ""
    kind = "notice"
    authority = ""
    jurisdiction = "INTL"
    host_label = ""

    async def fetch(self, queries: List[SupplementQuery], cursor: Optional[str], limit: int = 50) -> FetchResult:
        r = await net.safe_get(self.feed_url, timeout=25.0)
        r.raise_for_status()
        res = FetchResult(queries=[self.feed_url], new_cursor=cursor)
        newest = cursor or ""
        for it in parse_rss(r.text):
            iso = it["pub"].isoformat() if it["pub"] else ""
            if cursor and iso and iso <= cursor:
                continue
            if iso and iso > newest:
                newest = iso
            link = it["link"].replace("http://", "https://", 1)
            res.items.append(RawItem(
                source=self.source, source_id=(it["guid"] or link).rstrip("/").rsplit("/", 1)[-1][:200], title=it["title"], url=link, kind=self.kind,
                authors_or_org=self.authority, published_date=it["pub"].date().isoformat() if it["pub"] else None, abstract=it["description"],
                query=self.feed_url, extra={"reason": it["description"], "product_description": it["title"], "firm": "", "jurisdiction": self.jurisdiction,
                                            "feed": self.host_label}))
        res.new_cursor = newest or cursor
        return res


class FdaRecallsRss(RssConnector):
    source = "fda"
    key_suffix = "recalls"
    name = "FDA Recalls, Market Withdrawals & Safety Alerts (RSS)"
    method = "Official FDA RSS feed (recalls)"
    feed_url = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/recalls/rss.xml"
    authority = "U.S. Food and Drug Administration"
    jurisdiction = "US"
    host_label = "fda-recalls"


class FdaMedWatchRss(RssConnector):
    source = "fda"
    key_suffix = "medwatch"
    name = "FDA MedWatch Safety Alerts (RSS)"
    method = "Official FDA RSS feed (MedWatch)"
    feed_url = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/medwatch/rss.xml"
    authority = "U.S. Food and Drug Administration"
    jurisdiction = "US"
    host_label = "fda-medwatch"


class WhoNewsRss(RssConnector):
    """WHO corporate news. General news, not a product-alert feed: items only surface if they explicitly name a directory ingredient."""
    source = "who"
    name = "WHO news (RSS)"
    method = "Official WHO RSS feed (general news; no WHO medical-product-alert feed was found)"
    feed_url = "https://www.who.int/rss-feeds/news-english.xml"
    kind = "research"  # treated as a research/news update, never as a safety alert
    authority = "World Health Organization"
    jurisdiction = "INTL"
    host_label = "who-news"
