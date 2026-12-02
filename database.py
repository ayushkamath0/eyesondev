"""database.py - SQLite persistence for EyesOnDev.

This module is the "synchronization & reliability" layer of the platform. All
correctness guarantees that must survive concurrency, retries and restarts are
enforced here, by the database, instead of being left to application logic:

* Atomic inserts      - ``articles.content_key`` is UNIQUE and every insert uses
                        ``ON CONFLICT DO NOTHING``, so two workers that fetch the
                        same story at the same moment produce exactly one row.
* Idempotency keys    - ``processed_messages`` records every fetch message that was
                        applied. The marker is written in the SAME transaction as
                        the article inserts, so a redelivered message is skipped
                        completely and a crash can never leave a marker without its
                        effects (or effects without a marker).
* Version validation  - every analysis run carries a monotonically increasing
                        timestamp ("version"). Writes from an older run are rejected,
                        so the newest analysis always stays authoritative.
* Task ledger         - ``tasks`` tracks every unit of work as queued -> running ->
                        done | dead_letter. Anything not terminal at the end of a run
                        is, by definition, an unhandled loss and is also what gets
                        re-queued after a crash.
* Unique feed rows    - ``feed_items`` has PRIMARY KEY (user_id, article_id) plus a
                        UNIQUE idempotency key, so a feed can never contain the same
                        article twice for a user.

Threading model: one sqlite3 connection, guarded by an RLock, and (for async
callers) a dedicated single-thread executor so the event loop never blocks on disk
I/O and writes are naturally serialised (SQLite has a single writer anyway).
"""

from __future__ import annotations

import asyncio
import functools
import json
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Callable, Iterator, Optional, Sequence

SCHEMA = """
CREATE TABLE IF NOT EXISTS articles (
    seq              INTEGER PRIMARY KEY AUTOINCREMENT,   -- insertion order (canonical copy = lowest seq)
    article_id       TEXT    NOT NULL UNIQUE,
    content_key      TEXT    NOT NULL UNIQUE,             -- sha256(canonical URL): atomic de-duplication
    title_key        TEXT    NOT NULL,                    -- fingerprint of title tokens: near-duplicate detection
    source           TEXT    NOT NULL,
    url              TEXT    NOT NULL,
    title            TEXT    NOT NULL,
    body             TEXT    NOT NULL,
    published_at     TEXT,
    fetched_at       REAL    NOT NULL,
    part_no          INTEGER NOT NULL,                    -- hash(article_id) mod 8
    language         TEXT,
    tags             TEXT,                                -- JSON list
    urgent           INTEGER NOT NULL DEFAULT 0,
    is_duplicate     INTEGER NOT NULL DEFAULT 0,
    tier             INTEGER NOT NULL DEFAULT 0,          -- highest analysis tier completed (0 = pending)
    summary          TEXT,
    relevance        REAL,                                -- best score across user profiles
    suggestion       TEXT,                                -- JSON {user_id: project suggestion}
    analysis_version INTEGER                              -- timestamp (ns) of the run that wrote the analysis
);
CREATE INDEX IF NOT EXISTS idx_articles_title_key ON articles(title_key);
CREATE INDEX IF NOT EXISTS idx_articles_tier      ON articles(tier);

CREATE TABLE IF NOT EXISTS tasks (
    task_id    TEXT PRIMARY KEY,
    source     TEXT NOT NULL,
    cycle      TEXT NOT NULL,
    status     TEXT NOT NULL CHECK (status IN ('queued', 'running', 'done', 'dead_letter')),
    attempts   INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    updated_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

CREATE TABLE IF NOT EXISTS processed_messages (
    idempotency_key TEXT PRIMARY KEY,
    processed_at    REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS feed_items (
    user_id         TEXT NOT NULL,
    article_id      TEXT NOT NULL REFERENCES articles(article_id),
    score           REAL NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at      REAL NOT NULL,
    PRIMARY KEY (user_id, article_id)
);
"""

_INSERT_ARTICLE = """
INSERT INTO articles (article_id, content_key, title_key, source, url, title, body,
                      published_at, fetched_at, part_no)
VALUES (:article_id, :content_key, :title_key, :source, :url, :title, :body,
        :published_at, :fetched_at, :part_no)
ON CONFLICT DO NOTHING
"""

# One UPDATE per analysis stage. The WHERE clause is the version check.
_ANALYSIS_SQL = {
    # A tier-1 write starts a new analysis run. It is accepted when it is not older
    # than what is stored, and it clears every deeper-tier field so a newer run never
    # inherits stale summaries or suggestions from an older one.
    "tier1": """
        UPDATE articles
           SET body = :body, language = :language, tags = :tags, urgent = :urgent,
               tier = 1, is_duplicate = 0, summary = NULL, relevance = NULL,
               suggestion = NULL, analysis_version = :version
         WHERE article_id = :article_id
           AND (analysis_version IS NULL OR analysis_version <= :version)""",
    # Later stages must belong to the run that is currently authoritative.
    "duplicate": """
        UPDATE articles SET is_duplicate = 1
         WHERE article_id = :article_id AND analysis_version = :version""",
    "tier2": """
        UPDATE articles SET summary = :summary, relevance = :relevance, tier = 2
         WHERE article_id = :article_id AND analysis_version = :version""",
    "tier3": """
        UPDATE articles SET suggestion = :suggestion, tier = 3
         WHERE article_id = :article_id AND analysis_version = :version""",
}


@dataclass
class IngestResult:
    new_ids: list[str]   # articles that were really inserted
    duplicates: int      # articles blocked by the UNIQUE content key


class Database:
    """Thread-safe SQLite wrapper. Sync methods are used directly in tests; the
    async pipeline calls them through :meth:`arun`."""

    def __init__(self, path: str = "eyesondev.db") -> None:
        self.path = path
        # isolation_level=None -> autocommit; transactions are explicit (BEGIN IMMEDIATE).
        self._conn = sqlite3.connect(path, isolation_level=None, check_same_thread=False, timeout=10.0)
        self._conn.row_factory = sqlite3.Row
        self._lock = threading.RLock()
        self._tx_depth = 0
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sqlite-writer")
        self._version_lock = threading.Lock()
        self._last_version = 0
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.execute("PRAGMA synchronous=NORMAL")
            self._conn.execute("PRAGMA foreign_keys=ON")
            self._conn.execute("PRAGMA busy_timeout=5000")
            self._conn.executescript(SCHEMA)

    # ------------------------------------------------------------------ plumbing
    async def arun(self, fn: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
        """Run a (sync) database method on the dedicated writer thread."""
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(self._executor, functools.partial(fn, *args, **kwargs))

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        """BEGIN IMMEDIATE ... COMMIT, or ROLLBACK on error. Re-entrant (nested = no-op)."""
        with self._lock:
            outermost = self._tx_depth == 0
            if outermost:
                self._conn.execute("BEGIN IMMEDIATE")
            self._tx_depth += 1
            try:
                yield self._conn
            except BaseException:
                self._tx_depth -= 1
                if outermost:
                    self._conn.execute("ROLLBACK")
                raise
            else:
                self._tx_depth -= 1
                if outermost:
                    self._conn.execute("COMMIT")

    def close(self) -> None:
        self._executor.shutdown(wait=True)
        with self._lock:
            self._conn.close()

    def next_version(self) -> int:
        """Strictly increasing timestamp (ns). Defines which analysis run is newest."""
        with self._version_lock:
            self._last_version = max(time.time_ns(), self._last_version + 1)
            return self._last_version

    # --------------------------------------------------------------- task ledger
    def register_tasks(self, tasks: Sequence[tuple[str, str, str]]) -> list[str]:
        """Record (task_id, source, cycle) as queued. Returns ids that were new, so a
        re-run of the same scheduler never enqueues the same task twice."""
        new: list[str] = []
        now = time.time()
        with self.transaction() as c:
            for task_id, source, cycle in tasks:
                cur = c.execute(
                    "INSERT INTO tasks (task_id, source, cycle, status, attempts, updated_at) "
                    "VALUES (?, ?, ?, 'queued', 0, ?) ON CONFLICT DO NOTHING",
                    (task_id, source, cycle, now),
                )
                if cur.rowcount == 1:
                    new.append(task_id)
        return new

    def mark_task_running(self, task_id: str) -> int:
        """Mark a task running and return its attempt number (1-based)."""
        with self.transaction() as c:
            c.execute(
                "UPDATE tasks SET status='running', attempts=attempts+1, updated_at=? WHERE task_id=?",
                (time.time(), task_id),
            )
            row = c.execute("SELECT attempts FROM tasks WHERE task_id=?", (task_id,)).fetchone()
        if row is None:
            raise KeyError(f"unknown task {task_id!r}")
        return int(row["attempts"])

    def mark_task_done(self, task_id: str) -> None:
        self._set_task_status(task_id, "done", None)

    def mark_task_retry(self, task_id: str, error: str) -> None:
        self._set_task_status(task_id, "queued", error)

    def mark_task_dead(self, task_id: str, error: str) -> None:
        self._set_task_status(task_id, "dead_letter", error)

    def _set_task_status(self, task_id: str, status: str, error: Optional[str]) -> None:
        with self._lock:
            self._conn.execute(
                "UPDATE tasks SET status=?, last_error=COALESCE(?, last_error), updated_at=? WHERE task_id=?",
                (status, error, time.time(), task_id),
            )

    def incomplete_tasks(self) -> list[dict]:
        """Tasks that never reached a terminal state (crash recovery / loss detection)."""
        with self._lock:
            rows = self._conn.execute(
                "SELECT task_id, source, cycle, attempts, status FROM tasks "
                "WHERE status IN ('queued','running') ORDER BY updated_at"
            ).fetchall()
        return [dict(r) for r in rows]

    def task_summary(self) -> dict[str, int]:
        with self._lock:
            rows = self._conn.execute("SELECT status, COUNT(*) AS n FROM tasks GROUP BY status").fetchall()
        out = {"queued": 0, "running": 0, "done": 0, "dead_letter": 0}
        out.update({r["status"]: r["n"] for r in rows})
        return out

    # -------------------------------------------------------------------- ingest
    def ingest_batch(self, idempotency_key: str, articles: Sequence[dict]) -> Optional[IngestResult]:
        """Apply one fetch message exactly once.

        Returns None if this idempotency key was already applied (duplicate delivery).
        Otherwise inserts every article atomically; rows whose content key already
        exists are silently skipped and counted as duplicates.
        """
        with self.transaction() as c:
            marker = c.execute(
                "INSERT INTO processed_messages (idempotency_key, processed_at) VALUES (?, ?) "
                "ON CONFLICT DO NOTHING",
                (idempotency_key, time.time()),
            )
            if marker.rowcount == 0:
                return None
            new_ids: list[str] = []
            duplicates = 0
            for art in articles:
                cur = c.execute(_INSERT_ARTICLE, art)
                if cur.rowcount == 1:
                    new_ids.append(art["article_id"])
                else:
                    duplicates += 1
            return IngestResult(new_ids, duplicates)

    # ------------------------------------------------------------------ analysis
    def pending_articles(self, limit: Optional[int] = None) -> list[dict]:
        """Articles inserted but never analysed (tier 0): recovery after crash/failure."""
        sql = "SELECT article_id, part_no, title FROM articles WHERE tier = 0 ORDER BY seq"
        if limit:
            sql += f" LIMIT {int(limit)}"
        with self._lock:
            return [dict(r) for r in self._conn.execute(sql).fetchall()]

    def get_articles(self, ids: Sequence[str]) -> list[dict]:
        out: dict[str, dict] = {}
        with self._lock:
            for i in range(0, len(ids), 400):
                chunk = list(ids[i : i + 400])
                q = f"SELECT * FROM articles WHERE article_id IN ({','.join('?' * len(chunk))})"
                for row in self._conn.execute(q, chunk):
                    out[row["article_id"]] = self._article_dict(row)
        return [out[i] for i in ids if i in out]

    @staticmethod
    def _article_dict(row: sqlite3.Row) -> dict:
        d = dict(row)
        d["tags"] = json.loads(d["tags"]) if d.get("tags") else []
        d["suggestion"] = json.loads(d["suggestion"]) if d.get("suggestion") else {}
        return d

    def write_analysis(self, stage: str, rows: Sequence[dict], version: int) -> tuple[list[str], list[str]]:
        """Persist one analysis stage with timestamp-based version validation.

        Returns (applied_ids, stale_ids). A row is stale when a newer analysis run
        already owns the article; it is rejected and the newer result is kept.
        """
        sql = _ANALYSIS_SQL[stage]
        applied: list[str] = []
        stale: list[str] = []
        with self.transaction() as c:
            for r in rows:
                params = {"article_id": r["article_id"], "version": version}
                if stage == "tier1":
                    params.update(
                        body=r["body"],
                        language=r["language"],
                        tags=json.dumps(r["tags"]),
                        urgent=int(bool(r["urgent"])),
                    )
                elif stage == "tier2":
                    params.update(summary=r["summary"], relevance=r["relevance"])
                elif stage == "tier3":
                    params.update(suggestion=json.dumps(r["suggestion"]))
                cur = c.execute(sql, params)
                (applied if cur.rowcount == 1 else stale).append(r["article_id"])
        return applied, stale

    def find_near_duplicates(self, ids: Sequence[str]) -> list[str]:
        """Ids that are a near-duplicate of an OLDER article (same title fingerprint).

        The canonical copy is always the one with the lowest ``seq``. Because that
        ordering is fixed at insert time, concurrent partitions agree on the answer
        without coordinating: exactly one copy survives.
        """
        dups: list[str] = []
        with self._lock:
            for article_id in ids:
                row = self._conn.execute(
                    "SELECT 1 FROM articles a JOIN articles b "
                    "  ON b.title_key = a.title_key AND b.seq < a.seq "
                    "WHERE a.article_id = ? LIMIT 1",
                    (article_id,),
                ).fetchone()
                if row:
                    dups.append(article_id)
        return dups

    # ---------------------------------------------------------------------- feed
    def add_feed_items(self, items: Sequence[tuple[str, str, float]]) -> tuple[int, int]:
        """Insert (user_id, article_id, score) rows. Returns (inserted, blocked)."""
        inserted = blocked = 0
        now = time.time()
        with self.transaction() as c:
            for user_id, article_id, score in items:
                cur = c.execute(
                    "INSERT INTO feed_items (user_id, article_id, score, idempotency_key, created_at) "
                    "VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
                    (user_id, article_id, score, f"feed:{user_id}:{article_id}", now),
                )
                if cur.rowcount == 1:
                    inserted += 1
                else:
                    blocked += 1
        return inserted, blocked

    # ------------------------------------------------------------------- reports
    def _scalar(self, sql: str, params: Sequence[Any] = ()) -> Any:
        with self._lock:
            return self._conn.execute(sql, params).fetchone()[0]

    def count_articles(self) -> int:
        return int(self._scalar("SELECT COUNT(*) FROM articles"))

    def tier_histogram(self) -> dict[int, int]:
        with self._lock:
            rows = self._conn.execute("SELECT tier, COUNT(*) n FROM articles GROUP BY tier ORDER BY tier").fetchall()
        return {r["tier"]: r["n"] for r in rows}

    def partition_histogram(self, num_partitions: int = 8) -> dict[int, int]:
        with self._lock:
            rows = self._conn.execute("SELECT part_no, COUNT(*) n FROM articles GROUP BY part_no").fetchall()
        hist = {p: 0 for p in range(num_partitions)}
        hist.update({r["part_no"]: r["n"] for r in rows})
        return hist

    def flagged_duplicates(self) -> int:
        return int(self._scalar("SELECT COUNT(*) FROM articles WHERE is_duplicate = 1"))

    def non_english(self) -> int:
        return int(self._scalar("SELECT COUNT(*) FROM articles WHERE language IS NOT NULL AND language <> 'en'"))

    def urgent_count(self) -> int:
        return int(self._scalar("SELECT COUNT(*) FROM articles WHERE urgent = 1 AND is_duplicate = 0"))

    def feed_stats(self) -> dict[str, float]:
        """Feed size and the share of rows that duplicate another row for the same user
        (same article, or a re-post of the same story). Target: < 0.1 %."""
        total = int(self._scalar("SELECT COUNT(*) FROM feed_items"))
        extra = int(
            self._scalar(
                "SELECT COALESCE(SUM(c - 1), 0) FROM ("
                "  SELECT COUNT(*) AS c FROM feed_items f JOIN articles a ON a.article_id = f.article_id"
                "  GROUP BY f.user_id, a.title_key HAVING c > 1)"
            )
        )
        return {"total": total, "duplicates": extra, "ratio": (extra / total) if total else 0.0}

    def top_feed(self, user_id: str, limit: int = 5) -> list[dict]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT f.score, a.* FROM feed_items f JOIN articles a ON a.article_id = f.article_id "
                "WHERE f.user_id = ? ORDER BY f.score DESC, a.seq ASC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        out = []
        for r in rows:
            d = self._article_dict(r)
            d["suggestion"] = d["suggestion"].get(user_id)
            out.append(d)
        return out

    def feed_counts(self) -> dict[str, int]:
        with self._lock:
            rows = self._conn.execute("SELECT user_id, COUNT(*) n FROM feed_items GROUP BY user_id ORDER BY user_id").fetchall()
        return {r["user_id"]: r["n"] for r in rows}

    def unique_content_keys(self) -> int:
        """Rows vs distinct content keys: they must be equal (atomic-insert proof)."""
        return int(self._scalar("SELECT COUNT(DISTINCT content_key) FROM articles"))

    def trending_tags(self, limit: int = 6) -> list[tuple[str, int]]:
        """Daily-trend style batch aggregation over canonical English articles."""
        counts: dict[str, int] = {}
        with self._lock:
            rows = self._conn.execute(
                "SELECT tags FROM articles WHERE tier >= 1 AND is_duplicate = 0 AND language = 'en'"
            ).fetchall()
        for r in rows:
            for tag in json.loads(r["tags"] or "[]"):
                counts[tag] = counts.get(tag, 0) + 1
        return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]
