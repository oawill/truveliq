"""Job runner interface. The in-process implementation can be swapped for a real queue (Celery/RQ/SQS/
Supabase queues) by implementing JobRunner.enqueue and calling Pipeline.run(analysis_id) in a worker."""
from __future__ import annotations

import asyncio
import concurrent.futures
import logging
from abc import ABC, abstractmethod
from typing import Awaitable, Callable, List, Optional

log = logging.getLogger("truveliq")


class JobRunner(ABC):
    @abstractmethod
    def enqueue(self, analysis_id: str) -> None: ...

    async def start(self) -> None:  # lifecycle hooks
        return None

    async def stop(self) -> None:
        return None

    async def wait_idle(self, timeout: float = 30.0) -> None:
        return None


class InProcessJobRunner(JobRunner):
    """Runs pipeline coroutines on the server's event loop; safe to call from sync (threadpool) handlers."""

    def __init__(self, handler: Callable[[str], Awaitable[None]], concurrency: int = 3):
        self.handler = handler
        self.concurrency = concurrency
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._sem: Optional[asyncio.Semaphore] = None
        self._futures: List[concurrent.futures.Future] = []

    async def start(self) -> None:
        self._loop = asyncio.get_running_loop()
        self._sem = asyncio.Semaphore(self.concurrency)

    async def stop(self) -> None:
        for f in list(self._futures):
            f.cancel()

    async def _run(self, analysis_id: str) -> None:
        assert self._sem is not None
        async with self._sem:
            await self.handler(analysis_id)

    def enqueue(self, analysis_id: str) -> None:
        if self._loop is None:
            raise RuntimeError("JobRunner not started")
        fut = asyncio.run_coroutine_threadsafe(self._run(analysis_id), self._loop)
        self._futures.append(fut)
        self._futures = [f for f in self._futures if not f.done()]

    async def wait_idle(self, timeout: float = 30.0) -> None:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while any(not f.done() for f in self._futures) and loop.time() < deadline:
            await asyncio.sleep(0.05)


class InlineJobRunner(JobRunner):
    """For serverless hosts: enqueue() returns only after the job has finished. Call it from sync
    (threadpool) handlers; the coroutine still runs on the server's event loop."""

    def __init__(self, handler: Callable[[str], Awaitable[None]], timeout: float = 280.0):
        self.handler = handler
        self.timeout = timeout  # below the host's request limit, so the failure can be recorded
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    async def start(self) -> None:
        self._loop = asyncio.get_running_loop()

    async def _run(self, analysis_id: str) -> None:
        await asyncio.wait_for(self.handler(analysis_id), self.timeout)

    def enqueue(self, analysis_id: str) -> None:
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            pass
        else:
            raise RuntimeError("InlineJobRunner.enqueue must not be called on the event loop")
        try:
            if self._loop is not None and self._loop.is_running():
                asyncio.run_coroutine_threadsafe(self._run(analysis_id), self._loop).result()
            else:
                asyncio.run(self._run(analysis_id))
        except (asyncio.TimeoutError, concurrent.futures.TimeoutError):
            log.warning("analysis %s exceeded the inline job time limit", analysis_id)
        except Exception:
            log.exception("analysis %s failed", analysis_id)
