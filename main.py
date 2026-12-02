#!/usr/bin/env python3
"""main.py - EyesOnDev entry point.

    python main.py                      # animated dashboard, 90 simulated sources, fresh database
    python main.py --sources 150        # large event: walks through every autoscaling tier + alert
    python main.py --live               # try real RSS/Atom feeds (falls back per source if blocked)
    python main.py --benchmark          # run the pipeline, then the speed-up experiments
    python main.py --benchmark-only     # experiments only
    python main.py --keep-db            # keep eyesondev.db: re-running shows idempotency / crash recovery
    python main.py --plain              # no animation (logs, pipes, screen readers)

Python 3.9+, standard library only.
"""

from __future__ import annotations

import argparse
import asyncio
import multiprocessing as mp
import os
import shutil
import sys
import time
from concurrent.futures import ProcessPoolExecutor

from ai_pipeline import TIER3_THRESHOLD, USER_PROFILES, AIPipeline, warm_up
from collector import DEFAULT_RATE_LIMIT, HOST_RATE_LIMITS, FeedClient, build_sources
from database import Database
from metrics import Metrics
from ui import Dashboard, PlainReporter, Theme, banner, print_report
from workers import SCALING_PROFILES, WorkerPool


def parse_args(argv=None) -> argparse.Namespace:
    cpu = os.cpu_count() or 2
    p = argparse.ArgumentParser(description="EyesOnDev - parallel developer-intelligence pipeline")
    p.add_argument("--sources", type=int, default=90, help="number of source tasks to fan out (default 90)")
    p.add_argument("--profile", choices=sorted(SCALING_PROFILES), default="demo",
                   help="autoscaling thresholds: 'demo' (scaled down) or 'production' (slide values 100/1000/5000/20000)")
    p.add_argument("--procs", type=int, default=min(cpu, 8), help="analysis worker processes (default: CPU count, max 8)")
    p.add_argument("--batch-size", type=int, default=32, help="articles per partition batch (default 32)")
    p.add_argument("--work-scale", type=float, default=1.5, help="multiplier for simulated model cost (default 1.5)")
    p.add_argument("--speed", type=float, default=1.0, help="divide simulated network latency by this (default 1.0)")
    p.add_argument("--seed", type=int, default=7, help="seed of the simulated world")
    p.add_argument("--db", default="eyesondev.db", help="SQLite file (default eyesondev.db)")
    p.add_argument("--keep-db", action="store_true", help="do not delete the database first")
    p.add_argument("--live", action="store_true", help="fetch real RSS/Atom feeds where a URL is known")
    p.add_argument("--chaos", action="store_true", help="add one permanently failing source (shows dead-lettering)")
    p.add_argument("--flaky", type=float, default=0.12, help="share of sources that fail their first attempts (default 0.12)")
    p.add_argument("--plain", action="store_true", help="no animated dashboard")
    p.add_argument("--no-color", action="store_true", help="disable ANSI colours")
    p.add_argument("--benchmark", action="store_true", help="run speed-up experiments after the pipeline")
    p.add_argument("--benchmark-only", action="store_true", help="only run the speed-up experiments")
    return p.parse_args(argv)


def reset_db(path: str) -> None:
    for suffix in ("", "-wal", "-shm"):
        try:
            os.remove(path + suffix)
        except FileNotFoundError:
            pass


def version_guard_check(db: Database) -> dict:
    """Prove timestamp validation: try to overwrite a finished analysis with an OLDER version."""
    top = db.top_feed("user_dev_1", 1) or db.top_feed("user_dev_2", 1) or db.top_feed("user_dev_3", 1)
    if not top:
        return {"rejected": False}
    aid = top[0]["article_id"]
    applied, stale = db.write_analysis("tier2", [{"article_id": aid, "summary": "STALE OVERWRITE", "relevance": 0.0}], version=1)
    kept = db.get_articles([aid])[0]
    return {"rejected": aid in stale and kept["summary"] != "STALE OVERWRITE", "article_id": aid}


async def run_pipeline(args, theme: Theme, plain: bool) -> tuple:
    metrics = Metrics()
    metrics.mode = "live" if args.live else "simulated"
    policy = SCALING_PROFILES[args.profile]
    if not args.keep_db:
        reset_db(args.db)
    db = Database(args.db)

    # Process pool for the CPU-bound tiers. 'spawn' behaves the same on Linux/macOS/Windows.
    pool = ProcessPoolExecutor(max_workers=args.procs, mp_context=mp.get_context("spawn"))
    metrics.pool_size = args.procs
    loop = asyncio.get_running_loop()
    await asyncio.gather(*(loop.run_in_executor(pool, warm_up, i) for i in range(args.procs * 2)))   # pre-start workers

    sources = build_sources(args.sources, chaos=args.chaos)
    client = FeedClient(seed=args.seed, live=args.live, speed=args.speed, flaky_pct=args.flaky, metrics=metrics)
    pipeline = AIPipeline(db, pool, metrics, work_scale=args.work_scale)
    engine = WorkerPool(db, sources, client, pipeline, metrics, policy, HOST_RATE_LIMITS, DEFAULT_RATE_LIMIT,
                        batch_size=args.batch_size, analysis_consumers=args.procs, speed=args.speed, seed=args.seed)
    info = {"procs": args.procs, "batch_size": args.batch_size, "policy": policy, "profile": args.profile,
            "mode": metrics.mode, "users": len(USER_PROFILES), "tier3_threshold": TIER3_THRESHOLD}

    stop = asyncio.Event()
    cols = shutil.get_terminal_size((100, 40)).columns
    view = PlainReporter(metrics) if plain else Dashboard(metrics, info, theme)
    view_task = asyncio.create_task(view.run(stop))
    started = time.monotonic()
    metrics.t0 = started
    try:
        await engine.run()
    finally:
        wall = time.monotonic() - started
        stop.set()
        await view_task
        pool.shutdown(wait=True)
    guard = version_guard_check(db)
    return db, metrics, info, wall, guard, cols


def main(argv=None) -> int:
    args = parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    if os.name == "nt":
        os.system("")                                  # enable ANSI escape processing on Windows 10+
    cols = shutil.get_terminal_size((100, 40)).columns
    is_tty = sys.stdout.isatty()
    color = is_tty and not args.no_color and "NO_COLOR" not in os.environ
    plain = args.plain or not is_tty or cols < 80
    theme = Theme(color)

    if args.benchmark_only:
        from benchmark import run_benchmarks
        run_benchmarks(theme, min(cols, 112), args.work_scale, args.procs)
        return 0

    if not plain:
        print("\n".join(banner(theme, cols)))
        print(theme("  Parallel Processing for Personalized Developer Intelligence", "white", True))
        print(theme("  collect in parallel → queue safely → partition work → analyze concurrently → synchronize correctly → personalize", "dim"))
        print(theme(f"  {args.sources} sources · {args.procs} processes · autoscale profile '{args.profile}' · "
                    f"{'LIVE feeds' if args.live else 'simulated feeds'} · SQLite WAL\n", "faint"))
    try:
        db, metrics, info, wall, guard, cols = asyncio.run(run_pipeline(args, theme, plain))
    except KeyboardInterrupt:
        sys.stdout.write("\x1b[?25h\n")
        print("Interrupted - the SQLite task ledger keeps unfinished work. Re-run with --keep-db to recover it.")
        return 130
    print_report(db, metrics, info, theme, wall, guard, USER_PROFILES, width=min(cols, 112))
    db.close()
    if args.benchmark:
        from benchmark import run_benchmarks
        run_benchmarks(theme, min(cols, 112), args.work_scale, args.procs)
    return 0


if __name__ == "__main__":                              # required: 'spawn' re-imports this module in each worker
    mp.freeze_support()
    sys.exit(main())
