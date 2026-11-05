"""Notification generation, preference handling, delivery with retries, and digests."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from ..config import Settings
from ..evidence.rerank import tokens
from ..store.base import In, Row, Store, new_id, now_iso
from ..watch_models import CATEGORIES, CategoryPreference, WatchNotificationPreferences, default_preferences
from .channels import EmailProvider, ProviderResult, PushProvider

PRIORITY = {c: i for i, c in enumerate(["official_safety_alert", "material_evidence_change", "followed_product_update", "new_research", "community_follow_up"])}
LINKS = {"report": "/report/{r}", "supplement": "/supplements/{r}", "alert": "/evidence-watch/alerts/{r}", "update": "/evidence-watch/updates?highlight={r}", "experience": "/community/my-stories"}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def backoff_seconds(attempt: int) -> int:
    return min(60 * (2 ** (attempt - 1)), 6 * 3600)


def render_digest(items: List[Row], site_url: str, freq: str) -> Dict[str, str]:
    """Group notifications; official safety alerts always come first."""
    items = sorted(items, key=lambda n: (PRIORITY.get(n["category"], 9), n["created_at"]))
    lines = [f"Your TRUVEXA {freq} evidence digest", ""]
    cur = None
    titles = {"official_safety_alert": "Official safety alerts", "material_evidence_change": "Assessment changes", "followed_product_update": "Updates on what you follow",
              "new_research": "New research", "community_follow_up": "Community follow-ups"}
    for n in items:
        if n["category"] != cur:
            cur = n["category"]
            lines += ["", titles.get(cur, cur).upper()]
        link = site_url + LINKS.get(n["deep_link"]["kind"], "/{r}").format(r=n["deep_link"]["ref"])
        lines += [f"- {n['title']}", f"  {n['body']}", f"  {link}"]
    lines += ["", "TRUVEXA is an educational tool, not medical advice. New research does not by itself change an assessment.", "Manage email preferences in the app."]
    return {"subject": f"TRUVEXA {freq} digest: {len(items)} update(s)", "text": "\n".join(lines)}


class NotificationService:
    def __init__(self, store: Store, settings: Settings, email: EmailProvider, push: PushProvider):
        self.store, self.s, self.email, self.push = store, settings, email, push

    # ---------- preferences ----------
    def get_prefs(self, user_id: str) -> WatchNotificationPreferences:
        base = default_preferences()
        row = self.store.find_one("notification_preferences", {"user_id": user_id})
        if row:
            cats = dict(base.categories)
            for k, v in (row.get("categories") or {}).items():
                if k in CATEGORIES:
                    cats[k] = CategoryPreference(**v)  # type: ignore[index]
            return WatchNotificationPreferences(categories=cats, timezone=row.get("timezone"))  # type: ignore[arg-type]
        return base

    def put_prefs(self, user_id: str, prefs: WatchNotificationPreferences) -> WatchNotificationPreferences:
        cats = {k: v.model_dump() for k, v in prefs.categories.items()}
        row = self.store.find_one("notification_preferences", {"user_id": user_id})
        data = {"user_id": user_id, "categories": cats, "timezone": prefs.timezone, "updated_at": now_iso()}
        if row:
            self.store.update("notification_preferences", row["id"], data)
        else:
            self.store.insert("notification_preferences", {"id": new_id(), **data})
        return self.get_prefs(user_id)

    # ---------- emit ----------
    def _delivery(self, n_id: str, user_id: str, channel: str, status: str, freq: Optional[str] = None, **kw) -> Row:
        return self.store.insert("notification_deliveries", {
            "id": new_id(), "notification_id": n_id, "user_id": user_id, "channel": channel, "status": status, "frequency": freq, "attempts": 0,
            "next_attempt_at": None, "provider_response": kw.get("provider_response"), "error": kw.get("error"),
            "digest_key": kw.get("digest_key"), "updated_at": now_iso()})

    def emit(self, user_id: str, category: str, title: str, body: str, kind: str, ref: str, dedupe_key: str) -> Optional[Row]:
        existing = self.store.find_one("notifications", {"user_id": user_id, "dedupe_key": dedupe_key})
        if existing:
            self._delivery(existing["id"], user_id, "in_app", "deduped", error="Duplicate of an existing notification (same dedupe key).")
            return None
        pref = self.get_prefs(user_id).categories[category]  # type: ignore[index]
        n = self.store.insert("notifications", {
            "id": new_id(), "user_id": user_id, "category": category, "title": title[:200], "body": body[:600], "deep_link": {"kind": kind, "ref": ref},
            "dedupe_key": dedupe_key, "in_app": bool(pref.in_app), "read_at": None, "retain_until": None, "deleted_at": None})
        # in-app: the stored row IS the delivery (no external provider)
        self._delivery(n["id"], user_id, "in_app", "sent" if pref.in_app else "skipped_opt_out",
                       provider_response={"stored": True} if pref.in_app else None)
        if pref.email == "off":
            self._delivery(n["id"], user_id, "email", "skipped_opt_out")
        else:
            self._delivery(n["id"], user_id, "email", "pending", freq=pref.email, digest_key=None if pref.email == "immediate" else f"{pref.email}:{user_id}")
        if not pref.push:
            self._delivery(n["id"], user_id, "push", "skipped_opt_out")
        elif not self.store.find("push_tokens", {"user_id": user_id, "disabled_at": None}, limit=1):
            self._delivery(n["id"], user_id, "push", "skipped_not_configured", error="No device has registered a push token for this account.")
        else:
            self._delivery(n["id"], user_id, "push", "pending", freq="immediate")
        return n

    # ---------- generation ----------
    def _followers(self, slug: str, types=("ingredient", "product")) -> List[str]:
        return list(dict.fromkeys(s["user_id"] for s in self.store.find("evidence_watch_subscriptions", {"supplement_slug": slug, "deleted_at": None}) if s["target_type"] in types))

    def _name(self, slug: str) -> str:
        s = self.store.find_one("supplements", {"slug": slug})
        return s["name"] if s else slug

    def generate(self) -> Dict[str, int]:
        """Safety alerts first, then assessment changes are emitted at approval time, then research updates."""
        n = {"alerts": 0, "updates": 0}
        for a in self.store.find("regulatory_safety_alerts", {"status": "active", "notified": False}, order_by="created_at", desc=False, limit=500):
            for slug in a.get("matched_supplement_slugs") or []:
                for uid in self._followers(slug):
                    unver = a["match_confidence"] == "possible_name_match"
                    title = ("Possible (unverified) match: " if unver else "Official safety notice: ") + a["title"]
                    body = (f"{a['authority']} published a notice that may relate to {self._name(slug)}. " + (
                        "The match is based on similar names only and is NOT confirmed; check the official notice and your product label. " if unver else
                        "Check the official notice and your product label. ") + "TRUVEXA gives no medical advice.")
                    if self.emit(uid, "official_safety_alert", title, body, "alert", a["id"], f"alert:{a['id']}:{uid}"):
                        n["alerts"] += 1
            self.store.update("regulatory_safety_alerts", a["id"], {"notified": True})
        subs = self.store.find("evidence_watch_subscriptions", {"deleted_at": None})
        for u in self.store.find("research_updates", {"processed": True, "notified": False, "duplicate_of": None}, order_by="created_at", desc=False, limit=1000):
            if u["change_type"] in ("no_material_change", "assessment_strengthened", "assessment_weakened") or not u.get("matched_supplement_slugs"):
                self.store.update("research_updates", u["id"], {"notified": True})
                continue
            tk = set(tokens(f"{u['title']} {u.get('abstract') or ''}"))
            for s in subs:
                if s["target_type"] in ("ingredient", "product") and s.get("supplement_slug") in u["matched_supplement_slugs"]:
                    cat = "followed_product_update"
                elif s["target_type"] == "benefit_claim" and (s.get("supplement_slug") in u["matched_supplement_slugs"] or False) and len(tk & set(tokens(s.get("benefit") or ""))) >= 1:
                    cat = "new_research"
                else:
                    continue
                title = f"New research on {self._name(s.get('supplement_slug') or u['matched_supplement_slugs'][0])}"
                if self.emit(s["user_id"], cat, title, u["note"], "update", u["id"], f"update:{u['id']}:{s['user_id']}"):
                    n["updates"] += 1
            self.store.update("research_updates", u["id"], {"notified": True})
        return n

    def notify_assessment_published(self, v: Row) -> int:
        c = 0
        for uid in self._followers(v["supplement_slug"]):
            if self.emit(uid, "material_evidence_change", f"Assessment updated: {self._name(v['supplement_slug'])}",
                         f"After clinical review, the assessment for '{v['outcome']}' is now version {v['version']}. Research quality can change as new studies are reviewed; "
                         "this is not a verdict on any individual's experience.", "supplement", v["supplement_slug"], f"assess:{v['id']}:{uid}"):
                c += 1
        return c

    # ---------- delivery ----------
    def _user_email(self, uid: str) -> Optional[str]:
        p = self.store.get("profiles", uid)
        return (p or {}).get("email") or None

    def _mark(self, d: Row, status: str, resp: Optional[dict] = None, error: Optional[str] = None, retry: bool = False) -> None:
        attempts = (d.get("attempts") or 0) + (1 if status in ("sent", "failed") else 0)
        nxt = None
        if status == "failed" and retry and attempts < self.s.delivery_max_attempts:
            nxt = (_now() + timedelta(seconds=backoff_seconds(attempts))).isoformat()
        self.store.update("notification_deliveries", d["id"], {"status": status, "attempts": attempts, "provider_response": resp, "error": error,
                                                               "next_attempt_at": nxt, "updated_at": now_iso()})

    def _due(self, d: Row) -> bool:
        return d["status"] == "pending" or (d["status"] == "failed" and d.get("next_attempt_at") and d["next_attempt_at"] <= _now().isoformat())

    async def deliver(self) -> Dict[str, int]:
        """Immediate email + push. Never marks sent without a provider success response."""
        out = {"sent": 0, "failed": 0, "skipped": 0}
        rows = [d for d in self.store.find("notification_deliveries", {"status": In(["pending", "failed"])}, order_by="created_at", desc=False, limit=1000)
                if d["channel"] in ("email", "push") and d.get("frequency") in (None, "immediate") and self._due(d)]
        n_cache: Dict[str, Row] = {}
        for d in sorted(rows, key=lambda d: PRIORITY.get((n_cache.setdefault(d["notification_id"], self.store.get("notifications", d["notification_id"]) or {"category": "x"}))["category"], 9)):
            n = n_cache[d["notification_id"]]
            if d["channel"] == "email":
                if not self.email.configured:
                    self._mark(d, "skipped_not_configured", error="Email provider not configured (RESEND_API_KEY / EMAIL_FROM).")
                    out["skipped"] += 1
                    continue
                to = self._user_email(d["user_id"])
                if not to:
                    self._mark(d, "failed", error="No email address on file.")
                    out["failed"] += 1
                    continue
                r = await self.email.send(to, n["title"], f"{n['body']}\n\n{self.s.site_url}{LINKS[n['deep_link']['kind']].format(r=n['deep_link']['ref'])}")
                res = self._apply(d, r)
            else:
                toks = [t for t in self.store.find("push_tokens", {"user_id": d["user_id"], "disabled_at": None})]
                if not toks:
                    self._mark(d, "skipped_not_configured", error="No registered push token.")
                    out["skipped"] += 1
                    continue
                rs = await self.push.send([t["token"] for t in toks], n["title"], n["body"], {"deep_link": n["deep_link"]})
                for t, r in zip(toks, rs):
                    if r.invalid_token:
                        self.store.update("push_tokens", t["id"], {"disabled_at": now_iso()})
                good = [r for r in rs if r.ok]
                if good:
                    self._mark(d, "sent", resp={"tickets": [r.provider_id for r in good], "devices_ok": len(good), "devices_total": len(rs)})
                    res = "sent"
                else:
                    first = rs[0] if rs else ProviderResult(False, error="no result")
                    self._mark(d, "failed", error=first.error, retry=any(r.transient for r in rs))
                    res = "failed"
            out["sent" if res == "sent" else "failed"] += 1
        return out

    def _apply(self, d: Row, r: ProviderResult) -> str:
        if r.ok and r.provider_id:
            self._mark(d, "sent", resp={"provider_id": r.provider_id})
            return "sent"
        self._mark(d, "failed", error=r.error, retry=r.transient)
        return "failed"

    async def digest(self, freq: str) -> Dict[str, int]:
        """Group pending daily/weekly email deliveries per user into one message; safety alerts listed first."""
        out = {"digests_sent": 0, "items": 0, "failed": 0, "skipped": 0}
        rows = [d for d in self.store.find("notification_deliveries", {"status": In(["pending", "failed"]), "channel": "email", "frequency": freq}, limit=5000) if self._due(d)]
        by_user: Dict[str, List[Row]] = {}
        for d in rows:
            by_user.setdefault(d["user_id"], []).append(d)
        for uid, ds in by_user.items():
            notes = [self.store.get("notifications", d["notification_id"]) for d in ds]
            notes = [n for n in notes if n]
            if not notes:
                continue
            if not self.email.configured:
                for d in ds:
                    self._mark(d, "skipped_not_configured", error="Email provider not configured (RESEND_API_KEY / EMAIL_FROM).")
                out["skipped"] += len(ds)
                continue
            to = self._user_email(uid)
            if not to:
                for d in ds:
                    self._mark(d, "failed", error="No email address on file.")
                out["failed"] += len(ds)
                continue
            msg = render_digest(notes, self.s.site_url, freq)
            r = await self.email.send(to, msg["subject"], msg["text"])
            for d in ds:
                self._apply(d, r)
            if r.ok and r.provider_id:
                out["digests_sent"] += 1
                out["items"] += len(ds)
            else:
                out["failed"] += len(ds)
        return out
