import asyncio
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import unittest
from uuid import uuid4

from defusedxml.common import DTDForbidden
import httpx
import psycopg
from psycopg.rows import dict_row
from psycopg import sql

from feeds import SOURCES, normalize, fetch
from editorial import annotate
from localdb import dsn
from refresh import initialize, persist, ingest, export


def session(schema):
    return psycopg.connect(dsn(), row_factory=dict_row, autocommit=True,
                           options=f"-c search_path={schema} -c timezone=UTC -c statement_timeout=15000")


@contextmanager
def isolated():
    schema = 'trial_' + uuid4().hex
    with session(schema) as db:
        identifier = sql.Identifier(schema)
        db.execute(sql.SQL("CREATE SCHEMA {}").format(identifier))
        try:
            initialize(db)
            yield db, schema
        finally:
            db.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(identifier))


def sample(title="First", suffix='one'):
    return f"""<item><title>{title}</title><link>https://blog.rust-lang.org/{suffix}</link>
    <pubDate>Wed, 23 Dec 2026 00:00:00 GMT</pubDate></item>"""


def rss(items):
    return ('<rss><channel>'+items+'</channel></rss>').encode()


class Pipeline(unittest.TestCase):
    def test_release_pair_and_abstention(self):
        item = dict(title='Announcing Rust 1.99.2', url='https://blog.rust-lang.org/example/', source='Rust')
        annotate(item, set())
        self.assertNotIn('project', item)
        annotate(item, {('Rust', 'Announcing Rust 1.99.1')})
        self.assertIn('1.99.1', item['project']['name'])
        self.assertIn('1.99.2', item['project']['name'])

    def setUp(self):
        self.db, self.schema = self.enterContext(isolated())
        self.initial = self.state()
        self.rows = normalize('Rust', rss(sample()+sample(suffix='two')))

    def state(self):
        return self.db.execute("SELECT * FROM sources WHERE name='Rust'").fetchone()

    def totals(self):
        return self.db.execute('SELECT count(*) AS n,count(distinct url) AS u FROM articles').fetchone()

    def run_once(self, handler):
        async def run():
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                return (await ingest(self.db, client, urls={'Rust': SOURCES['Rust']}))[0]
        return asyncio.run(run())

    def test_repeated_and_changed(self):
        seen = []
        for title in ['First', 'First', 'Revised', 'Revised']:
            result = self.run_once(lambda req: httpx.Response(200, content=rss(sample(title)*3)))
            seen.append(result['changed'])
        self.assertEqual(seen, [1,0,1,0])
        self.assertEqual(self.totals(), dict(n=1,u=1))
        self.assertEqual(self.db.execute("SELECT title FROM articles").fetchone()['title'],'Revised')

    def test_atomic_rollback_and_retry(self):
        with self.assertRaises(psycopg.errors.NotNullViolation):
            persist(self.db,self.initial,[self.rows[0],dict(self.rows[1],title=None)],'new',None)
        self.assertEqual(self.totals()['n'],0)
        self.assertEqual(self.initial,self.state())
        self.assertEqual(persist(self.db,self.initial,self.rows,'new',None)['changed'],2)

    def test_concurrent_writers(self):
        barrier=threading.Barrier(8,timeout=15)
        def write(_):
            with session(self.schema) as db:
                barrier.wait()
                return persist(db,self.initial,self.rows,'v1',None)['status']
        with ThreadPoolExecutor(8) as pool:
            statuses=list(pool.map(write,range(8)))
        print('Concurrent outcomes',statuses)
        self.assertEqual(statuses.count('ok'),1)
        self.assertEqual(statuses.count('superseded'),7)
        self.assertEqual(self.totals(),dict(n=2,u=2))
        self.assertEqual(self.state()['revision'],1)

    def test_conditional(self):
        persist(self.db,self.initial,self.rows,'old','Wed, 23 Dec 2026 00:00:00 GMT')
        def unchanged(req):
            self.assertEqual(req.headers['If-None-Match'],'old')
            self.assertIn('If-Modified-Since',req.headers)
            return httpx.Response(304)
        result=self.run_once(unchanged)
        self.assertEqual(result['status'],'not-modified')
        self.assertEqual(self.totals()['n'],2)
        self.assertEqual(self.state()['etag'],'old')

    def test_retry_then_recovery(self):
        codes=iter([503,429,200])
        result=self.run_once(lambda req:httpx.Response(next(codes),headers={'Retry-After':'0'},content=rss(sample())))
        self.assertEqual((result['attempts'],result['changed']),(3,1))

    def test_exhaustion_and_next_run(self):
        persist(self.db,self.initial,self.rows,'old',None)
        state=self.state()
        result=self.run_once(lambda req:httpx.Response(503,headers={'Retry-After':'0'}))
        self.assertEqual((result['attempts'],result['status']),(3,'failed'))
        self.assertEqual(self.state()['success'],state['success'])
        self.assertEqual(self.state()['etag'],'old')
        self.assertEqual(self.totals()['n'],2)
        self.run_once(lambda req:httpx.Response(200,content=rss(sample(suffix='three'))))
        self.assertIsNone(self.state()['failure'])
        self.assertEqual(self.totals()['n'],3)

    def test_permanent_and_long_wait(self):
        for code in [301,404,429]:
            result=self.run_once(lambda req:httpx.Response(code,headers={'Retry-After':'3600'}))
            self.assertEqual((result['attempts'],result['status']),(1,'failed'))

    def test_corrupt_feed_does_not_advance(self):
        result=self.run_once(lambda req:httpx.Response(200,content=b'<bad',headers={'ETag':'v2'}))
        self.assertEqual(result['status'],'failed')
        self.assertIsNone(self.state()['etag'])

    def test_filter_and_xml(self):
        self.assertRaises(DTDForbidden,normalize,'Rust',b'<!DOCTYPE feed><feed/>')
        self.assertRaises(ValueError,normalize,'Rust',rss(sample().replace('rust-lang.org','rust-lang.org.example')))
        self.assertEqual(len(normalize('Rust',rss(sample()+sample(suffix='one/?x=1')))),1)

    def test_atom(self):
        atom=b'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>New</title><author><name>Public Author</name></author><link href="https://go.dev/blog/abc"/><published>2026-01-01T00:00:00+02:00</published><updated>2026-01-08T12:00:00Z</updated></entry></feed>'
        article=normalize('Go',atom)[0]
        self.assertEqual(article['author'],'Public Author')
        self.assertEqual(article['published'],'2025-12-31T22:00:00+00:00')

    def test_partial_outage(self):
        async def run():
            def handle(req):
                return httpx.Response(200,content=rss(sample())) if 'rust' in req.url.host else httpx.Response(403)
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
                return await ingest(self.db,client)
        self.assertEqual(sorted(r['status'] for r in asyncio.run(run())),['failed'] * (len(SOURCES)-1) + ['ok'])
        self.assertEqual(self.totals()['n'],1)

    def test_preserve_edition_and_minimize(self):
        with TemporaryDirectory() as folder:
            path=Path(folder)/'edition.json'
            path.write_text('previous')
            self.assertRaises(ValueError,export,self.db,path)
            self.assertEqual(path.read_text(),'previous')
            persist(self.db,self.initial,self.rows,'secret-token',None)
            export(self.db,path)
            self.assertNotIn('secret-token',path.read_text())
            self.assertEqual(len(json.loads(path.read_text())['articles']),2)

    def test_timeouts(self):
        waits=[]
        async def run():
            async def sleep(n):
                waits.append(n)
            def timeout(req):
                raise httpx.ReadTimeout('expired')
            async with httpx.AsyncClient(transport=httpx.MockTransport(timeout)) as client:
                await fetch(client,SOURCES['Rust'],{},dict(attempts=0),sleep)
        self.assertRaises(httpx.ReadTimeout,asyncio.run,run())
        self.assertEqual(len(waits),2)
        self.assertTrue(0.4<=waits[0]<=0.6 and 0.8<=waits[1]<=1.0)

    def test_all_captured_publishers(self):
        fixtures = json.loads(Path('tests/feed-fixtures.json').read_text(encoding='utf8'))
        self.assertEqual(set(fixtures), set(SOURCES))
        for name, f in fixtures.items():
            with self.subTest(name=name):
                row, = normalize(name, f['xml'].encode())
                self.assertEqual((row['url'], row['published']), (f['url'], f['published']))
                self.assertEqual(set(row), set('url source title author digest published updated'.split()))

    def test_large_unsorted_history(self):
        for name, prefix in [('OpenAI', 'https://openai.com/index/'), ('Node.js', 'https://nodejs.org/en/blog/release/')]:
            def entry(i):
                return sample(str(i), str(i)).replace('https://blog.rust-lang.org/', prefix)
            old = ''.join(entry(i) for i in range(1499))
            new = entry(1500).replace('23 Dec', '24 Dec')
            rows = normalize(name, rss(old + new))
            self.assertEqual(len(rows), 20)
            self.assertEqual(rows[0]['title'], '1500')

    def test_reject_bad_items_without_losing_good_siblings(self):
        entries = [sample('Valid'), sample('Duplicate', 'one/?utm=abc'),
                   sample('Bad date', 'two').replace('Wed, 23 Dec 2026 00:00:00 GMT', 'never'),
                   sample('<b>nested</b>', 'three'), sample('&lt;img src=x&gt;', 'four'),
                   sample('bad', '%2e%2e/blog'), sample('bad', 'a/../b')]
        row, = normalize('Rust', rss(''.join(entries)))
        self.assertEqual(row['title'], 'Valid')
        for suffix in ['../feed.xml', '%2e%2e/private', 'a%2fb', 'foo//bar', 'a\\b']:
            self.assertRaises(ValueError, normalize, 'Rust', rss(sample(suffix=suffix)))
        for url in ['https://github.com/other/releases/tag/v1.0', 'https://github.com/anthropics/claude-code/issues/1',
                    'https://github.com@untrusted.invalid/anthropics/claude-code/releases/tag/v1.0']:
            self.assertRaises(ValueError, normalize, 'Anthropic Claude Code',
                              rss(sample().replace('https://blog.rust-lang.org/one', url)))

    def test_changelog_redirect_and_validator(self):
        feed = SOURCES['GitHub Changelog']
        destination = 'https://blog.github.com/changelog/feed/'
        async def run(target):
            calls = []
            def handle(req):
                calls.append(str(req.url))
                if len(calls) == 1:
                    return httpx.Response(301, headers={'Location':target})
                self.assertEqual(str(req.url), destination)
                return httpx.Response(304)
            async with httpx.AsyncClient(transport=httpx.MockTransport(handle),follow_redirects=True) as client:
                return await fetch(client,feed,dict(etag='old',modified=None),dict(attempts=0))
        self.assertEqual(asyncio.run(run(destination)), (None,'old',None))
        for url in [feed, 'http://blog.github.com/changelog/feed/', destination+'?foo',
                    'https://blog.github.com/private', 'https://invalid.example/changelog/feed/']:
            self.assertRaises(ValueError, asyncio.run, run(url))

    def test_first_outage_and_retained_metadata(self):
        fixtures = json.loads(Path('tests/feed-fixtures.json').read_text(encoding='utf8'))
        async def run(bad):
            def handler(req):
                name = next(n for n, url in SOURCES.items() if str(req.url) == url)
                return httpx.Response(403) if name == bad else httpx.Response(200, content=fixtures[name]['xml'].encode())
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                return await ingest(self.db,client)
        with TemporaryDirectory() as folder:
            path = Path(folder)/'edition.json'
            for bad, expected in [('OpenAI',len(SOURCES)-1), ('React',len(SOURCES)), (None,len(SOURCES))]:
                results = asyncio.run(run(bad))
                self.assertEqual(sum(r['status']=='failed' for r in results), int(bool(bad)))
                self.assertEqual(export(self.db,path),expected)
                sources = json.loads(path.read_text(encoding='utf8'))['sources']
                self.assertEqual([s['name'] for s in sources if s['failed']], [bad] if bad else [])
                if bad == 'React':
                    self.assertTrue(next(s for s in sources if s['name']==bad)['success'])
