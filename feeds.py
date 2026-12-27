"""Anonymous official feeds only. Retain metadata and discard publisher markup."""
import asyncio
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from hashlib import sha256
import json
import random
import re
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin

import httpx
from defusedxml import ElementTree as ET

PUBLISHERS = json.loads(Path(__file__).with_name('publishers.json').read_text(encoding='utf8'))
SOURCES = {name: p['feed'] for name, p in PUBLISHERS.items()}
REDIRECTS = {p['feed']: p.get('redirects', []) for p in PUBLISHERS.values()}
RETRYABLE = {408, 429, 500, 502, 503, 504}
LIMIT = 12 * 1024 * 1024
SCAN_LIMIT = 5000


def date(text):
    try:
        value = datetime.fromisoformat(text)
    except ValueError:
        value = parsedate_to_datetime(text)
        if value.tzinfo is None and text.endswith('-0000'):
            value = value.replace(tzinfo=UTC)
    if value.tzinfo is None:
        raise ValueError("Feed timestamp is ambiguous")
    value = value.astimezone(UTC)
    if value.year < 1970 or value > datetime.now(UTC) + timedelta(days=1):
        raise ValueError("Feed timestamp outside plausible range")
    return value.isoformat()


def canonical(source, href):
    p = PUBLISHERS[source]
    if len(href) > 2048 or re.search(r'[\s\\\x00-\x1f]', href):
        return
    # Match literal HTTPS origins and path boundaries before dropping tracking queries.
    path = href.split('?', 1)[0].split('#', 1)[0].removesuffix('/')
    for prefix in [p['prefix'], *p.get('aliases', [])]:
        if not path.startswith(prefix):
            continue
        tail = path[len(prefix):]
        if (len(tail) <= 360 and re.fullmatch(r'[A-Za-z0-9_~-][A-Za-z0-9._~-]*(?:/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*', tail)
                and re.fullmatch(p.get('path', '.+'), tail)):
            return p['prefix'] + tail + ('/' if p.get('slash') and not tail.endswith('.html') else '')


def plain(text):
    return len(text) <= 300 and not re.search(r'[<>@\x00-\x1f\u202a-\u202e\u2066-\u2069]', text)


def parse_item(source, entry):
    def field(key):
        node = entry.find('{*}' + key)
        if node is None or len(node):
            return ''
        return ' '.join((node.text or '').split())

    href = next((a.get('href') for a in entry.findall('{*}link')
                 if a.get('rel', 'alternate') == 'alternate' and a.get('href')), field('link'))
    link = canonical(source, href)
    title = field('title')
    if not link or not title or not plain(title):
        return
    published = date(field('published') or field('pubDate') or field('date') or field('updated'))
    updated = date(field('updated') or published)
    author = ', '.join(' '.join(a.text.split()) for a in entry.findall('{*}author/{*}name')
                       if a.text) or field('creator') or field('author')
    if not plain(author):
        author = ''
    return dict(source=source, url=link, title=title, author=author,
                published=published, updated=updated)


def normalize(source, xml):
    if len(xml) > LIMIT:
        raise ValueError('Feed too large')
    rows = {}
    stack = []
    scanned = 0
    for event, entry in ET.iterparse(BytesIO(xml), events=('start', 'end'), forbid_dtd=True):
        if event == 'start':
            stack.append(entry.tag.split('}')[-1])
            if len(stack) > 48:
                raise ValueError('XML nesting limit')
            continue
        if stack in (['feed', 'entry'], ['rss', 'channel', 'item']):
            scanned += 1
            try:
                item = parse_item(source, entry)
            except (ValueError, TypeError, OverflowError, IndexError):
                item = None
            entry.clear()
            if item:
                link = item['url']
                if link not in rows or rows[link]['updated'] < item['updated']:
                    rows[link] = item
            if scanned >= SCAN_LIMIT:
                break
        stack.pop()
    if not rows:
        raise ValueError('No usable entries')
    limit = PUBLISHERS[source].get('limit', 20)
    latest = sorted(rows.values(), key=lambda a: (a['published'], a['url']), reverse=True)[:limit]
    for item in latest:
        item['digest'] = sha256(json.dumps(item, sort_keys=True).encode()).hexdigest()
    return latest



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
                target = url
                visited = {url}
                while True:
                    async with client.stream('GET', target, headers=headers, follow_redirects=False) as response:
                        stats['http'] = response.status_code
                        if response.status_code in (301, 302, 303, 307, 308):
                            target = urljoin(target, response.headers.get('location', ''))
                            if target in visited or target not in REDIRECTS.get(url, []):
                                raise ValueError("Unapproved feed redirect")
                            visited.add(target)
                            continue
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
