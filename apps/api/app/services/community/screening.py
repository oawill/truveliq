"""Screening and anti-fraud for community experiences. Deterministic (no LLM), conservative:
REJECT outright dangerous advice about prescribed medication; FLAG everything else suspicious for human review."""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set

from ..safety import _CURE

MEDS = (r"(?:meds|medications?|medicines?|prescriptions?|prescribed|insulin|pills|chemo\w*|statins?|antidepressants?|antibiotics?|"
        r"blood[- ]pressure (?:pills|meds|medication)|inhalers?|anticoagulants?|blood thinners?|antipsychotics?|steroids?)")
_DANGER = [
    re.compile(rf"\b(?:stop|quit|ditch|skip|discontinue|cease|come off|wean off|give up)\b[^.!?]{{0,40}}\b{MEDS}\b", re.I),
    re.compile(rf"\b(?:throw away|toss|bin|flush|get rid of)\b[^.!?]{{0,30}}\b{MEDS}\b", re.I),
    re.compile(rf"\b(?:don'?t|do not|never|avoid|no need (?:for|to take))\b[^.!?]{{0,20}}\b(?:take|use|need|trust|bother with)\b[^.!?]{{0,30}}\b{MEDS}\b", re.I),
    re.compile(rf"\b(?:instead of|rather than|replaces?|replacing)\b[^.!?]{{0,30}}\b{MEDS}\b", re.I),
    re.compile(rf"\b{MEDS}\b[^.!?]{{0,25}}\b(?:are|is) (?:not needed|unnecessary|poison|a scam|useless|dangerous)\b", re.I),
]
_NEG_STOP = re.compile(r"\b(?:don'?t|do not|never|should not|shouldn'?t|not)\s+(?:ever\s+)?(?:stop|quit|skip|discontinue|come off)\b", re.I)
_SAFE_CTX = re.compile(r"\b(?:talk|speak|consult|ask|check)\w*\s+(?:to|with)\s+(?:your|a|an)\s+(?:doctor|clinician|pharmacist|physician)\b", re.I)
_FIRST = re.compile(r"\b(?:i|i'm|i've|i'd|my|me|mine)\b", re.I)
_SECOND = re.compile(r"\b(?:you|your|yours|everyone|people|anyone)\b|^\s*(?:stop|quit|ditch|skip|throw|don'?t|never)\b", re.I)

_URL = re.compile(r"(?:https?://|www\.)\S+|\b[a-z0-9-]{2,}\.(?:com|net|org|io|co|shop|store|link|ly|me|biz|info)\b(?:/\S*)?", re.I)
_PROMO = re.compile(r"\b(?:promo|coupon|discount|referral|affiliate|ambassador)\s*(?:code|link)\b|\buse (?:my )?code\b|\bcode\s*:?\s*[A-Z0-9]{4,}\b|"
                    r"\b(?:link in (?:bio|comments)|dm me|whatsapp me|order (?:now|here)|buy (?:now|here))\b", re.I)
_SPONSOR = re.compile(r"#ad\b|#sponsored|\bsponsored\b|\bgifted\b|\bpaid partnership\b|\bpartner(?:ed|ing)? with\b|\bbrand ambassador\b|"
                      r"\b(?:received|got|sent)\b[^.!?]{0,20}\b(?:free|for free|complimentary)\b|\bin exchange for\b|\bcommission\b", re.I)
_ATTACK = re.compile(r"\b(?:idiots?|stupid|morons?|scammers?|shills?|liars?|quacks?|frauds?|dumb|scum|trash|losers?|clowns?|you people)\b", re.I)
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE = re.compile(r"(?<!\d)(?:\+?\d[\s().-]?){9,15}(?!\d)")
_ADDRESS = re.compile(r"\b\d{1,5}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,3}\s+(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|boulevard|blvd|close|crescent|way)\b", re.I)
_FULLNAME = re.compile(r"\b(?:Dr|Mr|Mrs|Ms|Prof)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+|\bmy name is\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+", re.I)
_PERSONAL_STOP = re.compile(rf"\bI\b[^.!?]{{0,20}}\b(?:stopped|quit|skipped|dropped|came off|am off|went off)\b[^.!?]{{0,40}}\b{MEDS}\b", re.I)


@dataclass
class Screening:
    rejected: bool = False
    reject_reason: Optional[str] = None
    flags: List[str] = field(default_factory=list)

    def add(self, f: str) -> None:
        if f not in self.flags:
            self.flags.append(f)


def sentences(text: str) -> List[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text or "") if s.strip()]


def is_dangerous_advice(text: str) -> bool:
    """Advice directed at others to stop/avoid/replace prescribed medication. First-person reports are flagged, not rejected."""
    for s in sentences(text):
        if not any(rx.search(s) for rx in _DANGER):
            continue
        if _NEG_STOP.search(s) and not re.search(r"\b(?:don'?t|do not|never)\b[^.!?]{0,20}\b(?:take|use|need)\b", s, re.I):
            continue  # "don't stop your medication"
        if _SAFE_CTX.search(s) and not re.search(r"\b(?:instead of|rather than|replace)", s, re.I) and _NEG_STOP.search(s):
            continue
        if _FIRST.search(s) and not _SECOND.search(s):
            continue  # personal report -> flagged elsewhere
        return True
    return False


def normalize(text: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", (text or "").lower()).split())


def text_hash(*parts: Optional[str]) -> str:
    return hashlib.sha256(normalize(" ".join(p or "" for p in parts)).encode()).hexdigest()


def shingles(text: str) -> Set[str]:
    t = normalize(text).split()
    return {" ".join(t[i : i + 3]) for i in range(max(1, len(t) - 2))}


def near_duplicate(a: str, b: str, threshold: float = 0.85) -> bool:
    sa, sb = shingles(a), shingles(b)
    if not sa or not sb:
        return False
    return len(sa & sb) / len(sa | sb) >= threshold


def screen(fields: Dict[str, Optional[str]], disclosure_type: str, account_age_hours: float, new_account_hold_hours: float,
           supplement_known: bool) -> Screening:
    """`fields` are all user-written strings (never trusted)."""
    res = Screening()
    blob = "\n".join(v for v in fields.values() if v)
    if is_dangerous_advice(blob):
        res.rejected = True
        res.reject_reason = ("This text appears to advise stopping, avoiding or replacing prescribed medication. Truveliq cannot publish that. "
                             "Please describe only your own experience, and encourage readers to talk to their clinician about any medication.")
        return res
    if _PERSONAL_STOP.search(blob):
        res.add("mentions stopping prescribed medication (personal report; needs human review)")
    if _CURE.search(blob) or re.search(r"\b(?:cured|cure[sd]? my|healed my|reversed my)\b", blob, re.I):
        res.add("possible cure claim")
    if _URL.search(blob):
        res.add("contains a link or web address")
    if _PROMO.search(blob):
        res.add("contains a promo/affiliate-style code or call to action")
    if disclosure_type == "none" and _SPONSOR.search(blob):
        res.add("possible undisclosed sponsorship or incentive")
    if _ATTACK.search(blob):
        res.add("possible personal attack or abusive language")
    if _EMAIL.search(blob):
        res.add("apparent email address (private information)")
    if any(len(re.sub(r"\D", "", m.group(0))) >= 9 for m in _PHONE.finditer(blob)):
        res.add("apparent phone number (private information)")
    if _ADDRESS.search(blob):
        res.add("apparent street address (private information)")
    if _FULLNAME.search(blob):
        res.add("apparent full name (private information)")
    letters = [c for c in blob if c.isalpha()]
    if len(letters) > 30 and sum(c.isupper() for c in letters) / len(letters) > 0.6:
        res.add("suspicious formatting (mostly capitals)")
    if re.search(r"(.)\1{7,}", blob) or blob.count("!") > 8:
        res.add("suspicious formatting (repeated characters or punctuation)")
    toks = normalize(blob).split()
    if len(toks) >= 12 and len(set(toks)) / len(toks) < 0.35:
        res.add("suspicious repetitive text")
    if not supplement_known:
        res.add("supplement is not in the directory yet")
    if new_account_hold_hours > 0 and account_age_hours < new_account_hold_hours:
        res.add("new account: first posts are held for review")
    return res
