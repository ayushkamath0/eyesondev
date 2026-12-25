"""Anonymous official feeds only. Retain metadata and discard publisher markup."""
import asyncio
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from hashlib import sha256
import json
import random
import re
from urllib.parse import urlsplit

import httpx
from defusedxml import ElementTree as ET

SOURCES = {
    'Rust': 'https://blog.rust-lang.org/feed.xml',
    'Go': 'https://go.dev/blog/feed.atom',
    'Kubernetes': 'https://kubernetes.io/feed.xml',
}
RETRYABLE = {408, 429, 500, 502, 503, 504}
LIMIT = 12 * 1024 * 1024


def date(text):
    try:
        value = datetime.fromisoformat(text)
    except ValueError:
        value = parsedate_to_datetime(text)
    if value.tzinfo is None:
        raise ValueError("Feed timestamp is ambiguous")
    return value.astimezone(UTC).isoformat()


def normalize(source, xml):
    doc = ET.fromstring(xml, forbid_dtd=True)
    rows = {}
    for entry in doc.findall('{*}entry') + doc.findall('./channel/item'):
        def field(key):
            return ' '.join(entry.findtext('{*}' + key, '').split())

        href = next((a.get('href') for a in entry.findall('{*}link')
                     if a.get('rel', 'alternate') == 'alternate' and a.get('href')), field('link'))
        url = urlsplit(href)
        if (url.scheme != 'https' or url.netloc != urlsplit(SOURCES[source]).netloc
                or not url.path.startswith('/' if source == 'Rust' else '/blog/')
                or not re.fullmatch(r'/[a-zA-Z0-9._~%/-]+', url.path)
                or '..' in url.path):
            continue
        link = f'https://{url.netloc}{url.path.rstrip("/")}' + ('' if source == 'Go' else '/')
        title = field('title')
        if not title or len(title) > 500:
            raise ValueError("Missing or oversized title")
        published = date(field('published') or field('pubDate') or field('updated'))
        author = ', '.join(' '.join(a.text.split()) for a in entry.findall('{*}author/{*}name')
                           if a.text) or field('creator') or field('author')
        if '@' in author or len(author) > 500:
            author = ''
        item = dict(source=source, url=link, title=title, author=author,
                    published=published, updated=date(field('updated') or published))
        item['digest'] = sha256(json.dumps(item, sort_keys=True).encode()).hexdigest()
        if link not in rows or rows[link]['updated'] < item['updated']:
            rows[link] = item
    if not rows:
        raise ValueError("No usable entries")
    if len(rows) > 250:
        raise ValueError('Feed entry limit exceeded')
    return list(rows.values())


def delay(value, attempt):
    if value:
        try:
            return max(0, int(value))
        except ValueError:
            try:
                return max(0, (parsedate_to_datetime(value) - datetime.now(UTC)).total_seconds())
            except (TypeError, ValueError, OverflowError):
                pass
    return 0.4 * 2 ** attempt + random.uniform(0, 0.2)


async def fetch(client, url, previous, stats, sleep=asyncio.sleep):
    headers = {'User-Agent': 'EyesOnDev/1.0 (+https://github.com/ayushkamath0/eyesondev)'}
    for key, name in [('etag', 'If-None-Match'), ('modified', 'If-Modified-Since')]:
        if previous.get(key):
            headers[name] = previous[key]
    for attempt in range(3):
        stats['attempts'] += 1
        try:
            async with asyncio.timeout(20):
                async with client.stream('GET', url, headers=headers) as response:
                    stats['http'] = response.status_code
                    if response.status_code == 304 and len(headers) > 1:
                        return None, previous['etag'], previous['modified']
                    response.raise_for_status()
                    data = bytearray()
                    async for chunk in response.aiter_bytes(65536):
                        data.extend(chunk)
                        if len(data) > LIMIT:
                            raise ValueError("Feed too large")
                    return bytes(data), response.headers.get('etag'), response.headers.get('last-modified')
        except (httpx.TransportError, TimeoutError, httpx.HTTPStatusError) as error:
            after = None
            if isinstance(error, httpx.HTTPStatusError):
                if error.response.status_code not in RETRYABLE:
                    raise
                after = error.response.headers.get('retry-after')
            wait = delay(after, attempt)
            if attempt == 2 or wait > 8:
                raise
            await sleep(wait)
