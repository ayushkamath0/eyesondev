"""test_eyesondev.py - unit tests for the guarantees EyesOnDev claims.

Run:  python -m unittest -v test_eyesondev        (standard library only)
"""

from __future__ import annotations

import asyncio
import os
import tempfile
import threading
import unittest

from collector import (Source, canonicalize_url, normalize, partition_for, strip_noise,
                       title_fingerprint, validate_url)
from database import Database
from workers import SCALING_PROFILES


def make_article(url: str, title: str = "Some title", source: str = "src") -> dict:
    art, reason = normalize(Source(name=source, host="h.example", index=0), {"url": url, "title": title, "description": "<p>body text</p>"})
    assert art is not None, reason
    return art


class DBTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._dir = tempfile.TemporaryDirectory()
        self.db = Database(os.path.join(self._dir.name, "t.db"))

    def tearDown(self) -> None:
        self.db.close()
        self._dir.cleanup()


class TestPartitioning(unittest.TestCase):
    def test_partition_is_deterministic_and_in_range(self):
        ids = [f"article-{i}" for i in range(2000)]
        parts = [partition_for(i) for i in ids]
        self.assertEqual(parts, [partition_for(i) for i in ids])      # same input -> same partition
        self.assertTrue(all(0 <= p < 8 for p in parts))
        counts = [parts.count(p) for p in range(8)]
        self.assertLess(max(counts) / (len(ids) / 8), 1.25)           # roughly balanced


class TestAutoscaling(unittest.TestCase):
    def test_production_tiers_match_slides(self):
        pol = SCALING_PROFILES["production"]
        self.assertEqual(pol.target(0)[0], 2)
        self.assertEqual(pol.target(100)[0], 2)
        self.assertEqual(pol.target(101)[0], 5)
        self.assertEqual(pol.target(1_000)[0], 5)
        self.assertEqual(pol.target(5_000)[0], 20)
        self.assertEqual(pol.target(20_000)[0], 50)
        self.assertEqual(pol.target(20_001), (100, 4))                # cap + alert tier


class TestValidationAndNoise(unittest.TestCase):
    def test_url_validation(self):
        for bad in ["", "javascript:alert(1)", "ftp://x.example/a", "http://", "https://localhost/x", "not a url"]:
            self.assertFalse(validate_url(bad)[0], bad)
        self.assertTrue(validate_url("https://blog.example.com/post")[0])

    def test_canonicalization_collapses_variants(self):
        a = canonicalize_url("http://www.Example.com/post/?utm_source=x&id=1#top")
        b = canonicalize_url("https://example.com/post?id=1")
        self.assertEqual(a, b)

    def test_strip_noise(self):
        raw = "<div class='ad'>BUY</div><script>evil()</script><p>Hello &amp; welcome</p><!-- c -->"
        self.assertEqual(strip_noise(raw), "Hello & welcome")

    def test_title_fingerprint_ignores_case_and_prefix(self):
        self.assertEqual(title_fingerprint("Show HN: My Tool!"), title_fingerprint("my tool"))


class TestAtomicInsertsAndIdempotency(DBTestCase):
    def test_unique_content_key_blocks_duplicates(self):
        a = make_article("https://a.example/post")
        res = self.db.ingest_batch("m1", [a, dict(a)])
        self.assertEqual((len(res.new_ids), res.duplicates), (1, 1))
        self.assertEqual(self.db.count_articles(), 1)

    def test_redelivered_message_is_a_noop(self):
        a = make_article("https://a.example/post")
        self.assertIsNotNone(self.db.ingest_batch("m1", [a]))
        self.assertIsNone(self.db.ingest_batch("m1", [a]))            # same idempotency key
        self.assertEqual(self.db.count_articles(), 1)

    def test_concurrent_workers_insert_each_story_once(self):
        arts = [make_article(f"https://a.example/p{i}") for i in range(50)]
        threads = [threading.Thread(target=self.db.ingest_batch, args=(f"m{t}", list(arts))) for t in range(8)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(self.db.count_articles(), 50)
        self.assertEqual(self.db.unique_content_keys(), 50)

    def test_rollback_leaves_no_marker(self):
        a = make_article("https://a.example/post")
        bad = dict(a, article_id=None)                                # NOT NULL violation mid-batch
        with self.assertRaises(Exception):
            self.db.ingest_batch("m1", [a, bad])
        self.assertEqual(self.db.count_articles(), 0)                 # nothing half-applied
        self.assertIsNotNone(self.db.ingest_batch("m1", [a]))         # and the key is still usable


class TestVersionValidation(DBTestCase):
    def _tier1(self, aid, version, body):
        return self.db.write_analysis("tier1", [{"article_id": aid, "body": body, "language": "en", "tags": ["x"], "urgent": 0}], version)

    def test_older_analysis_cannot_overwrite_newer(self):
        a = make_article("https://a.example/post")
        self.db.ingest_batch("m1", [a])
        aid = a["article_id"]
        v_old, v_new = self.db.next_version(), self.db.next_version()
        self.assertEqual(self._tier1(aid, v_new, "new body")[0], [aid])
        applied, stale = self._tier1(aid, v_old, "old body")
        self.assertEqual((applied, stale), ([], [aid]))
        self.assertEqual(self.db.get_articles([aid])[0]["body"], "new body")

    def test_stale_tier2_rejected(self):
        a = make_article("https://a.example/post")
        self.db.ingest_batch("m1", [a])
        aid = a["article_id"]
        v = self.db.next_version()
        self._tier1(aid, v, "b")
        _, stale = self.db.write_analysis("tier2", [{"article_id": aid, "summary": "s", "relevance": 9.0}], v - 1)
        self.assertEqual(stale, [aid])


class TestFeedAndLedger(DBTestCase):
    def test_feed_rows_are_unique_per_user_article(self):
        a = make_article("https://a.example/post")
        self.db.ingest_batch("m1", [a])
        self.assertEqual(self.db.add_feed_items([("u1", a["article_id"], 9.0)]), (1, 0))
        self.assertEqual(self.db.add_feed_items([("u1", a["article_id"], 9.5)]), (0, 1))
        self.assertEqual(self.db.feed_stats()["ratio"], 0.0)

    def test_task_ledger_detects_unfinished_work(self):
        self.assertEqual(self.db.register_tasks([("t1", "s", "c1"), ("t2", "s", "c1")]), ["t1", "t2"])
        self.assertEqual(self.db.register_tasks([("t1", "s", "c1")]), [])   # re-scheduling is idempotent
        self.db.mark_task_running("t1")
        self.db.mark_task_done("t1")
        self.assertEqual([t["task_id"] for t in self.db.incomplete_tasks()], ["t2"])
        self.db.mark_task_dead("t2", "boom")
        self.assertEqual(self.db.incomplete_tasks(), [])
        self.assertEqual(self.db.task_summary()["dead_letter"], 1)

    def test_async_wrapper(self):
        async def go():
            return await self.db.arun(self.db.count_articles)
        self.assertEqual(asyncio.run(go()), 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
