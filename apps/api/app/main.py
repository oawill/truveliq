from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import __version__
from .config import Settings
from .container import Container, build_container
from .errors import error_body, install_error_handlers
from .routers import admin, analyses, checks, community, community_admin, cron, evidence, me, public, watch, watch_admin
from .services.community.seeding import seed_directory

log = logging.getLogger("truveliq")


def create_app(settings: Optional[Settings] = None, container: Optional[Container] = None) -> FastAPI:
    settings = settings or (container.settings if container else Settings.from_env())
    for w in settings.validate_for_startup():
        log.warning(w)
    c = container or build_container(settings)

    if c.store.kind in ("sqlite", "memory"):
        seed_directory(c.store)  # directory names only; no claims/stats/citations

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        await c.runner.start()
        _recover(c)
        sched = None
        if settings.scheduler_enabled:
            from .watch.scheduler import Scheduler
            sched = Scheduler(c)
            sched.start()
        yield
        if sched:
            sched.stop()
        await c.runner.stop()

    app = FastAPI(title="Truveliq API", version=__version__, lifespan=lifespan,
                  description="Truveliq: AI-Powered Health Claim Verification & Evidence Intelligence. Question the Claim. Trust the Evidence. "
                              "Educational fact-checking, not medical advice. Operated by Cicerah Technologies Limited.")
    app.state.c = c
    install_error_handlers(app)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=False,
                       allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        cl = request.headers.get("content-length")
        if cl and cl.isdigit() and int(cl) > settings.max_body_bytes:
            return JSONResponse(error_body("payload_too_large", "Request body too large."), status_code=413)
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Cache-Control", "no-store")
        return resp

    for r in (public.router, analyses.router, checks.router, me.router, evidence.router, admin.router, community.router, community_admin.router, watch.router, watch_admin.router, cron.router):
        app.include_router(r, prefix="/api/v1")
        app.include_router(r, prefix="/v1", include_in_schema=False)  # legacy alias
    app.include_router(cron.router)  # bare /internal/cron/{job}
    return app


def _recover(c: Container) -> None:
    """Re-enqueue jobs interrupted by a restart."""
    if c.settings.inline_jobs:
        return  # re-running jobs during startup would block the event loop; stale jobs are failed on read
    try:
        for st in ("queued", "ingesting", "extracting", "retrieving", "evaluating"):
            for a in c.store.find("analysis_jobs", {"status": st}, limit=100):
                c.runner.enqueue(a["id"])
    except Exception:
        log.exception("job recovery failed")


def get_app() -> FastAPI:
    return create_app()
