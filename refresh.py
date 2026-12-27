"""Refresh one edition. Run from mvp/. Only public fields reach the reader."""
import argparse
import asyncio
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, UTC
import json
import os
from pathlib import Path
from time import perf_counter
from uuid import uuid4

import httpx
import psycopg
from psycopg.rows import dict_row

from feeds import SOURCES, PUBLISHERS, canonical, fetch, normalize, plain
from editorial import annotate
from localdb import dsn

PUBLIC = Path('public/edition.json')
COLUMNS = 'source,url,title,author,published,updated,digest'


def connect():
    return psycopg.connect(os.getenv('DATABASE_URL') or dsn(), row_factory=dict_row,
                           connect_timeout=8, options="-c timezone=UTC -c statement_timeout=15000")


def initialize(db):
    with db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(2791320)")
        db.execute(Path("schema.sql").read_text())
        for source in SOURCES:
            db.execute("INSERT INTO sources(name) VALUES(%s) ON CONFLICT DO NOTHING", (source,))


def persist(db, state, items, etag, modified, failure=None):
    """Commit each feed, including its validator, as one unit. Discard stale writers."""
    with db.transaction():
        key = state['name']
        current = db.execute("SELECT revision FROM sources WHERE name=%s FOR UPDATE",
                             (key,)).fetchone()
        if current['revision'] != state['revision']:
            return dict(status="superseded", changed=0)
        if failure:
            db.execute("UPDATE sources SET checked=now(), failure=%s WHERE name=%s", (failure, key))
            return dict(status="failed", error=failure, changed=0)
        changed = 0
        if items:
            query = f"""INSERT INTO articles({COLUMNS})
                SELECT {COLUMNS} FROM jsonb_to_recordset(%s::jsonb)
                  AS x(source text,url text,title text,author text,published timestamptz,
                       updated timestamptz,digest text)
                ON CONFLICT(url) DO UPDATE SET
                  title=excluded.title, author=excluded.author, published=excluded.published,
                  updated=excluded.updated, digest=excluded.digest, changed_at=now()
                WHERE articles.digest <> excluded.digest AND articles.updated <= excluded.updated"""
            changed = db.execute(query, (json.dumps(items),)).rowcount
        db.execute("""UPDATE sources SET revision=revision+1, etag=%s, modified=%s,
                   checked=now(), success=now(), failure=NULL WHERE name=%s""", (etag, modified, key))
        return dict(status="ok" if items else "not-modified", changed=changed)


async def ingest(db, client, parallel=True, pool=None, urls=SOURCES):
    with db.transaction():
        states = db.execute("SELECT * FROM sources ORDER BY name").fetchall()

    async def one(state):
        name = state['name']
        start = perf_counter()
        stats = dict(source=name, attempts=0, records=0)
        try:
            raw, etag, modified = await fetch(client, urls[name], state, stats)
            items = []
            if raw is not None:
                if pool:
                    items = await asyncio.get_running_loop().run_in_executor(pool, normalize, name, raw)
                else:
                    items = normalize(name, raw)
            stats['records'] = len(items)
            result = persist(db, state, items, etag, modified)
        except Exception as exc:
            result = persist(db, state, [], None, None, type(exc).__name__)
        return dict(**stats, **result, seconds=perf_counter()-start)

    jobs = [s for s in states if s['name'] in urls]
    if parallel:
        return await asyncio.gather(*(one(s) for s in jobs))
    return [await one(s) for s in jobs]


def export(db, target=PUBLIC):
    with db.transaction():
        db.execute("SELECT pg_advisory_xact_lock(2791321)")
        # One statement gives state and articles the same MVCC snapshot.
        rows = db.execute("""SELECT s.name,s.success,s.failure,s.checked,a.*
          FROM sources s LEFT JOIN LATERAL (
            SELECT url,title,author,published FROM articles WHERE source=s.name
            ORDER BY published DESC,url LIMIT %s
          ) a ON true ORDER BY s.name,a.published DESC,a.url""", (
              max(p.get('limit', 20) for p in PUBLISHERS.values()),
          )).fetchall()
        sources, articles = {}, []
        counts = dict.fromkeys(SOURCES, 0)
        titles = {(r['name'], r['title']) for r in rows}
        for r in rows:
            source = r['name']
            if source not in SOURCES:
                continue
            sources[source] = dict(name=source, feed=SOURCES[source], success=r['success'],
                                   checked=r['checked'], failed=bool(r['failure']))
            publisher = PUBLISHERS[source]
            if (not r['url'] or canonical(source, r['url']) != r['url']
                    or not plain(r['title']) or counts[source] >= publisher.get('limit', 20)):
                continue
            counts[source] += 1
            article = {k: r[k] for k in ('title', 'url', 'author', 'published')}
            article.update(source=source, tags=[source])
            annotate(article, titles)
            if not article['author'] or not plain(article['author']):
                article['author'] = article.get('credit') or publisher.get('label', source)
            articles.append(article)
        if not articles:
            raise ValueError("Empty edition, preserving previous file")
        edition = dict(sources=list(sources.values()), articles=articles)
        target.parent.mkdir(exist_ok=True)
        temp = target.with_suffix('.'+uuid4().hex+'.tmp')
        temp.write_text(json.dumps(edition, default=datetime.isoformat, ensure_ascii=False), encoding='utf8')
        temp.replace(target)
        return len(articles)


async def refresh(args):
    start = perf_counter()
    with connect() as db:
        initialize(db)
        if args.export_only:
            print(export(db))
            return
        async with httpx.AsyncClient(timeout=12, trust_env=False) as client:
            pool = ProcessPoolExecutor(3) if args.processes else None
            try:
                results = await ingest(db, client, not args.sequential, pool)
            finally:
                if pool:
                    pool.shutdown()
        report = dict(at=datetime.now(UTC).isoformat(), results=results,
                      concurrent=not args.sequential, seconds=perf_counter()-start)
        print(json.dumps(report, indent=2))
        if args.report:
            Path(args.report).write_text(json.dumps(report, indent=2))
        if all(r["status"] == "failed" for r in results):
            raise SystemExit("All sources failed. Kept last edition.")
        print('Exported', export(db), 'articles')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--export-only', action='store_true')
    parser.add_argument('--processes', action='store_true')
    parser.add_argument('--sequential', action='store_true')
    parser.add_argument('--report')
    try:
        asyncio.run(refresh(parser.parse_args()))
    except psycopg.Error as exc:
        raise SystemExit(f"Database unavailable ({type(exc).__name__}). Kept last edition.") from None
