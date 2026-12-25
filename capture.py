"""Optional private capture for controlled benchmarks. Never included in builds."""
import asyncio
import hashlib
import json
from pathlib import Path
from time import perf_counter

import httpx

from feeds import SOURCES, normalize, fetch


async def capture():
    async with httpx.AsyncClient(trust_env=False, timeout=12) as client:
        async def one(source, url):
            stats = dict(source=source, attempts=0)
            start = perf_counter()
            try:
                data, _, _ = await fetch(client, url, {}, stats)
                stats.update(bytes=len(data), sha256=hashlib.sha256(data).hexdigest(),
                             seconds=perf_counter()-start)
                Path('.local', source+'.xml').write_bytes(data)
                items = normalize(source, data)
                stats['entries'] = len(items)
                print(source, items[0], flush=True)
            except Exception as exc:
                print(source, repr(exc))
                stats['error'] = type(exc).__name__
            return stats
        report = await asyncio.gather(*(one(*entry) for entry in SOURCES.items()))
        print(report)
        Path('.local/capture.json').write_text(json.dumps(report, indent=2))


if __name__ == '__main__':
    asyncio.run(capture())
