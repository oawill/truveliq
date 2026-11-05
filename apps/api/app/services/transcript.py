"""Transcript parsing: plain text, `[mm:ss]` / `mm:ss` markers, SRT, WebVTT. Preserves timestamps."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import List, Optional

_TS = r"(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?"
_CUE = re.compile(rf"^\s*{_TS}\s*-->\s*{_TS}")
_LEAD = re.compile(rf"^\s*[\[(]?{_TS}[\])]?\s*(?:[-–—:|]\s*)?(.*)$")
_ONLY = re.compile(rf"^\s*[\[(]?{_TS}[\])]?\s*$")


@dataclass
class Segment:
    start: Optional[float]
    text: str


@dataclass
class ParsedTranscript:
    segments: List[Segment] = field(default_factory=list)
    has_timestamps: bool = False

    @property
    def plain_text(self) -> str:
        return " ".join(s.text for s in self.segments).strip()

    @property
    def marked_text(self) -> str:
        """Text for the LLM with [mm:ss] markers where known."""
        out = []
        for s in self.segments:
            out.append(f"[{fmt_ts(s.start)}] {s.text}" if s.start is not None else s.text)
        return "\n".join(out)

    def to_json(self) -> List[dict]:
        return [{"start": s.start, "text": s.text} for s in self.segments]


def _secs(h: Optional[str], m: str, s: str, ms: Optional[str]) -> float:
    t = int(h or 0) * 3600 + int(m) * 60 + int(s)
    if ms:
        t += int(ms.ljust(3, "0")[:3]) / 1000.0
    return float(t)


def fmt_ts(sec: Optional[float]) -> str:
    if sec is None:
        return ""
    sec = int(sec)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m:02d}:{s:02d}"


def parse_transcript(raw: str) -> ParsedTranscript:
    text = (raw or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return ParsedTranscript()
    lines = text.split("\n")

    # --- SRT / VTT: cue lines with "-->" ---
    if any(_CUE.match(l) for l in lines):
        segs: List[Segment] = []
        cur_start: Optional[float] = None
        buf: List[str] = []

        def flush() -> None:
            nonlocal buf, cur_start
            if cur_start is not None and buf:
                segs.append(Segment(cur_start, re.sub(r"<[^>]+>", "", " ".join(buf)).strip()))
            buf, cur_start = [], None

        for l in lines:
            m = _CUE.match(l)
            if m:
                flush()
                cur_start = _secs(*m.groups()[:4])
                continue
            ls = l.strip()
            if not ls:
                flush()
            elif cur_start is None:
                continue  # WEBVTT header, cue ids, NOTE blocks
            else:
                buf.append(ls)
        flush()
        segs = [s for s in segs if s.text]
        return ParsedTranscript(segs, True)

    # --- inline / own-line timestamps ---
    ts_lines = sum(1 for l in lines if _LEAD.match(l) and (_LEAD.match(l).group(5) or _ONLY.match(l)))
    if ts_lines >= 2:
        segs = []
        pending: Optional[float] = None
        for l in lines:
            if not l.strip():
                continue
            mo = _ONLY.match(l)
            if mo:
                pending = _secs(*mo.groups()[:4])
                continue
            m = _LEAD.match(l)
            if m and m.group(5):
                segs.append(Segment(_secs(*m.groups()[:4]), m.group(5).strip()))
                pending = None
            else:
                segs.append(Segment(pending, l.strip()))
                pending = None
        return ParsedTranscript(segs, True)

    # --- plain text ---
    plain = [l.strip() for l in lines if l.strip()]
    return ParsedTranscript([Segment(None, l) for l in plain], False)


def max_timestamp(p: ParsedTranscript) -> Optional[float]:
    vals = [s.start for s in p.segments if s.start is not None]
    return max(vals) if vals else None
