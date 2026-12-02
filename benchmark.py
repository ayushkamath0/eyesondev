"""benchmark.py - measured parallel-speedup experiments for the class demo.

1. Fan-out scaling (I/O-bound)   Re-creates the course slide "Why Sequential Processing Fails":
                                  50 sources checked by 1 / 10 / 25 / 50 workers. Latency is scaled
                                  down (40 ms stands in for 4 s) so it runs in seconds, then the
                                  result is projected back to real time.
2. Data-parallel speed-up (CPU)  The same tier-2 workload on 1..N processes. Reports speed-up
                                  S = T1/Tp, efficiency E = S/p and the Karp-Flatt serial fraction
                                  e = (1/S - 1/p) / (1 - 1/p)  (a measured Amdahl's-law estimate).
3. Batch-size amortisation        Identical work submitted in batches of 1, 4, 16, 64, 256: the
                                  fixed per-batch cost is paid less often, so items/s rises.

Run with:  python main.py --benchmark-only
"""

from __future__ import annotations

import asyncio
import multiprocessing as mp
import os
import time
from concurrent.futures import ProcessPoolExecutor

from ai_pipeline import USER_PROFILES, run_tier1, run_tier2, warm_up
from collector import make_story, normalize, Source
from ui import Theme, bar, _title

SLIDE_LATENCY = 4.0       # seconds per source in the slide
SIM_LATENCY = 0.04        # what we actually sleep (100x faster)


# ----------------------------------------------------------------------------- 1
async def _fetch_scaling(workers: int, sources: int = 50) -> float:
    queue: asyncio.Queue = asyncio.Queue()
    for i in range(sources):
        queue.put_nowait(i)

    async def worker() -> None:
        while True:
            try:
                queue.get_nowait()
            except asyncio.QueueEmpty:
                return
            await asyncio.sleep(SIM_LATENCY)

    t0 = time.perf_counter()
    await asyncio.gather(*(worker() for _ in range(workers)))
    return time.perf_counter() - t0


def bench_fanout(t: Theme, width: int) -> None:
    _title(t, "BENCHMARK 1 · FAN-OUT SCALING  (50 sources @ 4 s each - slide 'Why Sequential Processing Fails')", width)
    results = [(w, asyncio.run(_fetch_scaling(w))) for w in (1, 10, 25, 50)]
    base = results[0][1]
    scale = SLIDE_LATENCY / SIM_LATENCY
    print(t("  workers   measured   projected to 4 s/source        speed-up", "dim"))
    for w, sec in results:
        print(f"  {w:>5}     {sec:6.2f}s   {sec * scale:7.0f} s  {bar(t, sec, base, 30, 'bad' if w == 1 else 'ok')}   {base / sec:5.1f}×")
    print(t("  (slide: 200 s → 20 s → 8 s → 4 s)", "faint"))


# ----------------------------------------------------------------------------- 2
def _make_articles(n: int, work_scale: float) -> list:
    """n tier-1-analysed articles to feed the tier-2 benchmark."""
    src = Source("bench", "bench.example", 0)
    arts = []
    for i in range(n):
        s = make_story(20_000 + i)
        art, _ = normalize(src, {"title": s["title"], "url": s["url"], "description": s["description"]})
        if art:
            arts.append(art)
    rows, _ = run_tier1(arts, 0.0)
    for a, r in zip(arts, rows):
        a.update(body=r["body"], tags=r["tags"], urgent=r["urgent"])
    return arts


def _chunks(items: list, size: int) -> list:
    return [items[i:i + size] for i in range(0, len(items), size)]


def bench_cpu(t: Theme, width: int, work_scale: float, max_procs: int) -> None:
    _title(t, "BENCHMARK 2 · DATA-PARALLEL SPEED-UP  (tier-2 analysis, process pool)", width)
    arts = _make_articles(480, work_scale)
    batches = _chunks(arts, 16)

    t0 = time.perf_counter()
    for b in batches:                                           # sequential baseline, same code path
        run_tier2(b, USER_PROFILES, work_scale)
    t_serial = time.perf_counter() - t0

    counts = sorted({1, 2, 4, 8, max_procs} & set(range(1, max_procs + 1)))
    print(t(f"  {len(arts)} articles in {len(batches)} batches · {os.cpu_count()} logical CPUs available · baseline (no pool) {t_serial:.2f}s", "dim"))
    print(t("  procs     time    speed-up  efficiency  serial-fraction(Karp-Flatt)", "dim"))
    for p in counts:
        with ProcessPoolExecutor(p, mp_context=mp.get_context("spawn")) as pool:
            list(pool.map(warm_up, range(p * 2)))               # start-up cost excluded from timing
            t0 = time.perf_counter()
            list(pool.map(run_tier2, batches, [USER_PROFILES] * len(batches), [work_scale] * len(batches)))
            sec = time.perf_counter() - t0
        speedup = t_serial / sec
        eff = speedup / p
        kf = ((1 / speedup) - (1 / p)) / (1 - 1 / p) if p > 1 else 0.0
        print(f"  {p:>5}  {sec:6.2f}s   {speedup:5.2f}×    {eff * 100:5.0f}%      {kf:6.3f}   {bar(t, speedup, max(counts), 22, 'ok')}")
    print(t("  speed-up < p because of process start/IPC (pickling batches) and the serial fraction.", "faint"))


# ----------------------------------------------------------------------------- 3
def bench_batching(t: Theme, width: int, work_scale: float) -> None:
    _title(t, "BENCHMARK 3 · BATCH SIZE  (fixed per-batch cost amortised: 1,000 articles → one batch → parallel inference)", width)
    arts = _make_articles(256, work_scale)
    print(t("  batch size    time    items/s   per-item cost", "dim"))
    rates = []
    for size in (1, 4, 16, 64, 256):
        t0 = time.perf_counter()
        for b in _chunks(arts, size):
            run_tier2(b, USER_PROFILES, work_scale)
        sec = time.perf_counter() - t0
        rates.append((size, sec, len(arts) / sec))
    top = max(r[2] for r in rates)
    for size, sec, rate in rates:
        print(f"  {size:>8}   {sec:6.2f}s   {rate:7.0f}   {sec / len(arts) * 1000:6.2f} ms   {bar(t, rate, top, 24, 'mag')}")


def run_benchmarks(t: Theme, width: int, work_scale: float, max_procs: int) -> None:
    bench_fanout(t, width)
    bench_cpu(t, width, work_scale, max_procs)
    bench_batching(t, width, work_scale)
    print()
