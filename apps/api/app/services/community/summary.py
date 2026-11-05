"""Community summary: computed ONLY from real stored published experiences. No rankings, no scoring."""
from __future__ import annotations

from typing import Iterable

from ...community_models import COMMUNITY_CAVEAT, DURATIONS, SMALL_SAMPLE_THRESHOLD, CommunitySummary
from ...store.base import Row

_NO_SIDE = {"", "none", "no", "nil", "n/a", "na", "nothing", "no side effects", "none noticed"}


def has_side_effects(text) -> bool:
    return (text or "").strip().lower().rstrip(".!") not in _NO_SIDE


def community_summary(published: Iterable[Row]) -> CommunitySummary:
    s = CommunitySummary(by_duration={d: 0 for d in DURATIONS})
    for r in published:
        s.total += 1
        o = r.get("outcome")
        if o in ("improved", "no_change", "worsened", "unsure"):
            setattr(s, o, getattr(s, o) + 1)
        if has_side_effects(r.get("side_effects")):
            s.with_side_effects += 1
        if r.get("duration") in s.by_duration:
            s.by_duration[r["duration"]] += 1
    s.small_sample = s.total < SMALL_SAMPLE_THRESHOLD
    s.caveat = COMMUNITY_CAVEAT
    return s
