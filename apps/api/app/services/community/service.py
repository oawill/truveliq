"""Community experiences: create/edit/delete with screening, duplicate and bot protection; public views."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from ...auth import CurrentUser
from ...community_models import (DURATIONS, EvidenceNote, Experience, ExperienceDisclosure, ExperienceInput, ExperiencePatch, MyExperience,
                                 SupplementProfile, SupplementSummary)
from ...container import Container
from ...errors import ApiError
from ...labels import MEDICAL_DISCLAIMER
from ...models import EvidenceCitation
from ...store.base import In, Row, new_id, now_iso
from ..audit import usage
from ..blobs import sniff_image
from . import screening
from .seed_data import RESERVED_SLUGS
from .summary import community_summary


def slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-")[:80] or "supplement"
    return s + "-supplement" if s in RESERVED_SLUGS else s


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (s or "").lower().replace("'", "")).strip()


def resolve_supplement(store, name: str) -> Optional[Row]:
    n = _norm(name)
    if not n:
        return None
    for s in store.find("supplements", {"deleted_at": None}, order_by="name", desc=False):
        if n in {_norm(s["name"]), _norm(s["slug"])} or n in {_norm(a) for a in s.get("aliases") or []}:
            return s
    return None


def _age_hours(user: CurrentUser) -> float:
    try:
        created = datetime.fromisoformat(str(user.row.get("created_at")).replace("Z", "+00:00"))
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        return (datetime.now(timezone.utc) - created).total_seconds() / 3600
    except Exception:
        return 0.0


def _fields(d: Dict[str, Any]) -> Dict[str, Optional[str]]:
    keys = ("product_name", "ingredients_text", "reason_for_use", "dosage", "frequency", "description", "side_effects", "other_changes")
    out = {k: d.get(k) for k in keys}
    out["disclosure_details"] = d.get("disclosure_details")
    return out


class CommunityService:
    def __init__(self, c: Container):
        self.c = c
        self.store = c.store

    # ---------- views ----------
    def _disclosures(self, ids: List[str]) -> Dict[str, Row]:
        if not ids:
            return {}
        return {r["experience_id"]: r for r in self.store.find("experience_disclosures", {"experience_id": In(ids)})}

    def _authors(self, rows: List[Row]) -> Dict[str, str]:
        out: Dict[str, str] = {}
        for r in rows:
            if not r.get("display_anonymously") and r["author_id"] not in out:
                p = self.store.get("profiles", r["author_id"])
                out[r["author_id"]] = (p or {}).get("display_name") or "Anonymous"
        return out

    def _note(self, r: Row) -> Optional[EvidenceNote]:
        if r.get("evidence_note"):
            return EvidenceNote(**r["evidence_note"])
        sup = self.store.get("supplements", r["supplement_id"]) if r.get("supplement_id") else None
        return self.c.matcher.note_for(sup, r["reason_for_use"])

    def public_view(self, rows: List[Row]) -> List[Experience]:
        disc, auth = self._disclosures([r["id"] for r in rows]), self._authors(rows)
        fu = set()
        if rows:
            fu = {x["experience_id"] for x in self.store.find("community_experience_revisions", {"experience_id": In([r["id"] for r in rows]), "status": "published"})
                  if x["revision_no"] > 0 and not x.get("deleted_at")}
        out = []
        for r in rows:
            d = disc.get(r["id"]) or {}
            out.append(Experience(
                id=r["id"], supplement_slug=r["supplement_slug"], supplement_name=r["supplement_name"], product_name=r.get("product_name"),
                reason_for_use=r["reason_for_use"], duration=r["duration"], dosage=r.get("dosage"), frequency=r.get("frequency"),
                outcome=r["outcome"], description=r["description"], side_effects=r.get("side_effects"), other_changes=r.get("other_changes"),
                disclosure=ExperienceDisclosure(type=d.get("type") or "none", details=d.get("details")),
                author_display=auth.get(r["author_id"], "Anonymous"), created_at=r["created_at"], evidence_note=self._note(r),
                has_follow_ups=r["id"] in fu))
        return out

    def my_view(self, rows: List[Row]) -> List[MyExperience]:
        pub = {e.id: e for e in self.public_view(rows)}
        return [MyExperience(**pub[r["id"]].model_dump(), ingredients=r.get("ingredients_text"), status=r["status"], moderation_note=r.get("moderation_note"),
                             screening_flags=r.get("screening_flags") or [], updated_at=r.get("updated_at") or r["created_at"]) for r in rows]

    def summary_for(self, slug: str) -> Any:
        return community_summary(self.store.find("supplement_experiences", {"supplement_slug": slug, "status": "published", "deleted_at": None}))

    # ---------- create / edit / delete ----------
    def _validate_common(self, disclosure: ExperienceDisclosure, consent_public: bool, consent_priv: bool) -> None:
        if not (consent_public and consent_priv):
            raise ApiError(422, "consent_required", "Both consent confirmations are required to submit an experience.")
        if disclosure.type != "none" and not (disclosure.details or "").strip():
            raise ApiError(422, "disclosure_details_required", "Please describe the sponsorship, free product, affiliation or incentive.")

    def _screen(self, user: CurrentUser, data: Dict[str, Any], disclosure_type: str, supplement_known: bool) -> screening.Screening:
        res = screening.screen(_fields(data), disclosure_type, _age_hours(user), self.c.settings.new_account_hold_hours, supplement_known)
        if res.rejected:
            raise ApiError(422, "dangerous_advice", res.reject_reason or "This content cannot be published.")
        return res

    def _check_duplicate(self, user_id: str, slug: str, text: str, exclude_id: Optional[str] = None) -> str:
        h = screening.text_hash(text)
        for r in self.store.find("supplement_experiences", {"author_id": user_id, "supplement_slug": slug, "deleted_at": None}):
            if r["id"] == exclude_id:
                continue
            if r.get("text_hash") == h or screening.near_duplicate(text, f"{r['description']} {r.get('side_effects') or ''} {r['reason_for_use']}"):
                raise ApiError(409, "duplicate", "You have already shared a nearly identical experience for this supplement.")
        return h

    @staticmethod
    def _dup_text(d: Dict[str, Any]) -> str:
        return f"{d['description']} {d.get('side_effects') or ''} {d['reason_for_use']}"

    async def create(self, user: CurrentUser, body: ExperienceInput, ip: str) -> MyExperience:
        c = self.c
        if (body.website or "").strip():
            raise ApiError(422, "invalid_submission", "The submission could not be accepted.")
        self._validate_common(body.disclosure, body.consent_public_display, body.consent_privacy_ack)
        c.limiter.check("exp:u:" + user.id, c.settings.experiences_per_hour_user)
        c.limiter.check("exp:ip:" + ip, c.settings.experiences_per_hour_ip)
        sup = resolve_supplement(self.store, body.supplement_name)
        slug = sup["slug"] if sup else slugify(body.supplement_name)
        image = sniff_image(body.label_image_base64, c.settings.max_label_image_bytes) if body.label_image_base64 else None
        data = {"product_name": body.product_name, "ingredients_text": body.ingredients, "reason_for_use": body.reason_for_use, "dosage": body.dosage,
                "frequency": body.frequency, "description": body.description, "side_effects": body.side_effects, "other_changes": body.other_changes,
                "disclosure_details": body.disclosure.details}
        res = self._screen(user, data, body.disclosure.type, sup is not None)
        h = self._check_duplicate(user.id, slug, self._dup_text(data))
        eid = new_id()
        status = "pending_review" if res.flags else "published"
        path = None
        if image:
            path = c.blobs.put(user.id, eid, image[0], image[1])  # private bucket; path never returned
        row = {
            "id": eid, "author_id": user.id, "supplement_id": sup["id"] if sup else None, "supplement_slug": slug,
            "supplement_name": sup["name"] if sup else body.supplement_name.strip(), "product_name": body.product_name,
            "ingredients_text": body.ingredients, "reason_for_use": body.reason_for_use, "duration": body.duration, "dosage": body.dosage,
            "frequency": body.frequency, "outcome": body.outcome, "description": body.description, "side_effects": body.side_effects,
            "other_changes": body.other_changes, "display_anonymously": body.display_anonymously, "consent_public_display": True,
            "consent_privacy_ack": True, "status": status, "moderation_note": None, "screening_flags": res.flags, "text_hash": h,
            "evidence_note": None, "label_image_path": path, "created_at": now_iso(), "updated_at": now_iso(),
            "published_at": now_iso() if status == "published" else None, "deleted_at": None}
        if status == "published":
            row["evidence_note"] = await self._publish_note(row, sup)
        self.store.insert("supplement_experiences", row)
        self._write_children(eid, row, body.disclosure)
        from .followups import ensure_revision0
        ensure_revision0(self.store, row)  # revision 0: preserved snapshot of the original
        usage(self.store, user.id, "experience_created", {"status": status})
        return self.my_view([row])[0]

    def _write_children(self, eid: str, row: Row, disclosure: ExperienceDisclosure) -> None:
        for t in ("experience_outcomes", "experience_disclosures"):
            self.store.delete(t, {"experience_id": eid})
        self.store.insert("experience_outcomes", {"id": new_id(), "experience_id": eid, "outcome": row["outcome"], "duration": row["duration"],
                                                  "has_side_effects": bool(row.get("side_effects")), "side_effects": row.get("side_effects"),
                                                  "other_changes": row.get("other_changes")})
        self.store.insert("experience_disclosures", {"id": new_id(), "experience_id": eid, "type": disclosure.type, "details": disclosure.details})

    async def _publish_note(self, row: Row, sup: Optional[Row]) -> Optional[Dict[str, Any]]:
        benefit = await self.c.matcher.extract_benefit(row["reason_for_use"], row["description"])
        note = self.c.matcher.note_for(sup, benefit)
        return note.model_dump() if note else None

    def owned(self, user: CurrentUser, eid: str) -> Row:
        r = self.store.get("supplement_experiences", eid)
        if not r or r["author_id"] != user.id or r.get("deleted_at"):
            raise ApiError(404, "not_found", "Experience not found.")
        return r

    async def edit(self, user: CurrentUser, eid: str, patch: ExperiencePatch, ip: str) -> MyExperience:
        r = self.owned(user, eid)
        if (patch.website or "").strip():
            raise ApiError(422, "invalid_submission", "The submission could not be accepted.")
        if r["status"] == "removed":
            raise ApiError(403, "forbidden", "This experience was removed by moderators and can no longer be edited.")
        self.c.limiter.check("exp:u:" + user.id, self.c.settings.experiences_per_hour_user * 4)
        d = self.store.find_one("experience_disclosures", {"experience_id": eid}) or {}
        disclosure = patch.disclosure or ExperienceDisclosure(type=d.get("type") or "none", details=d.get("details"))
        self._validate_common(disclosure, patch.consent_public_display is not False, patch.consent_privacy_ack is not False)
        upd = {k: v for k, v in {
            "product_name": patch.product_name, "ingredients_text": patch.ingredients, "reason_for_use": patch.reason_for_use, "duration": patch.duration,
            "dosage": patch.dosage, "frequency": patch.frequency, "outcome": patch.outcome, "description": patch.description,
            "side_effects": patch.side_effects, "other_changes": patch.other_changes, "display_anonymously": patch.display_anonymously}.items() if v is not None}
        merged = {**r, **upd, "disclosure_details": disclosure.details}
        sup = self.store.get("supplements", r["supplement_id"]) if r.get("supplement_id") else None
        res = self._screen(user, merged, disclosure.type, sup is not None)
        h = self._check_duplicate(user.id, r["supplement_slug"], self._dup_text(merged), exclude_id=eid)
        status = "published" if (r["status"] == "published" and not res.flags) else "pending_review"
        upd.update({"status": status, "screening_flags": res.flags, "text_hash": h, "updated_at": now_iso(), "moderation_note": r.get("moderation_note") if status == r["status"] else None})
        if status == "published":
            upd["evidence_note"] = await self._publish_note({**r, **upd}, sup)
            upd["published_at"] = r.get("published_at") or now_iso()
        else:
            upd["evidence_note"] = None
        new = self.store.update("supplement_experiences", eid, upd)
        self._write_children(eid, new, disclosure)
        return self.my_view([new])[0]

    def delete(self, user: CurrentUser, eid: str) -> None:
        r = self.owned(user, eid)
        if r.get("label_image_path"):
            self.c.blobs.delete(r["label_image_path"])
        scrub = "[deleted by author]"
        from .followups import scrub_revisions
        scrub_revisions(self.store, eid)
        self.store.update("supplement_experiences", eid, {
            "status": "removed", "deleted_at": now_iso(), "updated_at": now_iso(), "description": scrub, "reason_for_use": scrub, "product_name": None,
            "ingredients_text": None, "dosage": None, "frequency": None, "side_effects": None, "other_changes": None, "text_hash": None,
            "evidence_note": None, "label_image_path": None, "screening_flags": [], "moderation_note": None})
        o = self._first(self.store.find("experience_outcomes", {"experience_id": eid}))
        if o:
            self.store.update("experience_outcomes", o, {"side_effects": None, "other_changes": None, "has_side_effects": False})
        d = self._first(self.store.find("experience_disclosures", {"experience_id": eid}))
        if d:
            self.store.update("experience_disclosures", d, {"details": None})

    @staticmethod
    def _first(rows: List[Row]) -> Optional[str]:
        return rows[0]["id"] if rows else None

    # ---------- directory ----------
    def _counts(self) -> Dict[str, int]:
        out: Dict[str, int] = {}
        for r in self.store.find("supplement_experiences", {"status": "published", "deleted_at": None}):
            out[r["supplement_slug"]] = out.get(r["supplement_slug"], 0) + 1
        return out

    def summary(self, s: Row, counts: Dict[str, int]) -> SupplementSummary:
        return SupplementSummary(slug=s["slug"], name=s["name"], aliases=s.get("aliases") or [], category=s.get("category"),
                                 last_evidence_review=s.get("last_evidence_review"), experience_count=counts.get(s["slug"], 0))

    def search(self, q: Optional[str]) -> List[Row]:
        rows = self.store.find("supplements", {"deleted_at": None}, order_by="name", desc=False)
        rows.sort(key=lambda r: r["name"].lower())  # alphabetical; never by count/positivity
        n = _norm(q or "")
        if not n:
            return rows
        ings: Dict[str, List[str]] = {}
        for i in self.store.find("supplement_ingredients", None):
            ings.setdefault(i["supplement_id"], []).append(_norm(i["name"]))
        scored = []
        for r in rows:
            names, aliases = _norm(r["name"]), [_norm(a) for a in r.get("aliases") or []]
            if n == names or n in aliases:
                sc = 0
            elif names.startswith(n) or any(a.startswith(n) for a in aliases):
                sc = 1
            elif n in names or any(n in a for a in aliases):
                sc = 2
            elif any(n in i for i in ings.get(r["id"], [])):
                sc = 3
            else:
                continue
            scored.append((sc, r["name"].lower(), r))
        scored.sort(key=lambda t: (t[0], t[1]))
        return [t[2] for t in scored]

    def profile(self, s: Row) -> SupplementProfile:
        ev = self.store.find_one("supplement_evidence", {"supplement_id": s["id"]}) or {}
        ings = [i["name"] for i in self.store.find("supplement_ingredients", {"supplement_id": s["id"]}, order_by="name", desc=False)]
        prods = [p["name"] for p in self.store.find("supplement_products", {"supplement_id": s["id"], "deleted_at": None}, order_by="name", desc=False)]
        base = self.summary(s, self._counts()).model_dump()
        status = s.get("review_status") or "none"
        limitations = ev.get("limitations") or []
        if status == "none":
            limitations = ["No evidence review has been run for this supplement yet, so no evidence is shown. This is not a finding that evidence does or does not exist."]
        return SupplementProfile(
            **base, ingredients=ings, common_products=prods, typical_marketed_uses=s.get("typical_marketed_uses") or [],
            evidence_by_outcome=ev.get("evidence_by_outcome") or [], safety_concerns=ev.get("safety_concerns") or [],
            medication_interactions=ev.get("medication_interactions") or [], regulatory_warnings=ev.get("regulatory_warnings") or [],
            citations=[EvidenceCitation(**c) for c in ev.get("citations") or []], community=self.summary_for(s["slug"]),
            review_status=status, limitations=limitations, disclaimer=MEDICAL_DISCLAIMER)  # type: ignore[arg-type]

    def sup_by_slug(self, slug: str) -> Row:
        s = self.store.find_one("supplements", {"slug": slug.lower(), "deleted_at": None}) if slug.lower() not in RESERVED_SLUGS else None
        if not s:
            raise ApiError(404, "not_found", "Supplement not found.")
        return s


DURATION_KEYS = DURATIONS
