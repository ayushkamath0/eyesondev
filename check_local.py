"""Produce readable raw test output plus a separate live database consistency check."""
from contextlib import redirect_stdout
from datetime import datetime
import json
from pathlib import Path
import unittest
from localdb import dsn
import psycopg
from psycopg.rows import dict_row

if __name__ == '__main__':
    Path('validation').mkdir(exist_ok=True)
    with open('validation/pipeline.txt', 'w', encoding='utf8') as stream, redirect_stdout(stream):
        suite = unittest.defaultTestLoader.loadTestsFromName('test_pipeline')
        result = unittest.TextTestRunner(stream=stream, verbosity=2).run(suite)
    if not result.wasSuccessful():
        raise SystemExit('See validation/pipeline.txt')
    data = json.loads(Path('public/edition.json').read_text(encoding='utf8'))
    with psycopg.connect(dsn(), row_factory=dict_row) as db:
        rows = db.execute("""SELECT source,count(*) AS rows,count(distinct url) AS unique_links,
                              count(distinct digest) AS distinct_digests
                              FROM articles GROUP BY source ORDER BY source""").fetchall()
        sql = db.execute("""SELECT url,title,author,published FROM articles""").fetchall()
    lookup = {r['url']:r for r in sql}
    assert len({a['url'] for a in data['articles']})==len(data['articles'])
    for a in data['articles']:
        row = lookup[a['url']]
        assert row['title']==a['title']
        assert row['published'].timestamp()==datetime.fromisoformat(a['published']).timestamp()
    summary = dict(tables=rows, verified_export=len(data['articles']),
                   plans=sum('project' in a for a in data['articles']),tests=result.testsRun)
    print(summary)
    Path('validation/database.json').write_text(json.dumps(summary,indent=2))
