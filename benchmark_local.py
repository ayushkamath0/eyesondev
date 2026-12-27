"""Controlled HTTP replay through the real parser and database. Standalone verification in verify.mjs."""
import asyncio
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import platform
from threading import Thread
import time

import httpx
from urllib.parse import unquote
from feeds import SOURCES
from refresh import ingest
from test_pipeline import isolated


DELAY = 0.12
MODES = ['sequential', 'concurrent', 'processes']


async def benchmark():
    bodies = {name: Path('.local', name+'.xml').read_bytes() for name in SOURCES}
    captures = json.loads(Path('.local/capture.json').read_text())
    for entry in captures:
        assert sha256(bodies[entry['source']]).hexdigest() == entry['sha256']
    expected = sum(entry['entries'] for entry in captures)

    class Replay(BaseHTTPRequestHandler):
        def do_GET(self):
            body = bodies[unquote(self.path[1:])]
            time.sleep(DELAY)
            self.send_response(200)
            self.send_header('Content-Type', 'application/xml')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    trials = []
    with ThreadingHTTPServer(('127.0.0.1',0), Replay) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        urls = {name:f'http://127.0.0.1:{server.server_port}/{name}' for name in SOURCES}
        try:
            for pair in range(6):
                for mode in MODES[pair%3:]+MODES[:pair%3]:
                    with isolated() as (db,_):
                        version = db.info.server_version
                        async with httpx.AsyncClient(trust_env=False,timeout=8) as client:
                            start = time.perf_counter()
                            pool = ProcessPoolExecutor(3) if mode=='processes' else None
                            try:
                                results = await ingest(db,client,mode!='sequential',pool,urls)
                            finally:
                                if pool:
                                    pool.shutdown()
                            elapsed = time.perf_counter()-start
                            truth = db.execute("""SELECT count(*) AS n, count(distinct url) AS unique_urls,
                                md5(string_agg(digest,',' ORDER BY url)) AS fingerprint FROM articles""").fetchone()
                            assert truth['n']==truth['unique_urls']==expected
                            assert sum(r['changed'] for r in results)==expected
                            second = await ingest(db,client,True,None,urls)
                            after = db.execute("SELECT count(*) AS n FROM articles").fetchone()['n']
                            assert after==expected and all(r['status']=='ok' and not r['changed'] for r in second)
                            trials.append(dict(pair=pair,mode=mode,seconds=elapsed,rows_per_second=expected/elapsed,
                                              feeds=results,sql=truth,recheck=second,after=after))
                            print(pair,mode,round(elapsed,4),flush=True)
        finally:
            server.shutdown()
    assert len({t['sql']['fingerprint'] for t in trials})==1
    report=dict(delay=DELAY,python=platform.python_version(),os=platform.platform(),cpu=platform.processor(),
                logical_cpus=os.cpu_count(),postgres=version,httpx=httpx.__version__,inputs=captures,trials=trials)
    Path('validation').mkdir(exist_ok=True)
    Path('validation/replay.json').write_text(json.dumps(report,indent=2))


if __name__=='__main__':
    asyncio.run(benchmark())
