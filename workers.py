"""workers.py - fan-out scheduler, autoscaled worker pool, rate limiting and partition routing.

Parallel techniques used here (and where):

* Task parallelism      - one task per source is pushed on an ``asyncio.Queue``; N worker
                          coroutines pull and fetch different sources at the same time.
* Autoscaling           - a supervisor samples the queue depth and moves the pool between the
                          tiers from the course slides: 2 / 5 / 20 / 50 workers (100 cap + alert).
                          Scale-up is immediate, scale-down needs ``hysteresis`` consecutive low
                          readings (prevents flapping) and workers retire *between* tasks.
* Rate limiting         - fetches are throttled per publisher host (partition by source).
* Data parallelism      - new articles are routed by ``hash(article_id) mod 8`` into 8 partition
                          buffers, flushed as batches (size- or age-triggered) to the process pool.
* Pipeline parallelism  - analysis of early batches runs while later sources are still being fetched.
* Stream + batch        - urgent security items skip the batch buffers and use a dedicated
                          low-latency lane.
* Reliability           - every task lives in the SQLite ledger; failures retry with exponential
                          back-off, duplicate deliveries are blocked by idempotency keys, and
                          anything left over from a crash is re-queued on the next start.
"""

from __future__ import annotations

import asyncio
import time
import zlib
from collections import Counter
from dataclasses import dataclass
from typing import Optional

from ai_pipeline import AIPipeline, is_urgent_text
from collector import NUM_PARTITIONS, FeedClient, Source, TransientFetchError, normalize
from metrics import Metrics

MAX_ATTEMPTS = 4


# =============================================================================
# Autoscaling policy
# =============================================================================
@dataclass(frozen=True)
class ScalingPolicy:
    """Queue-depth tiers -> worker counts. ``thresholds[i]`` is the largest depth that still
    maps to ``workers[i]``; anything above the last threshold gets ``cap`` plus an alert."""
    name: str
    thresholds: tuple
    workers: tuple = (2, 5, 20, 50)
    cap: int = 100

    def target(self, depth: int) -> tuple:
        """Return (workers, tier_index). tier_index == len(workers) means 'cap + alert'."""
        for idx, limit in enumerate(self.thresholds):
            if depth <= limit:
                return self.workers[idx], idx
        return self.cap, len(self.workers)

    def describe(self) -> str:
        parts, prev = [], 0
        for limit, w in zip(self.thresholds, self.workers):
            parts.append(f"{prev}-{limit}→{w}")
            prev = limit + 1
        parts.append(f">{self.thresholds[-1]}→{self.cap}+alert")
        return "  ".join(parts)


SCALING_PROFILES = {
    # Exactly the policy from the slides ("Dynamic Autoscaling Policy").
    "production": ScalingPolicy("production", (100, 1_000, 5_000, 20_000)),
    # Same shape, scaled down so a 90-source demo walks through every tier.
    "demo": ScalingPolicy("demo", (8, 24, 50, 90)),
}


# =============================================================================
# Per-host rate limiter
# =============================================================================
class RateLimiter:
    """Allows at most one request per ``interval`` seconds to each host.

    A request *reserves* its time slot with no ``await`` between reading and updating the
    schedule, which makes the reservation atomic on a single event loop (no lock needed)."""

    def __init__(self, limits: dict, default: float, metrics: Metrics, speed: float = 1.0) -> None:
        self.limits, self.default, self.metrics, self.speed = limits, default, metrics, max(speed, 0.01)
        self._next: dict = {}

    async def acquire(self, host: str) -> None:
        loop = asyncio.get_running_loop()
        now = loop.time()
        interval = self.limits.get(host, self.default) / self.speed
        slot = max(now, self._next.get(host, 0.0))
        self._next[host] = slot + interval
        wait = slot - now
        if wait > 0.001:
            self.metrics.throttled_waits += 1
            self.metrics.throttle_seconds += wait
            await asyncio.sleep(wait)


# =============================================================================
# Partition router (data partitioning + batching)
# =============================================================================
class PartitionRouter:
    """Routes articles to 8 partition buffers (hash(article ID) mod 8) and emits batches.

    A buffer is flushed when it reaches ``batch_size`` (throughput) or when its oldest article
    has waited ``max_age`` seconds (latency bound). Urgent articles bypass the buffers."""

    def __init__(self, batch_q: asyncio.Queue, urgent_q: asyncio.Queue, metrics: Metrics,
                 batch_size: int = 32, partitions: int = NUM_PARTITIONS) -> None:
        self.batch_q, self.urgent_q, self.metrics = batch_q, urgent_q, metrics
        self.batch_size = batch_size
        self.buffers: list = [[] for _ in range(partitions)]
        self.first_seen = [0.0] * partitions

    def add(self, art: dict) -> None:
        now = time.monotonic()
        art["_t_in"] = now
        p = art["part_no"]
        self.metrics.partition_counts[p] += 1
        if is_urgent_text(f"{art['title']} {art['body']}"):
            self.metrics.urgent_routed += 1
            self.urgent_q.put_nowait({"partition": p, "articles": [art]})
            return
        buf = self.buffers[p]
        if not buf:
            self.first_seen[p] = now
        buf.append(art)
        if len(buf) >= self.batch_size:
            self.flush(p)

    def flush(self, p: int) -> None:
        if self.buffers[p]:
            self.batch_q.put_nowait({"partition": p, "articles": self.buffers[p]})
            self.buffers[p] = []

    def flush_stale(self, max_age: float) -> None:
        now = time.monotonic()
        for p, buf in enumerate(self.buffers):
            if buf and now - self.first_seen[p] >= max_age:
                self.flush(p)

    def flush_all(self) -> None:
        for p in range(len(self.buffers)):
            self.flush(p)


@dataclass
class Message:
    task_id: str
    source: str
    attempt: int = 0
    redelivery: bool = False          # duplicate delivery of an already-processed message


# =============================================================================
# Worker pool
# =============================================================================
class WorkerPool:
    def __init__(self, db, sources: list, client: FeedClient, pipeline: AIPipeline, metrics: Metrics,
                 policy: ScalingPolicy, limits: dict, default_limit: float, *, batch_size: int = 32,
                 analysis_consumers: int = 4, speed: float = 1.0, redelivery_pct: float = 0.08,
                 sample_interval: float = 0.12, hysteresis: int = 4, seed: int = 7) -> None:
        self.db, self.client, self.pipeline, self.metrics, self.policy = db, client, pipeline, metrics, policy
        self.sources = {s.name: s for s in sources}
        self.source_list = sources
        self.speed = max(speed, 0.01)
        self.redelivery_pct, self.sample_interval, self.hysteresis, self.seed = redelivery_pct, sample_interval, hysteresis, seed
        self.limiter = RateLimiter(limits, default_limit, metrics, speed)

        self.queue: asyncio.Queue = asyncio.Queue()               # fan-out task queue
        self._batch_q: asyncio.Queue = asyncio.Queue()            # partition batches
        self._urgent_q: asyncio.Queue = asyncio.Queue()           # streaming lane
        self.router = PartitionRouter(self._batch_q, self._urgent_q, metrics, batch_size)
        self._analysis_consumers = max(1, analysis_consumers)

        self._workers: list = []
        self._tasks: list = []
        self._alive = 0
        self._target = policy.workers[0]
        self._next_wid = 0
        self._outstanding = 0                                     # messages not yet terminal
        self._fetch_done = asyncio.Event()
        self._stop = asyncio.Event()
        self._retried: set = set()
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    # ------------------------------------------------------------------ public API
    async def run(self, cycle: Optional[str] = None) -> None:
        m = self.metrics
        self._loop = asyncio.get_running_loop()
        m.workers_target = self._target
        m.phase = "FAN-OUT"
        for _ in range(self._analysis_consumers):
            self._tasks.append(asyncio.create_task(self._consume(self._batch_q, "batch")))
        self._tasks.append(asyncio.create_task(self._consume(self._urgent_q, "stream")))
        for _ in range(self._target):                              # baseline workers
            self._spawn()
        self._tasks.append(asyncio.create_task(self._supervisor()))

        await self._recover()
        created = await self._fan_out(cycle or f"cycle-{int(time.time() * 1000)}")
        if created + m.tasks_recovered_from_db == 0:
            self._fetch_done.set()
        await self._fetch_done.wait()                              # every task is done / dead-lettered

        m.phase = "ANALYZE"
        self.router.flush_all()                                    # flush partial batches
        await self._batch_q.join()
        await self._urgent_q.join()
        m.phase = "DONE"

        self._stop.set()
        for t in self._tasks + self._workers:
            t.cancel()
        await asyncio.gather(*self._tasks, *self._workers, return_exceptions=True)

    # -------------------------------------------------------------------- scheduler
    async def _fan_out(self, cycle: str) -> int:
        """Create one task per source in the ledger, then push them on the queue."""
        db, m = self.db, self.metrics
        rows = [(f"{cycle}:{s.name}", s.name, cycle) for s in self.source_list]
        new_ids = await db.arun(db.register_tasks, rows)
        by_id = {tid: src for tid, src, _ in rows}
        for tid in new_ids:
            self._outstanding += 1
            self.queue.put_nowait(Message(tid, by_id[tid]))
        m.tasks_total += len(new_ids)
        m.log("info", f"fan-out: {len(new_ids)} source tasks queued")
        return len(new_ids)

    async def _recover(self) -> None:
        """Crash recovery: re-queue unfinished ledger tasks and re-batch un-analysed articles."""
        db, m = self.db, self.metrics
        for task in await db.arun(db.incomplete_tasks):
            self._outstanding += 1
            m.tasks_total += 1
            m.tasks_recovered_from_db += 1
            self.queue.put_nowait(Message(task["task_id"], task["source"], task["attempts"]))
        pending = await db.arun(db.pending_articles)
        if pending:
            rows = await db.arun(db.get_articles, [p["article_id"] for p in pending])
            for art in rows:
                self.router.add(art)
        if m.tasks_recovered_from_db or pending:
            m.log("info", f"recovery: {m.tasks_recovered_from_db} unfinished tasks, {len(pending)} un-analysed articles re-queued")

    # ------------------------------------------------------------------- autoscaler
    def _spawn(self) -> None:
        self._next_wid += 1
        self._alive += 1
        self.metrics.workers_live = self._alive
        self.metrics.workers_peak = max(self.metrics.workers_peak, self._alive)
        self._workers.append(asyncio.create_task(self._worker(self._next_wid)))

    def _apply_scale(self, new: int, tier: int, depth: int) -> None:
        m, old = self.metrics, self._target
        self._target, m.workers_target, m.scale_tier = new, new, tier
        m.scale_events.append((m.elapsed, old, new, depth, tier))
        m.log("scale", f"autoscale {'▲' if new > old else '▼'} {old} → {new} workers  (queue depth {depth})")
        if tier == len(self.policy.workers):
            m.log("alert", f"ALERT: backlog {depth} exceeds {self.policy.thresholds[-1]} - capped at {new} workers")
        while self._alive < new:
            self._spawn()

    async def _supervisor(self) -> None:
        m, streak = self.metrics, 0
        while not self._stop.is_set():
            # Backlog = tasks waiting + tasks in flight (+ retries on a back-off timer). Counting
            # in-flight work stops the pool from shrinking while slow tasks are still running.
            depth = self._outstanding
            m.queue_depth = depth
            m.peak_queue_depth = max(m.peak_queue_depth, depth)
            m.queue_history.append(depth)
            desired, tier = self.policy.target(depth)
            if desired > self._target:                              # scale up immediately
                self._apply_scale(desired, tier, depth)
                streak = 0
            elif desired < self._target:                            # scale down with hysteresis
                streak += 1
                if streak >= self.hysteresis:
                    self._apply_scale(desired, tier, depth)
                    streak = 0
            else:
                streak = 0
            self.router.flush_stale(max_age=0.6)
            m.worker_history.append((m.elapsed, self._alive, depth))
            await asyncio.sleep(self.sample_interval)

    # ----------------------------------------------------------------- fetch workers
    async def _worker(self, wid: int) -> None:
        m = self.metrics
        while not self._stop.is_set():
            if self._alive > self._target:                          # cooperative retirement
                self._alive -= 1
                m.workers_live = self._alive
                return
            try:
                msg = self.queue.get_nowait()
            except asyncio.QueueEmpty:
                await asyncio.sleep(0.02)
                continue
            m.workers_busy += 1
            try:
                await self._handle(msg)
            except Exception as exc:                                # never lose a task silently
                m.log("error", f"worker {wid}: unexpected {exc!r}")
                await self._on_failure(msg, f"unexpected: {exc!r}")
            finally:
                m.workers_busy -= 1

    async def _fetch_source(self, src: Source, msg: Message) -> list:
        raw: list = []
        for page in range(src.pages):
            await self.limiter.acquire(src.host)                    # per-publisher rate limit
            raw.extend(await self.client.fetch_page(src, page, msg.attempt))
        return raw

    async def _handle(self, msg: Message) -> None:
        m, db = self.metrics, self.db
        started = time.monotonic()
        if m.fetch_started is None:
            m.fetch_started = started
        src = self.sources.get(msg.source)
        if src is None:
            await db.arun(db.mark_task_dead, msg.task_id, "unknown source")
            m.tasks_dead += 1
            self._finish()
            return
        if not msg.redelivery:
            msg.attempt = await db.arun(db.mark_task_running, msg.task_id)

        try:
            raw = await self._fetch_source(src, msg)
        except TransientFetchError as exc:
            await self._on_failure(msg, str(exc))
            return

        # Validate URLs + strip noise (CPU-light work done inline by the fetcher).
        articles = []
        for item in raw:
            art, reason = normalize(src, item)
            if art is None:
                if not msg.redelivery:
                    m.invalid[reason] += 1
            else:
                articles.append(art)
        if not msg.redelivery:
            m.raw_items += len(raw)

        # Atomic, idempotent ingest: returns None when this message was already applied.
        result = await db.arun(db.ingest_batch, f"fetch:{msg.task_id}", articles)
        if result is None:
            m.redeliveries_blocked += 1
        else:
            m.articles_new += len(result.new_ids)
            m.dup_blocked += result.duplicates
            fresh = set(result.new_ids)
            for art in articles:
                if art["article_id"] in fresh:
                    self.router.add(art)

        m.fetch_task_seconds += time.monotonic() - started
        m.fetch_finished = time.monotonic()
        if msg.redelivery:
            self._finish()
            return
        await db.arun(db.mark_task_done, msg.task_id)
        m.tasks_done += 1
        if msg.task_id in self._retried:
            m.tasks_recovered_ok += 1
        if (zlib.crc32(f"{self.seed}|redeliver|{msg.task_id}".encode()) % 1000) / 1000.0 < self.redelivery_pct:
            m.redeliveries += 1                                     # at-least-once delivery: same message again
            self._outstanding += 1
            self.queue.put_nowait(Message(msg.task_id, msg.source, msg.attempt, redelivery=True))
        self._finish()

    async def _on_failure(self, msg: Message, error: str) -> None:
        m, db = self.metrics, self.db
        if msg.redelivery:
            self._finish()
            return
        if msg.task_id not in self._retried:
            self._retried.add(msg.task_id)
            m.tasks_needed_retry += 1
        if msg.attempt >= MAX_ATTEMPTS:
            await db.arun(db.mark_task_dead, msg.task_id, error)
            m.tasks_dead += 1
            m.log("error", f"dead-letter after {msg.attempt} attempts: {msg.source}")
            self._finish()
            return
        await db.arun(db.mark_task_retry, msg.task_id, error)
        m.tasks_retried += 1
        delay = min(0.15 * 2 ** (msg.attempt - 1), 1.5) / self.speed
        m.log("retry", f"{error[:52]} → retry in {delay * 1000:.0f} ms")
        # The message stays "outstanding" while the back-off timer runs, so it cannot be lost.
        self._loop.call_later(delay, self.queue.put_nowait, Message(msg.task_id, msg.source, msg.attempt))

    def _finish(self) -> None:
        self._outstanding -= 1
        if self._outstanding <= 0:
            self._fetch_done.set()

    # ------------------------------------------------------------- analysis consumers
    async def _consume(self, q: asyncio.Queue, lane: str) -> None:
        m = self.metrics
        while True:
            job = await q.get()
            p = job["partition"]
            articles, taken = list(job["articles"]), 1
            if lane == "stream":                                    # micro-batch whatever is already waiting
                while len(articles) < 4:
                    try:
                        articles.extend(q.get_nowait()["articles"])
                        taken += 1
                    except asyncio.QueueEmpty:
                        break
            m.batches_inflight += 1
            m.partition_inflight[p] += 1
            if m.analysis_started is None:
                m.analysis_started = time.monotonic()
            try:
                await self.pipeline.process_batch(articles, lane)
            except Exception as exc:                                # articles stay tier 0 => recoverable
                m.analysis_errors += 1
                m.log("error", f"analysis batch failed: {exc!r}")
            finally:
                m.batches_inflight -= 1
                m.partition_inflight[p] -= 1
                m.analysis_finished = time.monotonic()
                for _ in range(taken):
                    q.task_done()
