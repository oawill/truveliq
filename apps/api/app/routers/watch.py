from __future__ import annotations

import re
from typing import List, Optional

from fastapi import APIRouter, Depends, Request, Response

from ..auth import CurrentUser, get_user, optional_user
from ..deps import C, own_analysis
from ..errors import ApiError
from ..evidence.rerank import tokens
from ..models import Paginated
from ..services.community.followups import create_followup, list_revisions
from ..services.community.service import CommunityService
from ..store.base import Row, decode_cursor, encode_cursor, new_id, now_iso
from ..watch_models import (AssessmentVersion, ExperienceFollowUpInput, ExperienceRevision, FollowRequest, Notification, PushTokenRequest, ResearchUpdate,
                            SafetyAlert, SourceMonitorStatus, WatchDashboard, WatchNotificationPreferences, WatchSubscription)

router = APIRouter()
CT_PRIORITY = {"safety_updated": 0, "requires_expert_review": 1, "assessment_strengthened": 2, "assessment_weakened": 2, "potentially_relevant": 3,
               "new_research": 4, "no_material_change": 5}
CONF_RANK = {"verified": 0, "ingredient_match": 1, "possible_name_match": 2}
_EXPO = re.compile(r"^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_\-]{8,}\]$")


def _rl(c, user: CurrentUser) -> None:
    c.limiter.check("watch:u:" + user.id, c.settings.watch_actions_per_hour_user)


def _paged(items: list, cursor: Optional[str], size: int = 20) -> tuple:
    off = decode_cursor(cursor)
    return items[off: off + size], (encode_cursor(off + size) if len(items) > off + size else None)


def update_view(r: Row) -> ResearchUpdate:
    return ResearchUpdate(id=r["id"], source=r["source"], title=r["title"], authors_or_org=r.get("authors_or_org"), published_date=r.get("published_date"),
                          doi=r.get("doi"), source_id=r["source_id"], url=r["url"], study_type=r.get("study_type"), population=r.get("population") or "unknown",
                          matched_supplement_slugs=r.get("matched_supplement_slugs") or [], change_type=r["change_type"], note=r["note"], retrieved_at=r["retrieved_at"],
                          provenance=r.get("provenance") or {"source": r["source"]}, duplicate_of=r.get("duplicate_of"))


def alert_view(r: Row) -> SafetyAlert:
    return SafetyAlert(**{k: r.get(k) for k in SafetyAlert.model_fields if k in r})


def version_view(r: Row) -> AssessmentVersion:
    return AssessmentVersion(**{k: r.get(k) for k in AssessmentVersion.model_fields if k in r})


def followed_slugs(c, user_id: str) -> set:
    return {s["supplement_slug"] for s in c.store.find("evidence_watch_subscriptions", {"user_id": user_id, "deleted_at": None}) if s.get("supplement_slug")}


def visible_updates(c) -> List[Row]:
    rows = c.store.find("research_updates", {"processed": True, "duplicate_of": None, "deleted_at": None}, order_by="created_at", desc=True, limit=5000)
    return [r for r in rows if r.get("matched_supplement_slugs")]


# ---------------- subscriptions ----------------
def _sub_view(c, s: Row) -> WatchSubscription:
    since = s.get("last_seen_at") or s["created_at"]
    n = 0
    slug = s.get("supplement_slug")
    if s["target_type"] in ("ingredient", "product") and slug:
        n = sum(1 for u in visible_updates(c) if slug in u["matched_supplement_slugs"] and u["change_type"] != "no_material_change" and u["created_at"] > since)
        n += sum(1 for a in c.store.find("regulatory_safety_alerts", {"status": "active"}) if slug in (a.get("matched_supplement_slugs") or []) and a["created_at"] > since)
    elif s["target_type"] == "benefit_claim":
        b = set(tokens(s.get("benefit") or ""))
        n = sum(1 for u in visible_updates(c) if (not slug or slug in u["matched_supplement_slugs"]) and u["change_type"] != "no_material_change"
                and u["created_at"] > since and len(b & set(tokens(u["title"] + " " + (u.get("abstract") or "")))) >= 2)
    last = c.store.find("research_ingestion_runs", {"status": "succeeded"}, order_by="finished_at", desc=True, limit=1)
    return WatchSubscription(id=s["id"], target_type=s["target_type"], label=s["label"], supplement_slug=slug, benefit=s.get("benefit"), analysis_id=s.get("analysis_id"),
                             claim_id=s.get("claim_id"), created_at=s["created_at"], last_checked_at=s.get("last_checked_at") or (last[0]["finished_at"] if last else None),
                             new_update_count=n)


@router.get("/watch/subscriptions", response_model=List[WatchSubscription])
def list_subs(request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    return [_sub_view(c, s) for s in c.store.find("evidence_watch_subscriptions", {"user_id": user.id, "deleted_at": None}, limit=500)]


@router.post("/watch/subscriptions", response_model=WatchSubscription)
def follow(body: FollowRequest, request: Request, response: Response, user: CurrentUser = Depends(get_user)):
    c = C(request)
    _rl(c, user)
    svc = CommunityService(c)
    sup = svc.sup_by_slug(body.supplement_slug) if body.supplement_slug else None
    benefit = (body.benefit or "").strip() or None
    label = ""
    if body.target_type in ("ingredient", "product"):
        if not sup:
            raise ApiError(422, "validation_error", "supplement_slug is required.")
        label = sup["name"] + (" (product)" if body.target_type == "product" else "")
    elif body.target_type == "benefit_claim":
        if not benefit or len(benefit) < 3:
            raise ApiError(422, "validation_error", "benefit is required.")
        label = benefit + (f" ({sup['name']})" if sup else "")
    else:
        if not body.analysis_id:
            raise ApiError(422, "validation_error", "analysis_id is required.")
        own_analysis(c, user.id, body.analysis_id)
        label = "Analyzed claim"
        if body.claim_id:
            cl = c.store.find_one("extracted_claims", {"id": body.claim_id, "analysis_id": body.analysis_id})
            if not cl:
                raise ApiError(404, "not_found", "Claim not found in this analysis.")
            label = cl["claim_text"][:100]
    key = "|".join([body.target_type, (sup or {}).get("slug", ""), (benefit or "").lower(), body.analysis_id or "", body.claim_id or ""])
    ex = c.store.find_one("evidence_watch_subscriptions", {"user_id": user.id, "target_key": key, "deleted_at": None})
    if not ex:
        ex = c.store.insert("evidence_watch_subscriptions", {
            "id": new_id(), "user_id": user.id, "target_type": body.target_type, "target_key": key, "label": label, "supplement_slug": (sup or {}).get("slug"),
            "benefit": benefit, "analysis_id": body.analysis_id, "claim_id": body.claim_id, "last_checked_at": None, "last_seen_at": None, "retain_until": None, "deleted_at": None})
    return _sub_view(c, ex)


@router.delete("/watch/subscriptions/{sid}", status_code=204)
def unfollow(sid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    _rl(c, user)
    s = c.store.get("evidence_watch_subscriptions", sid)
    if not s or s["user_id"] != user.id or s.get("deleted_at"):
        raise ApiError(404, "not_found", "Subscription not found.")
    c.store.update("evidence_watch_subscriptions", sid, {"deleted_at": now_iso()})
    return Response(status_code=204)


# ---------------- updates / alerts / sources ----------------
@router.get("/watch/updates", response_model=Paginated[ResearchUpdate])
def updates(request: Request, q: Optional[str] = None, source: Optional[str] = None, change_type: Optional[str] = None, supplement: Optional[str] = None,
            followed_only: bool = False, sort: str = "priority", cursor: Optional[str] = None, user: CurrentUser = Depends(get_user)):
    c = C(request)
    rows = visible_updates(c)
    if source:
        rows = [r for r in rows if r["source"] == source]
    if change_type:
        rows = [r for r in rows if r["change_type"] == change_type]
    if supplement:
        rows = [r for r in rows if supplement in r["matched_supplement_slugs"]]
    if followed_only:
        f = followed_slugs(c, user.id)
        rows = [r for r in rows if f & set(r["matched_supplement_slugs"])]
        for s in c.store.find("evidence_watch_subscriptions", {"user_id": user.id, "deleted_at": None}):
            c.store.update("evidence_watch_subscriptions", s["id"], {"last_seen_at": now_iso()})
    if q:
        n = q.lower()
        rows = [r for r in rows if n in r["title"].lower() or n in (r.get("abstract") or "").lower()]
    if sort == "newest":
        rows.sort(key=lambda r: r["created_at"], reverse=True)
    else:  # safety-related first, then newest; never ordered by "positivity"
        rows.sort(key=lambda r: r["created_at"], reverse=True)
        rows.sort(key=lambda r: CT_PRIORITY.get(r["change_type"], 9))
    page, nxt = _paged(rows, cursor)
    return Paginated[ResearchUpdate](items=[update_view(r) for r in page], next_cursor=nxt)


@router.get("/watch/updates/{uid}", response_model=ResearchUpdate)
def one_update(uid: str, request: Request, user: CurrentUser = Depends(get_user)):
    r = C(request).store.get("research_updates", uid)
    if not r or r.get("duplicate_of") or r.get("deleted_at") or not r.get("matched_supplement_slugs"):
        raise ApiError(404, "not_found", "Update not found.")
    return update_view(r)


@router.get("/watch/alerts", response_model=Paginated[SafetyAlert])
def alerts(request: Request, q: Optional[str] = None, supplement: Optional[str] = None, followed_only: bool = False, status: str = "active",
           authority: Optional[str] = None, jurisdiction: Optional[str] = None, sort: str = "newest", cursor: Optional[str] = None,
           user: Optional[CurrentUser] = Depends(optional_user)):
    c = C(request)
    if followed_only and not user:
        raise ApiError(401, "unauthorized", "Sign in to filter by what you follow.")
    rows = c.store.find("regulatory_safety_alerts", None if status == "all" else {"status": status}, order_by="published_date", desc=True, limit=5000)
    if supplement:
        rows = [r for r in rows if supplement in (r.get("matched_supplement_slugs") or [])]
    if followed_only and user:
        f = followed_slugs(c, user.id)
        rows = [r for r in rows if f & set(r.get("matched_supplement_slugs") or [])]
    if authority:
        rows = [r for r in rows if authority.lower() in r["authority"].lower()]
    if jurisdiction:
        rows = [r for r in rows if r["jurisdiction"].upper() == jurisdiction.upper()]
    if q:
        n = q.lower()
        rows = [r for r in rows if n in r["title"].lower() or any(n in p.lower() for p in r.get("product_names") or [])]
    if sort == "confidence":
        rows.sort(key=lambda r: CONF_RANK.get(r["match_confidence"], 9))
    page, nxt = _paged(rows, cursor)
    return Paginated[SafetyAlert](items=[alert_view(r) for r in page], next_cursor=nxt)


@router.get("/watch/alerts/{aid}", response_model=SafetyAlert)
def one_alert(aid: str, request: Request):
    r = C(request).store.get("regulatory_safety_alerts", aid)
    if not r:
        raise ApiError(404, "not_found", "Alert not found.")
    return alert_view(r)


@router.get("/watch/sources", response_model=List[SourceMonitorStatus])
def sources(request: Request):
    return C(request).ingestion.source_statuses()


@router.get("/supplements/{slug}/assessment-history", response_model=List[AssessmentVersion])
def assessment_history(slug: str, request: Request):
    c = C(request)
    CommunityService(c).sup_by_slug(slug)
    c.engine.ensure_baseline(slug)
    rows = [r for r in c.store.find("evidence_assessment_versions", {"supplement_slug": slug}) if r["status"] in ("published", "superseded")]
    rows.sort(key=lambda r: (r["outcome"].lower(), -r["version"]))
    return [version_view(r) for r in rows]


@router.get("/watch/dashboard", response_model=WatchDashboard)
def dashboard(request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    f = followed_slugs(c, user.id)
    ups = [r for r in visible_updates(c) if f & set(r["matched_supplement_slugs"])]
    ups.sort(key=lambda r: r["created_at"], reverse=True)
    ups.sort(key=lambda r: CT_PRIORITY.get(r["change_type"], 9))
    al = [a for a in c.store.find("regulatory_safety_alerts", {"status": "active"}, order_by="published_date", desc=True, limit=500) if f & set(a.get("matched_supplement_slugs") or [])]
    al.sort(key=lambda a: CONF_RANK.get(a["match_confidence"], 9))
    vers = [v for v in c.store.find("evidence_assessment_versions", {"status": "published"}, order_by="approved_at", desc=True, limit=500) if v["supplement_slug"] in f and v.get("approved_at")]
    last = c.store.find("research_ingestion_runs", {"status": "succeeded"}, order_by="finished_at", desc=True, limit=1)
    return WatchDashboard(
        followed_count=len(c.store.find("evidence_watch_subscriptions", {"user_id": user.id, "deleted_at": None})), latest_updates=[update_view(r) for r in ups[:10]],
        active_alerts=[alert_view(a) for a in al[:10]], assessment_changes=[version_view(v) for v in vers[:10]], last_checked_at=last[0]["finished_at"] if last else None,
        unread_notifications=c.store.count("notifications", {"user_id": user.id, "in_app": True, "read_at": None, "deleted_at": None}), sources=c.ingestion.source_statuses())


# ---------------- notifications ----------------
def _n_view(r: Row) -> Notification:
    return Notification(id=r["id"], category=r["category"], title=r["title"], body=r["body"], deep_link=r["deep_link"], read_at=r.get("read_at"), created_at=r["created_at"])


@router.get("/notifications/unread-count")
def unread_count(request: Request, user: CurrentUser = Depends(get_user)):
    return {"count": C(request).store.count("notifications", {"user_id": user.id, "in_app": True, "read_at": None, "deleted_at": None})}


@router.get("/notifications/preferences", response_model=WatchNotificationPreferences)
def get_prefs(request: Request, user: CurrentUser = Depends(get_user)):
    return C(request).notifier.get_prefs(user.id)


@router.put("/notifications/preferences", response_model=WatchNotificationPreferences)
def put_prefs(body: WatchNotificationPreferences, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    _rl(c, user)
    return c.notifier.put_prefs(user.id, body)


@router.get("/notifications", response_model=Paginated[Notification])
def list_notifications(request: Request, unread: bool = False, cursor: Optional[str] = None, user: CurrentUser = Depends(get_user)):
    c = C(request)
    flt = {"user_id": user.id, "in_app": True, "deleted_at": None}
    if unread:
        flt["read_at"] = None
    rows, nxt = c.store.page("notifications", flt, cursor, 20)
    return Paginated[Notification](items=[_n_view(r) for r in rows], next_cursor=nxt)


@router.post("/notifications/read-all", status_code=204)
def read_all(request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    _rl(c, user)
    for n in c.store.find("notifications", {"user_id": user.id, "read_at": None, "deleted_at": None}, limit=2000):
        c.store.update("notifications", n["id"], {"read_at": now_iso()})
    return Response(status_code=204)


@router.post("/notifications/{nid}/read", status_code=204)
def read_one(nid: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    n = c.store.get("notifications", nid)
    if not n or n["user_id"] != user.id or n.get("deleted_at"):
        raise ApiError(404, "not_found", "Notification not found.")
    if not n.get("read_at"):
        c.store.update("notifications", nid, {"read_at": now_iso()})
    return Response(status_code=204)


@router.post("/notifications/push-tokens", status_code=204)
def register_token(body: PushTokenRequest, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    _rl(c, user)
    if not _EXPO.match(body.token):
        raise ApiError(422, "validation_error", "Not a valid Expo push token.")
    ex = c.store.find_one("push_tokens", {"token": body.token})
    if ex:
        c.store.update("push_tokens", ex["id"], {"user_id": user.id, "platform": body.platform, "disabled_at": None, "last_used_at": now_iso()})
    else:
        c.store.insert("push_tokens", {"id": new_id(), "user_id": user.id, "token": body.token, "platform": body.platform, "last_used_at": now_iso(), "disabled_at": None})
    return Response(status_code=204)


@router.delete("/notifications/push-tokens/{token}", status_code=204)
def delete_token(token: str, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    n = c.store.delete("push_tokens", {"token": token, "user_id": user.id})
    if not n:
        raise ApiError(404, "not_found", "Token not found.")
    return Response(status_code=204)


# ---------------- community follow-ups ----------------
@router.post("/community/experiences/{eid}/follow-ups", status_code=201, response_model=ExperienceRevision)
def follow_up(eid: str, body: ExperienceFollowUpInput, request: Request, user: CurrentUser = Depends(get_user)):
    c = C(request)
    return create_followup(CommunityService(c), user, eid, body, c.notifier)


@router.get("/community/experiences/{eid}/revisions", response_model=List[ExperienceRevision])
def revisions(eid: str, request: Request, user: Optional[CurrentUser] = Depends(optional_user)):
    return list_revisions(CommunityService(C(request)), user, eid)
