"""Scheduled jobs (called by /internal/cron/{job}, the admin endpoint and the optional in-process scheduler)."""
from __future__ import annotations

from typing import Any, Dict

from ..errors import ApiError
from . import alerts

JOBS = ("ingest", "match", "digest-daily", "digest-weekly", "deliver", "expire-alerts")


async def run_job(c, job: str) -> Dict[str, Any]:
    if job == "ingest":
        runs = await c.ingestion.run_all("cron")
        return {"runs": [{"source": r["source"], "status": r["status"], "items_new": r.get("items_new"), "error": r.get("error")} for r in runs]}
    if job == "match":
        proc = c.engine.process_updates()
        appraisal = await c.engine.appraise()
        gen = c.notifier.generate()
        return {"matching": proc, "appraisal": appraisal, "notifications": gen}
    if job == "digest-daily":
        return await c.notifier.digest("daily")
    if job == "digest-weekly":
        return await c.notifier.digest("weekly")
    if job == "deliver":
        return await c.notifier.deliver()
    if job == "expire-alerts":
        return {"expired": alerts.expire_alerts(c.store, c.settings.alert_active_days)}
    raise ApiError(404, "not_found", f"Unknown job '{job}'.")
