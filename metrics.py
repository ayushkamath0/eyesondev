"""metrics.py - live statistics shared by the workers and the terminal dashboard.

Everything that mutates a Metrics object runs on the single asyncio event-loop
thread (worker coroutines, the supervisor, the analysis consumers), so plain
integer increments are race-free without locks. The dashboard only *reads* it.
"""

from __future__ import annotations

import time
from collections import Counter, deque
from dataclasses import dataclass, field
from typing import Callable, Optional


@dataclass
class Metrics:
    t0: float = field(default_factory=time.monotonic)
    phase: str = "INIT"
    mode: str = "simulated"

    # ---- fan-out / task ledger -------------------------------------------------
    tasks_total: int = 0
    tasks_done: int = 0
    tasks_dead: int = 0
    tasks_retried: int = 0          # retry attempts scheduled
    tasks_needed_retry: int = 0     # distinct tasks that needed at least one retry
    tasks_recovered_ok: int = 0     # ... of which eventually succeeded
    tasks_recovered_from_db: int = 0
    redeliveries: int = 0           # duplicate message deliveries injected
    redeliveries_blocked: int = 0   # ... blocked by the idempotency key
    queue_depth: int = 0
    queue_history: deque = field(default_factory=lambda: deque(maxlen=40))
    peak_queue_depth: int = 0

    # ---- worker pool / autoscaler ---------------------------------------------
    workers_live: int = 0
    workers_busy: int = 0
    workers_target: int = 0
    workers_peak: int = 0
    scale_tier: int = 0
    scale_events: list = field(default_factory=list)      # (t, old, new, depth, tier)
    worker_history: list = field(default_factory=list)    # (t, live, depth)
    throttled_waits: int = 0
    throttle_seconds: float = 0.0
    live_ok: int = 0
    live_fallback: int = 0
    fetch_task_seconds: float = 0.0   # sum of per-task wall time (serial-equivalent)
    fetch_started: Optional[float] = None
    fetch_finished: Optional[float] = None

    # ---- ingest -----------------------------------------------------------------
    raw_items: int = 0
    articles_new: int = 0
    dup_blocked: int = 0            # blocked by UNIQUE content key
    invalid: Counter = field(default_factory=Counter)
    partition_counts: list = field(default_factory=lambda: [0] * 8)
    partition_inflight: list = field(default_factory=lambda: [0] * 8)

    # ---- AI pipeline ----------------------------------------------------------
    pool_size: int = 0
    batches_done: int = 0
    batches_inflight: int = 0
    urgent_routed: int = 0
    urgent_done: int = 0
    t1_done: int = 0
    t2_done: int = 0
    t3_done: int = 0
    filtered_dup: int = 0
    filtered_lang: int = 0
    feed_inserted: int = 0
    feed_blocked: int = 0
    stale_rejected: int = 0
    analysis_errors: int = 0
    cpu_seconds: float = 0.0        # sum of CPU time measured inside worker processes
    analysis_started: Optional[float] = None
    analysis_finished: Optional[float] = None
    lat_stream: list = field(default_factory=list)
    lat_batch: list = field(default_factory=list)

    # ---- event log --------------------------------------------------------------
    events: deque = field(default_factory=lambda: deque(maxlen=6))
    sink: Optional[Callable[[float, str, str], None]] = None   # plain-mode printer

    @property
    def elapsed(self) -> float:
        return time.monotonic() - self.t0

    def log(self, level: str, message: str) -> None:
        stamp = self.elapsed
        self.events.append((stamp, level, message))
        if self.sink:
            self.sink(stamp, level, message)
