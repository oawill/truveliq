"""Optional in-process scheduler for local use (SCHEDULER_ENABLED=true). In production prefer an external cron calling /internal/cron/{job}."""
from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Dict, Optional

from .jobs import run_job

log = logging.getLogger("truveliq.scheduler")
EVERY = {"ingest": 6 * 3600, "match": 900, "deliver": 300, "expire-alerts": 24 * 3600}


class Scheduler:
    def __init__(self, c):
        self.c = c
        self.last: Dict[str, float] = {}
        self.last_date: Dict[str, str] = {}
        self.task: Optional[asyncio.Task] = None

    async def tick(self, now: Optional[datetime] = None, mono: Optional[float] = None) -> list:
        now = now or datetime.now(timezone.utc)
        mono = mono if mono is not None else asyncio.get_running_loop().time()
        due = [j for j, every in EVERY.items() if mono - self.last.get(j, -1e12) >= every]
        if now.hour == 8:
            if self.last_date.get("digest-daily") != now.date().isoformat():
                due.append("digest-daily")
            if now.weekday() == 0 and self.last_date.get("digest-weekly") != now.date().isoformat():
                due.append("digest-weekly")
        ran = []
        for j in due:
            try:
                await run_job(self.c, j)
            except Exception:
                log.exception("scheduled job %s failed", j)
            self.last[j] = mono
            if j.startswith("digest"):
                self.last_date[j] = now.date().isoformat()
            ran.append(j)
        return ran

    async def loop(self) -> None:
        while True:
            await self.tick()
            await asyncio.sleep(60)

    def start(self) -> None:
        self.task = asyncio.get_running_loop().create_task(self.loop())

    def stop(self) -> None:
        if self.task:
            self.task.cancel()
