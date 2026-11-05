"""Experience follow-ups: append-only revisions. Revision 0 = snapshot of the original, preserved forever (until the author deletes the post)."""
from __future__ import annotations

from typing import List, Optional

from ...auth import CurrentUser
from ...errors import ApiError
from ...store.base import Row, Store, new_id, now_iso
from ...watch_models import REVISION_NOTICE, SIDE_EFFECT_POINTER, ExperienceFollowUpInput, ExperienceRevision
from . import screening
from .service import CommunityService, _age_hours


def to_model(r: Row) -> ExperienceRevision:
    notice = REVISION_NOTICE + (SIDE_EFFECT_POINTER if r.get("new_side_effects") else "")
    return ExperienceRevision(id=r["id"], experience_id=r["experience_id"], revision_no=r["revision_no"], duration=r.get("duration"),
                              reported_changes=r.get("reported_changes"), new_side_effects=r.get("new_side_effects"), stopped_using=r.get("stopped_using"),
                              comments=r.get("comments"), created_at=r["created_at"], notice=notice)


def ensure_revision0(store: Store, exp: Row) -> Row:
    r = store.find_one("community_experience_revisions", {"experience_id": exp["id"], "revision_no": 0})
    if r:
        return r
    return store.insert("community_experience_revisions", {
        "id": new_id(), "experience_id": exp["id"], "author_id": exp["author_id"], "revision_no": 0, "duration": exp.get("duration"),
        "reported_changes": exp.get("description"), "new_side_effects": exp.get("side_effects"), "stopped_using": None, "comments": None,
        "status": "published" if exp.get("status") == "published" else "pending_review", "screening_flags": [],
        "snapshot": {"outcome": exp.get("outcome"), "reason_for_use": exp.get("reason_for_use"), "dosage": exp.get("dosage"), "frequency": exp.get("frequency"),
                     "other_changes": exp.get("other_changes"), "supplement_slug": exp.get("supplement_slug")}, "retain_until": None, "deleted_at": None})


def scrub_revisions(store: Store, eid: str) -> None:
    for r in store.find("community_experience_revisions", {"experience_id": eid}):
        store.update("community_experience_revisions", r["id"], {"reported_changes": None, "new_side_effects": None, "comments": None, "snapshot": None,
                                                                 "stopped_using": None, "deleted_at": now_iso(), "status": "pending_review"})


def create_followup(svc: CommunityService, user: CurrentUser, eid: str, body: ExperienceFollowUpInput, notifier) -> ExperienceRevision:
    c, store = svc.c, svc.store
    exp = svc.owned(user, eid)
    if exp["status"] == "removed":
        raise ApiError(403, "forbidden", "This experience was removed by moderators; follow-ups are not available.")
    if not any([body.reported_changes, body.new_side_effects, body.comments, body.duration, body.stopped_using is not None]):
        raise ApiError(422, "validation_error", "Add at least one detail to your follow-up.")
    c.limiter.check("fu:u:" + user.id, 20)
    ensure_revision0(store, exp)
    d = store.find_one("experience_disclosures", {"experience_id": eid}) or {}
    res = screening.screen({"reported_changes": body.reported_changes, "new_side_effects": body.new_side_effects, "comments": body.comments},
                           d.get("type") or "none", _age_hours(user), c.settings.new_account_hold_hours, True)
    if res.rejected:
        raise ApiError(422, "dangerous_advice", res.reject_reason or "This content cannot be published.")
    no = 1 + max(r["revision_no"] for r in store.find("community_experience_revisions", {"experience_id": eid}))
    rev = store.insert("community_experience_revisions", {
        "id": new_id(), "experience_id": eid, "author_id": user.id, "revision_no": no, "duration": body.duration, "reported_changes": body.reported_changes,
        "new_side_effects": body.new_side_effects, "stopped_using": body.stopped_using, "comments": body.comments,
        "status": "pending_review" if res.flags else "published", "screening_flags": res.flags, "snapshot": None, "retain_until": None, "deleted_at": None})
    held = " It is being held for a quick review before it can appear publicly." if res.flags else ""
    notifier.emit(user.id, "community_follow_up", "Your follow-up was saved", "Your original post is unchanged and your follow-up was added to its history." + held
                  + (" You mentioned new side effects: see the adverse-event guidance for how to report them to an official body." if body.new_side_effects else ""),
                  "experience", eid, f"followup:{rev['id']}")
    return to_model(rev)


def list_revisions(svc: CommunityService, user: Optional[CurrentUser], eid: str) -> List[ExperienceRevision]:
    store = svc.store
    exp = store.get("supplement_experiences", eid)
    if not exp or exp.get("deleted_at"):
        raise ApiError(404, "not_found", "Experience not found.")
    owner = bool(user and user.id == exp["author_id"])
    if not owner and exp["status"] != "published":
        raise ApiError(404, "not_found", "Experience not found.")
    ensure_revision0(store, exp)
    revs = sorted(store.find("community_experience_revisions", {"experience_id": eid}), key=lambda r: r["revision_no"])
    if not owner:
        revs = [r for r in revs if r["status"] == "published" or r["revision_no"] == 0]  # rev 0 follows the parent post's visibility
    return [to_model(r) for r in revs]
