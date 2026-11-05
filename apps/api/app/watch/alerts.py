"""Official regulatory notices -> SafetyAlert. Conservative matching, supersede/expire handling."""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from ..store.base import Store, new_id, now_iso
from .connectors.base import RawItem
from .dedupe import norm_url
from .matching import _norm, classify_reason, extract_ingredients, extract_product_names, match_alert

SUPP_WORDS = re.compile(r"dietary supplement|supplement|herbal|botanical|vitamin|mineral|capsule|tablet|extract|probiotic|weight[- ]loss|"
                        r"(?:male|sexual) enhancement|kratom|melatonin|tianeptine|ashwagandha|turmeric", re.I)
STRONG = re.compile(r"dietary supplement|\bsupplements?\b|herbal|botanical|kratom|(?:male|sexual) enhancement|weight[- ]loss", re.I)
RANK = {"verified": 0, "ingredient_match": 1, "possible_name_match": 2}


def _is_old(published: Optional[str], days: int) -> bool:
    if not published:
        return False
    try:
        d = datetime.fromisoformat(published[:10]).replace(tzinfo=timezone.utc)
    except ValueError:
        return False
    return datetime.now(timezone.utc) - d > timedelta(days=days)


def process_notice(store: Store, item: RawItem, directory: List[Dict], run_id: Optional[str], active_days: int) -> str:
    """Returns 'new' | 'duplicate' | 'skipped'."""
    x = item.extra
    text = f"{item.title} {item.abstract or ''} {x.get('product_description', '')} {x.get('reason', '')}"
    if not SUPP_WORDS.search(text):
        return "skipped"  # not supplement-related
    key = f"{item.source}:{item.source_id}" if x.get("event_id") else f"url:{norm_url(item.url)}"
    existing = store.find_one("regulatory_safety_alerts", {"dedupe_key": key})
    status_text = (x.get("recall_status") or "").lower()
    if existing:
        if status_text == "terminated" and existing["status"] == "active":
            store.update("regulatory_safety_alerts", existing["id"], {"status": "expired", "status_note": "Recall marked terminated by the FDA.", "updated_at": now_iso()})
        return "duplicate"
    names = extract_product_names(item.title, x.get("product_description", ""))
    firm = x.get("firm", "")
    slugs, conf = match_alert(names, item.title, f"{item.abstract or ''} {x.get('product_description', '')} {x.get('reason', '')}", firm, directory, store)
    if not slugs and not STRONG.search(text):
        return "skipped"  # weak wording only (e.g. 'vitamin' in a food recall) and no directory supplement named
    ings = extract_ingredients(text, directory)
    reason = classify_reason(x.get("reason", "") or item.abstract or "", x.get("classification"), item.title)
    notice_url = f"https://www.accessdata.fda.gov/scripts/ires/index.cfm?Event={x['event_id']}" if x.get("event_id") else item.url
    status, note = "active", None
    if status_text == "terminated":
        status, note = "expired", "Recall marked terminated by the FDA."
    elif re.search(r"\b(withdrawn|retract)", item.title, re.I):
        status, note = "withdrawn", "The notice itself indicates a withdrawal."
    elif _is_old(item.published_date, active_days):
        status, note = "expired", f"Older than {active_days} days; no longer shown as active."
    row = store.insert("regulatory_safety_alerts", {
        "id": new_id(), "source": item.source, "source_id": item.source_id, "dedupe_key": key, "authority": item.authors_or_org or "Unknown authority",
        "jurisdiction": x.get("jurisdiction", "INTL"), "title": item.title[:300], "reason": reason, "published_date": item.published_date, "notice_url": notice_url,
        "product_names": names, "ingredients": ings, "affected_product_details": (x.get("product_description") or item.abstract or "")[:600] or None,
        "matched_supplement_slugs": slugs, "match_confidence": conf, "status": status, "status_note": note, "superseded_by": None, "retrieved_at": now_iso(),
        "provenance": {"source": item.source, "query": item.query, "ingestion_run_id": run_id}, "notified": False, "updated_at": now_iso()})
    # an "UPDATE" notice supersedes the earlier notice for the same product title
    m = re.match(r"\s*update[d]?\s*[:\-]\s*(.+)", item.title, re.I)
    if m:
        base = _norm(m.group(1))
        for old in store.find("regulatory_safety_alerts", {"status": "active"}):
            if old["id"] != row["id"] and _norm(old["title"]) == base:
                store.update("regulatory_safety_alerts", old["id"], {"status": "superseded", "superseded_by": row["id"], "status_note": "Superseded by an updated notice.", "updated_at": now_iso()})
    return "new"


def expire_alerts(store: Store, active_days: int) -> int:
    n = 0
    for a in store.find("regulatory_safety_alerts", {"status": "active"}):
        if _is_old(a.get("published_date"), active_days):
            store.update("regulatory_safety_alerts", a["id"], {"status": "expired", "status_note": f"Older than {active_days} days; no longer shown as active.", "updated_at": now_iso()})
            n += 1
    return n
