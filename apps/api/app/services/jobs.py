"""Job runner interface. The in-process implementation can be swapped for a real queue (Celery/RQ/SQS/
Supabase queues) by implementing JobRunner.enqueue and calling Pipeline.run(analysis_id) in a worker."""
from __future__ import annotations

import asyncio
import concurrent.futures
from abc import ABC, abstractmethod
from typing import Awaitable, Callable, List, Optional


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
