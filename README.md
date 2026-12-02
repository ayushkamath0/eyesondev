# EyesOnDev — parallel developer-intelligence pipeline

Python 3.9+, **standard library only** (asyncio, concurrent.futures, multiprocessing, sqlite3).

```
python main.py                  # animated dashboard, 90 simulated sources
python main.py --sources 150    # large event: walks every autoscaling tier + alert
python main.py --benchmark      # pipeline, then speed-up experiments
python main.py --chaos          # add a permanently failing source (dead-lettering)
python main.py --keep-db        # re-run on the same DB: idempotency / crash recovery
python main.py --live           # try real RSS/Atom feeds (per-source offline fallback)
python main.py --plain          # no animation (pipes, logs)
python -m unittest -v test_eyesondev
```

## Files — copy them ALL together (they are versioned as a set)

| file | role |
|---|---|
| `main.py` | entry point, process pool, dashboard + final report |
| `collector.py` | sources, URL validation, noise stripping, `partition_for` (hash mod 8), simulated + live feeds |
| `workers.py` | queue, autoscaling worker pool, per-host rate limiter, partition router, retries / dead letter |
| `ai_pipeline.py` | Tier 1/2/3 analysis, batched inference in a process pool, personalised scoring |
| `database.py` | SQLite: UNIQUE keys, idempotency keys, version-validated writes, task ledger |
| `ui.py`, `metrics.py`, `benchmark.py` | terminal dashboard, counters, speed-up experiments |
| `test_eyesondev.py` | unit tests for the reliability guarantees |

## Parallel techniques used

* **Task parallelism / fan-out** – one task per source on an `asyncio.Queue`; a supervisor resizes the worker pool by queue depth (2 / 5 / 20 / 50, cap 100 + alert).
* **Data parallelism** – articles are routed to 8 partitions by `hash(article_id) mod 8`, batched, and analysed by a `ProcessPoolExecutor` (true multi-core).
* **Pipeline parallelism** – analysis starts while fetching is still running.
* **Stream vs batch lanes** – urgent security items skip batch waiting.
* **Synchronisation** – correctness lives in SQLite: UNIQUE content keys (atomic insert), idempotency keys (exactly-once effects), timestamp version checks (newest analysis wins), a task ledger (no silent loss).
