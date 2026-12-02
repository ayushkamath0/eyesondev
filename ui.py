"""ui.py - terminal presentation: live dashboard, plain-mode logger and the final report.

Pure standard library: ANSI escape codes + Unicode box/bar glyphs. The dashboard redraws one
fixed-height frame in place ~10 times a second (cursor-up + clear-line), so the numbers, the
queue sparkline, the worker lanes and the partition bars all move while the pipeline runs.
Respects NO_COLOR and falls back to plain log lines when stdout is not a terminal.
"""

from __future__ import annotations

import asyncio
import os
import re
import shutil
import statistics
import sys
import textwrap
import time

SPARK = "▁▂▃▄▅▆▇█"
SPIN = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"
_ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
TIER_NAMES = ["baseline", "normal", "spike", "large event", "CAP + ALERT"]


# =============================================================================
# Colour + text helpers
# =============================================================================
class Theme:
    COLORS = {"title": 51, "accent": 75, "ok": 78, "warn": 221, "bad": 203, "mag": 177, "dim": 245,
              "faint": 240, "white": 255, "orange": 208, "blue": 69, "border": 67, "t1": 75, "t2": 78, "t3": 177}

    def __init__(self, color: bool = True) -> None:
        self.color = color

    def __call__(self, text, name: str = "white", bold: bool = False) -> str:
        if not self.color:
            return str(text)
        return f"\x1b[{'1;' if bold else ''}38;5;{self.COLORS[name]}m{text}\x1b[0m"


def vlen(s: str) -> int:
    return len(_ANSI.sub("", s))


def clip(s: str, width: int) -> str:
    out, n, i = [], 0, 0
    while i < len(s):
        m = _ANSI.match(s, i)
        if m:
            out.append(m.group())
            i = m.end()
            continue
        if n >= width:
            break
        out.append(s[i])
        n += 1
        i += 1
    return "".join(out) + ("\x1b[0m" if "\x1b[" in s else "")


def pad(s: str, width: int) -> str:
    s = clip(s, width)
    return s + " " * (width - vlen(s))


def bar(t: Theme, value: float, total: float, width: int = 20, color: str = "ok") -> str:
    frac = 0.0 if total <= 0 else max(0.0, min(1.0, value / total))
    n = int(round(frac * width))
    return t("▕", "faint") + t("█" * n, color) + t("░" * (width - n), "faint") + t("▏", "faint")


def spark(values, width: int, hi: float = 0) -> str:
    vals = list(values)[-width:]
    if not vals:
        return " " * width
    hi = hi or max(vals) or 1
    return "".join(SPARK[min(7, int(max(0, v) / hi * 7.999))] for v in vals).ljust(width)


def fmt_time(seconds: float) -> str:
    return f"{int(seconds // 60):02d}:{seconds % 60:04.1f}"


BANNER_GLYPHS = {
    "E": ["███████╗", "██╔════╝", "█████╗  ", "██╔══╝  ", "███████╗", "╚══════╝"],
    "Y": ["██╗   ██╗", "╚██╗ ██╔╝", " ╚████╔╝ ", "  ╚██╔╝  ", "   ██║   ", "   ╚═╝   "],
    "S": ["███████╗", "██╔════╝", "███████╗", "╚════██║", "███████║", "╚══════╝"],
    "O": [" ██████╗ ", "██╔═══██╗", "██║   ██║", "██║   ██║", "╚██████╔╝", " ╚═════╝ "],
    "N": ["███╗   ██╗", "████╗  ██║", "██╔██╗ ██║", "██║╚██╗██║", "██║ ╚████║", "╚═╝  ╚═══╝"],
    "D": ["██████╗ ", "██╔══██╗", "██║  ██║", "██║  ██║", "██████╔╝", "╚═════╝ "],
    "V": ["██╗   ██╗", "██║   ██║", "██║   ██║", "╚██╗ ██╔╝", " ╚████╔╝ ", "  ╚═══╝  "],
}
_BANNER_COLORS = [51, 45, 39, 33, 69, 105, 141, 177, 213]


def banner(t: Theme, width: int) -> list:
    word = "EYESONDEV"
    if width < 80:
        return [t("EYESONDEV", "title", True)]
    rows = []
    for r in range(6):
        parts = []
        for k, ch in enumerate(word):
            g = BANNER_GLYPHS[ch]
            w = max(len(x) for x in g)
            cell = g[r].ljust(w)
            parts.append(f"\x1b[38;5;{_BANNER_COLORS[k]}m{cell}\x1b[0m" if t.color else cell)
        rows.append(" " + "".join(parts))
    return rows


# =============================================================================
# Live dashboard
# =============================================================================
class Dashboard:
    HEIGHT_FULL = 28

    def __init__(self, metrics, info: dict, theme: Theme, out=None) -> None:
        self.m, self.info, self.t = metrics, info, theme
        self.out = out or sys.stdout
        cols, rows = shutil.get_terminal_size((100, 40))
        self.width = max(78, min(cols - 1, 112))
        self.compact = rows < self.HEIGHT_FULL + 3
        self._drawn = 0

    # ---- frame --------------------------------------------------------------------
    def _row(self, content: str) -> str:
        t = self.t
        return t("│", "border") + pad(" " + content, self.width - 2) + t("│", "border")

    def _sec(self, n: int, title: str, sub: str) -> str:
        t = self.t
        return self._row(t(f"{n} ▸ {title}", "accent", True) + t("  ·  " + sub, "dim"))

    def render(self, tick: int = 0) -> list:
        t, m, info, iw = self.t, self.m, self.info, self.width - 2
        policy = info["policy"]
        L: list = []
        L.append(t("╭" + "─" * iw + "╮", "border"))
        left = t(" ◉ EYESONDEV ", "title", True) + t(" parallel developer-intelligence pipeline", "dim")
        right = t(f"{SPIN[tick % len(SPIN)] if m.phase not in ('DONE',) else '✓'} {m.phase:<8}", "warn", True) + t(f" t+{fmt_time(m.elapsed)}", "white")
        gap = iw - vlen(left) - vlen(right) - 1
        L.append(t("│", "border") + left + " " * max(1, gap) + right + " " + t("│", "border"))
        L.append(t("├" + "─" * iw + "┤", "border"))

        # 1 ── fan-out
        done = m.tasks_done + m.tasks_dead
        L.append(self._sec(1, "FAN-OUT", "scheduler → one task per source → async queue (task parallelism)"))
        L.append(self._row("  queue depth  " + bar(t, m.queue_depth, max(m.peak_queue_depth, 1), 22, "warn")
                           + t(f" {m.queue_depth:>4} ", "white", True) + t(spark(m.queue_history, 22), "warn")
                           + t(f"  tier {m.scale_tier + 1}/5 ", "dim") + t(TIER_NAMES[min(m.scale_tier, 4)], "orange", True)))
        L.append(self._row("  source tasks " + bar(t, done, max(m.tasks_total, 1), 22, "ok")
                           + t(f" {done:>4}/{m.tasks_total:<4}", "white", True)
                           + t(f" ✓{m.tasks_done} ", "ok") + t(f"↻{m.tasks_retried} ", "mag") + t(f"✗{m.tasks_dead} ", "bad")
                           + t(f" dup-deliveries blocked {m.redeliveries_blocked}/{m.redeliveries}", "dim")))

        # 2 ── workers
        L.append(self._sec(2, "WORKER POOL", f"autoscaled by queue depth · {policy.describe()}"))
        line = (f"  workers  live {t(f'{m.workers_live:>3}', 'ok', True)}   busy {t(f'{m.workers_busy:>3}', 'warn', True)}"
                f"   target {t(f'{m.workers_target:>3}', 'accent', True)}   peak {m.workers_peak:>3}"
                f"   rate-limited {t(m.throttled_waits, 'mag')} waits (Σ{m.throttle_seconds:.1f}s)")
        if m.mode == "live":
            line += t(f"   live ok/fallback {m.live_ok}/{m.live_fallback}", "dim")
        L.append(self._row(line))
        busy, idle = min(m.workers_busy, m.workers_live), max(0, m.workers_live - m.workers_busy)
        cells = [t("■", "ok")] * busy + [t("□", "faint")] * idle
        for r in range(2):
            chunk = cells[r * 50:(r + 1) * 50]
            L.append(self._row("  lanes    " + "".join(chunk) if chunk or r == 0 else ""))

        # 3 ── ingest
        L.append(self._sec(3, "INGEST", "validate URL · strip noise · atomic INSERT (UNIQUE content key)"))
        invalid = sum(m.invalid.values())
        L.append(self._row(f"  raw {t(m.raw_items, 'white', True)} → stored {t(m.articles_new, 'ok', True)}"
                           f"   invalid URLs {t(invalid, 'bad')}   UNIQUE-blocked duplicates {t(m.dup_blocked, 'mag')}"))
        top = max(m.partition_counts) or 1
        parts = ["  hash(id) mod 8 "]
        for p in range(8):
            glyph = SPARK[min(7, int(m.partition_counts[p] / top * 7.999))]
            color = "warn" if m.partition_inflight[p] else "ok"
            parts.append(t(f"p{p}", "accent") + t(glyph, color, True) + f"{m.partition_counts[p]:<4}")
        L.append(self._row(" ".join(parts)))

        # 4 ── AI pipeline
        L.append(self._sec(4, "AI PIPELINE", f"{info['procs']} worker processes · batches of {info['batch_size']} · batch + stream lanes (data/pipeline parallelism)"))
        total = max(m.articles_new, 1)
        L.append(self._row("  T1 fast      " + bar(t, m.t1_done, total, 24, "t1") + t(f" {m.t1_done:>5}", "white", True)
                           + t(f"   −{m.filtered_dup} duplicate  −{m.filtered_lang} non-English", "dim")))
        L.append(self._row("  T2 standard  " + bar(t, m.t2_done, total, 24, "t2") + t(f" {m.t2_done:>5}", "white", True)
                           + t(f"   summary + relevance × {info['users']} users", "dim")))
        L.append(self._row("  T3 deep      " + bar(t, m.t3_done, total, 24, "t3") + t(f" {m.t3_done:>5}", "white", True)
                           + t(f"   top-tier only (score ≥ {info['tier3_threshold']})", "dim")))
        sl = (sum(m.lat_stream) / len(m.lat_stream)) if m.lat_stream else 0
        bl = (sum(m.lat_batch) / len(m.lat_batch)) if m.lat_batch else 0
        L.append(self._row(f"  batches  in flight {t(m.batches_inflight, 'warn', True)}/{info['procs']}  done {m.batches_done}"
                           f"   stream lane {m.urgent_done}/{m.urgent_routed} avg {sl * 1000:5.0f} ms"
                           f"   batch lane avg {bl * 1000:5.0f} ms"))
        L.append(self._row(f"  feeds    +{t(m.feed_inserted, 'ok', True)} items (blocked {m.feed_blocked})"
                           f"   stale writes rejected {t(m.stale_rejected, 'orange')}   CPU Σ {m.cpu_seconds:.1f}s"))

        # event log
        L.append(t("├─ EVENT LOG " + "─" * (iw - 12) + "┤", "border"))
        shown = list(m.events)[-6:]
        colors = {"scale": "orange", "retry": "mag", "alert": "bad", "error": "bad", "warn": "warn", "info": "dim"}
        for _t, level, msg in shown:
            L.append(self._row(t(f"t+{_t:5.1f}s ", "faint") + t(f"{level.upper():<5} ", colors.get(level, "dim"), True) + t(msg, colors.get(level, "white") if level in ("alert", "error") else "white")))
        for _ in range(6 - len(shown)):
            L.append(self._row(""))
        L.append(t("╰" + "─" * iw + "╯", "border"))
        return L

    # ---- drawing ------------------------------------------------------------------
    def draw(self, tick: int = 0) -> None:
        lines = self.render(tick)
        buf = []
        if self._drawn:
            buf.append(f"\x1b[{self._drawn}F")
        for ln in lines:
            buf.append("\x1b[2K" + ln + "\n")
        self.out.write("".join(buf))
        self.out.flush()
        self._drawn = len(lines)

    async def run(self, stop: asyncio.Event) -> None:
        self.out.write("\x1b[?25l")
        tick = 0
        try:
            while not stop.is_set():
                self.draw(tick)
                tick += 1
                await asyncio.sleep(0.1)
            self.draw(tick)
        finally:
            self.out.write("\x1b[?25h")
            self.out.flush()


class PlainReporter:
    """Non-TTY / --plain mode: timestamped log lines + a status line every second."""

    def __init__(self, metrics) -> None:
        self.m = metrics
        metrics.sink = self.sink

    def sink(self, t: float, level: str, msg: str) -> None:
        print(f"[t+{t:6.2f}s] {level.upper():<5} {msg}", flush=True)

    async def run(self, stop: asyncio.Event) -> None:
        m = self.m
        while not stop.is_set():
            await asyncio.sleep(1.0)
            print(f"[t+{m.elapsed:6.2f}s] STATUS phase={m.phase} queue={m.queue_depth} workers={m.workers_live}/{m.workers_busy}busy "
                  f"tasks={m.tasks_done}/{m.tasks_total} stored={m.articles_new} T1/T2/T3={m.t1_done}/{m.t2_done}/{m.t3_done}", flush=True)


# =============================================================================
# Final report
# =============================================================================
def _title(t: Theme, text: str, width: int) -> None:
    print()
    print(t("━━ ", "border") + t(text, "title", True) + " " + t("━" * max(2, width - len(text) - 4), "border"))


def _kv(t: Theme, key: str, value: str, note: str = "") -> None:
    print(f"  {t(key.ljust(30), 'dim')} {value}" + (t("   " + note, "faint") if note else ""))


def _badge(t: Theme, ok: bool) -> str:
    return t(" PASS ", "ok", True) if ok else t(" FAIL ", "bad", True)


def _avg(xs) -> float:
    return sum(xs) / len(xs) if xs else 0.0


def print_report(db, m, info: dict, t: Theme, wall: float, guard: dict, profiles: dict, width: int = 100) -> None:
    width = max(80, min(width, 112))
    stats = db.feed_stats()
    incomplete = db.incomplete_tasks()
    tasks = db.task_summary()
    pool = max(info["procs"], 1)

    # ---- summary ----------------------------------------------------------------
    _title(t, "RUN SUMMARY", width)
    _kv(t, "wall-clock time", t(f"{wall:.2f} s", "white", True))
    _kv(t, "sources (fan-out tasks)", f"{tasks['done'] + tasks['dead_letter']}   ({info['mode']} mode, profile '{info['profile']}')")
    _kv(t, "articles stored", t(db.count_articles(), "white", True), f"{m.raw_items} raw items → {sum(m.invalid.values())} invalid URL → {m.dup_blocked} UNIQUE-blocked")
    _kv(t, "end-to-end throughput", t(f"{db.count_articles() / max(wall, 1e-9):.0f} articles/s", "ok", True))

    # ---- parallelism analysis ------------------------------------------------------
    _title(t, "PARALLELISM ANALYSIS", width)
    fetch_wall = max(((m.fetch_finished or 0) - (m.fetch_started or 0)), 1e-9)
    conc = m.fetch_task_seconds / fetch_wall
    print(t("  I/O-bound fan-out  (asyncio + autoscaled worker pool = concurrency)", "accent", True))
    _kv(t, "  Σ task time (1 worker)", f"{m.fetch_task_seconds:6.1f} s", "what a sequential loop would need")
    _kv(t, "  measured fetch wall time", f"{fetch_wall:6.1f} s")
    _kv(t, "  speed-up vs sequential", t(f"{conc:6.1f} ×", "ok", True), f"peak {m.workers_peak} workers")
    bars = [("1 worker", m.fetch_task_seconds), (f"{m.workers_peak} workers", fetch_wall)]
    for label, val in bars:
        print(f"    {label:<11}{bar(t, val, m.fetch_task_seconds, 40, 'bad' if label == '1 worker' else 'ok')} {val:6.1f} s")
    window = max(((m.analysis_finished or 0) - (m.analysis_started or 0)), 1e-9)
    cores = m.cpu_seconds / window
    print(t("  CPU-bound analysis  (process pool = true parallelism)", "accent", True))
    _kv(t, "  Σ CPU time in workers", f"{m.cpu_seconds:6.1f} s", f"{m.batches_done} batches, 3 tiers")
    _kv(t, "  analysis window", f"{window:6.1f} s", "overlaps fetching (pipeline parallelism)")
    eff_pct = min(cores / pool, 1) * 100
    _kv(t, "  average cores busy", t(f"{cores:6.2f} / {pool}", "ok", True),
        f"{eff_pct:.0f}% - analysis was paced by fetch arrivals; see benchmark 2 for raw speed-up" if eff_pct < 60 else f"{eff_pct:.0f}% efficiency")
    sl, bl = _avg(m.lat_stream), _avg(m.lat_batch)
    print(t("  Stream vs batch lanes  (latency ↔ throughput trade-off)", "accent", True))
    _kv(t, "  urgent security items", f"{m.urgent_done}", f"avg ingest→analysed {sl * 1000:.0f} ms (no batching delay)")
    _kv(t, "  regular batch lane", f"{len(m.lat_batch)}", f"avg ingest→analysed {bl * 1000:.0f} ms (waits to fill a batch of {info['batch_size']})")
    _kv(t, "  per-host rate limiting", f"{m.throttled_waits} waits", f"{m.throttle_seconds:.1f} s total deliberately delayed")

    # ---- autoscaling ----------------------------------------------------------------
    _title(t, "AUTOSCALING TIMELINE", width)
    hist = m.worker_history
    if hist:
        span = max(h[0] for h in hist) or 1
        buckets = 56
        live = [0] * buckets
        depth = [0] * buckets
        for ts, lv, dp in hist:
            i = min(buckets - 1, int(ts / span * (buckets - 1)))
            live[i] = max(live[i], lv)
            depth[i] = max(depth[i], dp)
        print(f"  workers {t(spark(live, buckets), 'ok')}  peak {max(live)}")
        print(f"  queue   {t(spark(depth, buckets), 'warn')}  peak {max(depth)}")
        print(f"          {t('0 s'.ljust(buckets - 6) + f'{span:.1f} s', 'faint')}")
    for ts, old, new, dp, tier in m.scale_events:
        arrow = t("▲", "ok", True) if new > old else t("▼", "orange", True)
        print(f"  t+{ts:5.2f}s  {arrow} {old:>3} → {new:<3} workers   queue depth {dp:<4} {t('(' + TIER_NAMES[min(tier, 4)] + ')', 'dim')}")

    # ---- partition balance ---------------------------------------------------------
    _title(t, "DATA PARTITIONING   Partition = hash(article ID) mod 8", width)
    hist8 = db.partition_histogram()
    counts = [hist8[p] for p in range(8)]
    mean = statistics.mean(counts) or 1
    for p, c in enumerate(counts):
        print(f"  p{p}  {bar(t, c, max(counts) * 1.05, 34, 'accent')} {c:>5}  {c / max(sum(counts), 1) * 100:4.1f}%")
    _kv(t, "  imbalance (max / mean)", f"{max(counts) / mean:.3f}", "1.000 = perfectly balanced")
    _kv(t, "  coefficient of variation", f"{statistics.pstdev(counts) / mean * 100:.1f}%")

    # ---- tier funnel ------------------------------------------------------------------
    _title(t, "TIERED AI FUNNEL   (expensive models only where they pay off)", width)
    hist_t = db.tier_histogram()
    total = max(db.count_articles(), 1)
    t3, t2, t1 = hist_t.get(3, 0), hist_t.get(3, 0) + hist_t.get(2, 0), db.count_articles() - hist_t.get(0, 0)
    for label, n, col in (("T1 fast pass     ", t1, "t1"), ("T2 standard pass ", t2, "t2"), ("T3 deep pass     ", t3, "t3")):
        print(f"  {label} {bar(t, n, total, 34, col)} {n:>5}  {n / total * 100:5.1f}%")
    print(t(f"    filtered after T1: {m.filtered_dup} near-duplicates · {m.filtered_lang} non-English   |   urgent flagged: {db.urgent_count()}", "dim"))

    # ---- reliability scorecard ----------------------------------------------------------
    _title(t, "RELIABILITY SCORECARD   (targets from the design slides)", width)
    # Retry success is judged on *transient* failures. A source that is down for good is isolated in the
    # dead-letter queue after MAX_ATTEMPTS (it can never be "recovered"), so it is reported, not averaged in.
    transient = max(m.tasks_needed_retry - m.tasks_dead, 0)
    retry_pct = (m.tasks_recovered_ok / transient * 100) if transient else 100.0
    dead_note = f" · {m.tasks_dead} dead-lettered & isolated" if m.tasks_dead else ""
    rows = [
        (len(incomplete) == 0 and tasks["queued"] == 0 and tasks["running"] == 0,
         "Unhandled task loss", "target 0", f"{len(incomplete)} tasks unfinished · {tasks['done']} done · {tasks['dead_letter']} dead-lettered"),
        (retry_pct >= 99.0, "Successful retries", "target ≥ 99%",
         (f"{m.tasks_recovered_ok}/{transient} transient failures recovered after retry ({retry_pct:.0f}%){dead_note}"
          if transient else f"no transient failures{dead_note}")),
        (stats["ratio"] < 0.001, "Duplicate feed items", "target < 0.1%",
         f"{stats['duplicates']} of {stats['total']} feed rows ({stats['ratio'] * 100:.3f}%)"),
        (db.count_articles() == db.unique_content_keys(), "Atomic inserts (UNIQUE key)", "1 row / story",
         f"{db.count_articles()} rows = {db.unique_content_keys()} distinct keys; {m.dup_blocked} duplicates blocked"),
        (m.redeliveries == m.redeliveries_blocked, "Idempotent re-delivery", "all blocked",
         f"{m.redeliveries_blocked}/{m.redeliveries} duplicate deliveries had no effect"),
        (guard.get("rejected", False), "Version validation", "stale rejected",
         "older-timestamp write rejected, newer analysis kept authoritative" if guard.get("rejected") else "stale write was NOT rejected"),
    ]
    for ok, name, target, detail in rows:
        print(f"  {_badge(t, ok)} {name.ljust(28)} {t(target.ljust(15), 'faint')} {detail}")

    # ---- trends + feeds ------------------------------------------------------------------
    _title(t, "DAILY TREND   (batch aggregation over canonical English articles)", width)
    trend = db.trending_tags(6)
    peak = trend[0][1] if trend else 1
    for tag, n in trend:
        print(f"  {tag.ljust(14)} {bar(t, n, peak, 36, 'mag')} {n}")

    _title(t, "PERSONALISED FEEDS   (fan-in)", width)
    counts_u = db.feed_counts()
    for uid, prof in profiles.items():
        print(t(f"  {uid}", "accent", True) + t(f"  {prof['label']}  ·  {counts_u.get(uid, 0)} feed items", "dim"))
        for item in db.top_feed(uid, 2):
            score_txt = "[%.1f]" % item["score"]
            print("    " + t(score_txt, "ok", True) + " " + t(item["title"][: width - 14], "white", True))
            for ln in textwrap.wrap(item["summary"] or "", width - 10)[:3]:
                print(t("        " + ln, "dim"))
            sug = item.get("suggestion")
            if sug:
                lines = textwrap.wrap(sug["project"], width - 22)
                print("        " + t("→ project: ", "mag", True) + lines[0])
                for extra in lines[1:2]:
                    print("                    " + extra)
                print(t(f"          {sug['stack']} · {sug['effort']}", "faint"))
    print()
