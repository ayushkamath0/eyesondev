"""collector.py - tech sources, URL validation, noise stripping and partitioning.

Responsibilities
* ``Source`` catalogue  - the fan-out unit: one task is created per source.
* ``FeedClient``        - fetches one page of a source. Two back-ends:
                            - simulated: deterministic, offline, with realistic latency,
                              cross-posted stories, near-duplicates, junk URLs, foreign-language
                              items, flaky servers (so retries / idempotency are exercised);
                            - live: real RSS/Atom over HTTPS (``--live``), falling back to the
                              simulation *per source* if the network or TLS fails.
* ``normalize``         - validates + canonicalises the URL, strips HTML noise, builds the
                          article record with its atomic-insert keys and its hash partition.
* ``partition_for``     - Partition = hash(article ID) mod 8  (stable md5, NOT Python's
                          per-process randomised ``hash()``, so partitions survive restarts).
"""

from __future__ import annotations

import asyncio
import hashlib
import html
import random
import re
import ssl
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zlib
from dataclasses import dataclass
from typing import Optional
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

NUM_PARTITIONS = 8
HOT_POOL = 250          # stories that get cross-posted by many sources


# =============================================================================
# Partitioning
# =============================================================================
def partition_for(article_id: str, num_partitions: int = NUM_PARTITIONS) -> int:
    """Hash partition formula:  Partition = hash(article ID) mod 8."""
    digest = hashlib.md5(article_id.encode("utf-8")).digest()
    return int.from_bytes(digest, "big") % num_partitions


# =============================================================================
# Sources
# =============================================================================
@dataclass(frozen=True)
class Source:
    name: str
    host: str                      # rate limiting is keyed by host ("partition by source")
    index: int
    url: Optional[str] = None      # real feed URL (used by --live); None = simulated only
    latency: tuple = (0.3, 1.1)    # simulated seconds per page request
    pages: int = 2
    weight: float = 0.3            # editorial weight used by the relevance score
    permanently_down: bool = False


# Minimum seconds between two requests to the same host (the "per-publisher rate limit").
HOST_RATE_LIMITS = {
    "dev.to": 0.07, "medium.com": 0.09, "reddit.com": 0.11, "github.com": 0.06,
    "hashnode.com": 0.05, "lobste.rs": 0.08,
}
DEFAULT_RATE_LIMIT = 0.03

_REAL_FEEDS = [
    ("Hacker News", "news.ycombinator.com", "https://news.ycombinator.com/rss", 0.6),
    ("Lobsters", "lobste.rs", "https://lobste.rs/rss", 0.55),
    ("GitHub Blog", "github.blog", "https://github.blog/feed/", 0.5),
    ("Real Python", "realpython.com", "https://realpython.com/atom.xml", 0.45),
    ("AWS News Blog", "aws.amazon.com", "https://aws.amazon.com/blogs/aws/feed/", 0.45),
    ("Rust Blog", "blog.rust-lang.org", "https://blog.rust-lang.org/feed.xml", 0.5),
    ("Cloudflare Blog", "blog.cloudflare.com", "https://blog.cloudflare.com/rss/", 0.5),
    ("Dev.to", "dev.to", "https://dev.to/feed", 0.35),
]
_FAMILIES = [
    ("dev.to/t/{t}", "dev.to", ["python", "rust", "ai", "devops", "webdev", "security", "cloud", "career", "golang", "testing", "kubernetes", "opensource"]),
    ("medium/tag/{t}", "medium.com", ["programming", "machine-learning", "cybersecurity", "cloud-computing", "software-engineering", "data-science", "devops", "javascript"]),
    ("reddit/r/{t}", "reddit.com", ["programming", "python", "rust", "devops", "netsec", "machinelearning", "aws", "webdev", "golang", "linux"]),
    ("github/trending/{t}", "github.com", ["python", "rust", "typescript", "go", "java", "cpp", "zig", "kotlin"]),
    ("hashnode/{t}", "hashnode.com", ["backend", "frontend", "ai", "cloud", "security", "devops"]),
    ("lobsters/t/{t}", "lobste.rs", ["compilers", "performance", "security", "databases", "osdev", "practices"]),
]


def build_sources(count: int, chaos: bool = False) -> list:
    """Return ``count`` sources: real feeds first, then synthetic channels that share
    publisher hosts (so the per-host rate limiter has real work to do)."""
    sources: list = []

    def add(name: str, host: str, url: Optional[str], weight: float) -> None:
        idx = len(sources)
        r = random.Random(f"source-{idx}")
        lat = (0.15 + 0.25 * r.random(), 0.4 + 0.8 * r.random())
        sources.append(Source(name=name, host=host, index=idx, url=url, latency=lat, weight=weight))

    for name, host, url, weight in _REAL_FEEDS[:count]:
        add(name, host, url, weight)
    round_no = 0
    while len(sources) < count:
        progressed = False
        for pattern, host, topics in _FAMILIES:
            if round_no >= len(topics):
                continue
            progressed = True
            name = pattern.format(t=topics[round_no])
            add(name, host, None, 0.2 + 0.3 * random.Random(name).random())
            if len(sources) >= count:
                break
        round_no += 1
        if not progressed:                       # catalogue exhausted: cycle with a suffix
            for k, (pattern, host, topics) in enumerate(_FAMILIES * 40):
                if len(sources) >= count:
                    break
                name = pattern.format(t=topics[k % len(topics)]) + f"#{len(sources)}"
                add(name, host, None, 0.25)
    if chaos and sources:
        last = sources[-1]
        sources[-1] = Source(**{**last.__dict__, "name": last.name + " (DOWN)", "permanently_down": True})
    return sources


# =============================================================================
# URL validation / canonicalisation / noise stripping
# =============================================================================
_TRACKING = re.compile(r"^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|ref_src|source|campaign)$", re.I)
_PRIVATE_HOST = re.compile(r"^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)")


def validate_url(url) -> tuple:
    """Return (ok, reason). Only public http(s) URLs with a dotted host are accepted."""
    if not url or not isinstance(url, str) or not url.strip():
        return False, "empty_url"
    url = url.strip()
    if len(url) > 2048:
        return False, "too_long"
    if re.search(r"\s", url):
        return False, "whitespace"
    try:
        parts = urlsplit(url)
    except ValueError:
        return False, "malformed"
    if parts.scheme.lower() not in ("http", "https"):
        return False, "bad_scheme"
    host = (parts.hostname or "").lower()
    if not host or "." not in host:
        return False, "bad_host"
    if _PRIVATE_HOST.match(host):
        return False, "private_host"
    return True, ""


def canonicalize_url(url: str) -> str:
    """Normalise a URL so cross-posts of the same page collapse to one content key:
    https, lower-case host without ``www.``, no fragment, no tracking parameters,
    sorted query string, no trailing slash."""
    parts = urlsplit(url.strip())
    host = (parts.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    if parts.port and parts.port not in (80, 443):
        host = f"{host}:{parts.port}"
    query = urlencode(sorted((k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if not _TRACKING.match(k)))
    path = parts.path.rstrip("/") or "/"
    return urlunsplit(("https", host, path, query, ""))


_BLOCKS = re.compile(r"<(script|style|nav|aside|footer|iframe|noscript|form)\b.*?</\1\s*>", re.I | re.S)
_AD_DIV = re.compile(r"<div[^>]*class=['\"][^'\"]*\b(ad|ads|sponsor|promo|newsletter)\b[^'\"]*['\"][^>]*>.*?</div>", re.I | re.S)
_COMMENT = re.compile(r"<!--.*?-->", re.S)
_BREAKS = re.compile(r"</?(p|br|div|li|h[1-6]|tr)\b[^>]*>", re.I)
_TAGS = re.compile(r"<[^>]+>")
_BOILER = re.compile(
    r"(subscribe to (our|the) newsletter|read more\.?|click here|sponsored:?[^.]*\.?|advertisement|"
    r"accept (all )?cookies|continue reading|share on (twitter|facebook|linkedin)|all rights reserved|comments?\s*url:?)",
    re.I,
)


def strip_noise(raw: str, limit: int = 700) -> str:
    """Remove scripts, ads, tags, entities and boilerplate; return clean plain text."""
    if not raw:
        return ""
    text = _COMMENT.sub(" ", raw)
    text = _AD_DIV.sub(" ", text)
    text = _BLOCKS.sub(" ", text)
    text = _BREAKS.sub(" ", text)
    text = _TAGS.sub(" ", text)
    text = html.unescape(text)
    text = _BOILER.sub(" ", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text


def clean_title(raw) -> str:
    if not raw:
        return ""
    text = html.unescape(_TAGS.sub(" ", str(raw)))
    return re.sub(r"\s+", " ", text).strip()[:200]


_TITLE_NOISE = {"show", "hn", "ask", "the", "a", "an", "tl", "dr"}


def title_fingerprint(title: str) -> str:
    """Near-duplicate key: same words (any case/punctuation/'Show HN:' prefix) => same key."""
    tokens = [t for t in re.findall(r"[a-z0-9]+", title.lower()) if t not in _TITLE_NOISE]
    return hashlib.sha1(" ".join(tokens).encode()).hexdigest()[:16]


def normalize(source: Source, raw: dict, now: Optional[float] = None) -> tuple:
    """Raw feed item -> (article dict | None, reject_reason | None)."""
    now = now if now is not None else time.time()
    ok, reason = validate_url(raw.get("url"))
    if not ok:
        return None, reason
    title = clean_title(raw.get("title"))
    if not title:
        return None, "empty_title"
    url = canonicalize_url(raw["url"])
    digest = hashlib.sha256(url.encode("utf-8")).hexdigest()
    article_id = digest[:16]
    body = strip_noise(raw.get("description") or "") or title
    return {
        "article_id": article_id,
        "content_key": digest,                       # UNIQUE: atomic de-duplication
        "title_key": title_fingerprint(title),
        "source": source.name,
        "url": url,
        "title": title,
        "body": body,
        "published_at": raw.get("published") or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        "fetched_at": now,
        "part_no": partition_for(article_id),
        "src_w": source.weight,                      # not stored; used by relevance scoring
    }, None


# =============================================================================
# Simulated content
# =============================================================================
_TOPICS = {
    "AI/ML": dict(
        w=22, orgs=["Anthropic", "OpenAI", "Mistral", "Hugging Face", "DeepMind", "Meta AI", "Cohere"],
        things=["open-weight LLM", "retrieval-augmented generation pipeline", "agent framework", "fine-tuning toolkit",
                "embedding model", "inference server", "vector database"],
        feats=["4x faster inference", "a 1M-token context window", "LoRA fine-tuning on a laptop", "a built-in evaluation harness",
               "quantized GPU kernels", "new tool-use benchmarks"]),
    "Cloud Infra": dict(
        w=14, orgs=["AWS", "Google Cloud", "Azure", "Cloudflare", "Fly.io"],
        things=["serverless runtime", "Kubernetes autoscaler", "object storage tier", "edge function platform", "managed Postgres service"],
        feats=["cold starts under 10 ms", "per-second billing", "automatic multi-region failover", "50% lower egress cost"]),
    "DevOps": dict(
        w=10, orgs=["GitHub", "GitLab", "HashiCorp", "Docker", "Grafana Labs"],
        things=["CI runner", "container build cache", "Terraform provider", "observability stack", "GitHub Actions workflow engine"],
        feats=["3x faster pipelines", "reproducible builds", "zero-config tracing", "policy-as-code checks"]),
    "Cybersecurity": dict(
        w=12, orgs=["Google Project Zero", "CISA", "Snyk", "Mandiant", "the OpenSSF"],
        things=["OpenSSH", "a popular npm package", "a VPN appliance", "the Linux kernel", "a widely used CI plugin", "OpenSSL"],
        feats=["hardware-backed authentication", "automatic dependency patching", "memory-safe rewrites", "a new phishing-resistant login flow"]),
    "Software Dev": dict(
        w=14, orgs=["the Python team", "the Rust project", "the Go team", "Microsoft", "JetBrains"],
        things=["Python JIT compiler", "Rust async runtime", "TypeScript type checker", "Go standard library module", "package manager"],
        feats=["free-threaded builds", "structured concurrency", "faster startup", "better compiler diagnostics"]),
    "Web": dict(
        w=8, orgs=["Vercel", "Chrome", "Svelte", "the React team", "Mozilla"],
        things=["frontend framework", "JavaScript bundler", "CSS feature", "WebAssembly runtime", "browser API"],
        feats=["partial hydration", "container queries", "sub-millisecond rebuilds", "streaming server rendering"]),
    "Data": dict(
        w=8, orgs=["DuckDB Labs", "Databricks", "Snowflake", "the Apache Arrow project", "ClickHouse"],
        things=["columnar query engine", "SQL stream processor", "lakehouse table format", "Postgres extension"],
        feats=["vectorized execution", "incremental materialized views", "10x faster Parquet scans", "zero-copy reads"]),
    "Systems/Perf": dict(
        w=9, orgs=["the Linux kernel community", "LLVM", "NVIDIA", "Intel", "the Zig project"],
        things=["io_uring scheduler", "GPU kernel library", "lock-free queue", "memory allocator", "parallel garbage collector"],
        feats=["lower tail latency", "linear multicore scaling", "SIMD acceleration", "NUMA-aware scheduling"]),
    "Career/OSS": dict(
        w=3, orgs=["GitHub", "the CNCF", "Stack Overflow", "the Linux Foundation"],
        things=["open-source maintainer survey", "internship hiring report", "developer career study", "mentorship programme"],
        feats=["record student participation", "new funding for maintainers", "remote-first hiring trends"]),
}
_TOPIC_NAMES = list(_TOPICS)
_TOPIC_WEIGHTS = [_TOPICS[t]["w"] for t in _TOPIC_NAMES]

_TITLES = [
    "{org} ships {thing} with {feat}", "{org}'s new {thing}: {feat}", "How we built a {thing} with {feat}",
    "Show HN: A {thing} with {feat}", "Benchmarking the {thing}: {feat}", "Why {org} bet on {feat} for its {thing}",
    "{thing} update brings {feat}",
]
_SEC_TITLES = [
    "Critical vulnerability {cve} found in {thing}", "Zero-day {cve} in {thing} actively exploited",
    "{org} warns of {cve}: remote code execution in {thing}", "Supply-chain attack targets {thing}, patch {cve} now",
]
_SENT_A = [
    "{org} announced the update on Tuesday, saying that it is designed to help developers build and ship the {thing} at scale.",
    "In a blog post, {org} explained that the new {thing} is now available to all users and that the documentation has been updated.",
    "{org} released the {thing} this week, and the team said it has been tested with several large production deployments.",
]
_SENT_B = [
    "According to the maintainers, {feat} makes it easier for teams to deliver reliable software with fewer moving parts.",
    "The headline change is {feat}, which the authors say was the most requested feature from the community.",
    "Engineers who tried the preview said that {feat} was the most noticeable improvement in their daily work.",
]
_SENT_C = [
    "Early adopters report that the migration was straightforward, and the project is open to feedback and contributions.",
    "The release is available now, and a detailed guide explains how to upgrade existing projects.",
    "More benchmarks and a full changelog will be published in the coming weeks, according to the announcement.",
]
_SENT_SEC = [
    "Researchers warned that the flaw is being actively exploited and urged all teams to apply the patch immediately.",
    "The vulnerability allows remote code execution and affects thousands of deployments around the world.",
]
_NOISE = [
    "<script>trackPageView('home');</script>", "<div class='ad'>Sponsored: try CloudBox free for 30 days</div>",
    "<p>Subscribe to our newsletter</p>", "<nav><a href='/'>Home</a> <a href='/about'>About</a></nav>",
    "<!-- cache: hit -->", "<p>Read more</p>", "<footer>All rights reserved</footer>",
]
_HOSTS = ["bytebeat.example", "kernelnotes.example", "cloudcurrent.example", "infosec-daily.example", "pydigest.example",
          "rustacean.example", "stack-weekly.example", "devwire.example", "datadrift.example", "webdispatch.example"]
_FOREIGN = [
    ("es", "La nueva versión del framework permite a los desarrolladores crear aplicaciones más rápidas con una mejor seguridad para los equipos.",
     "Nueva versión del framework para desarrolladores"),
    ("de", "Die neue Version des Frameworks ermöglicht es den Entwicklern, schnellere Anwendungen mit besserer Sicherheit für die Teams zu bauen.",
     "Neue Version des Frameworks für Entwickler"),
    ("fr", "La nouvelle version du framework permet aux développeurs de créer des applications plus rapides avec une meilleure sécurité pour les équipes.",
     "Nouvelle version du framework pour les développeurs"),
    ("pt", "A nova versão do framework permite que os desenvolvedores criem aplicações mais rápidas com melhor segurança para as equipes.",
     "Nova versão do framework para os desenvolvedores"),
    ("ja", "新しいバージョンでは、開発者がより速いアプリケーションを構築できるようになりました。チーム向けのセキュリティも向上しています。",
     "開発者向けの新しいフレームワークのバージョン"),
]


_ARTICLE_FIXES = (("the the ", "the "), ("the a ", "a "), ("its the ", "the "), ("its a ", "a "), ("for a a ", "for a "))


def _tidy(text: str) -> str:
    """Fix 'the the X' / 'its a X' produced by template substitution; capitalise the first letter."""
    for bad, good in _ARTICLE_FIXES:
        text = text.replace(bad, good)
    return text[:1].upper() + text[1:]


def _slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60]


def make_story(story_id: int) -> dict:
    """Deterministic story: the same id always yields the same title/url/body, so two
    sources that 'cross-post' story N really do publish the identical article."""
    rng = random.Random(f"eod-story-{story_id}")
    host = rng.choice(_HOSTS)
    if rng.random() < 0.05:                                      # foreign-language item
        _, sentence, title = rng.choice(_FOREIGN)
        title = f"{title} #{story_id}"
        body = f"<p>{sentence}</p><p>{sentence}</p>"
        topic = "Foreign"
    else:
        topic = rng.choices(_TOPIC_NAMES, weights=_TOPIC_WEIGHTS)[0]
        spec = _TOPICS[topic]
        org, thing, feat = rng.choice(spec["orgs"]), rng.choice(spec["things"]), rng.choice(spec["feats"])
        sentences = [rng.choice(_SENT_A), rng.choice(_SENT_B), rng.choice(_SENT_C)]
        if topic == "Cybersecurity" and rng.random() < 0.35:
            cve = f"CVE-{rng.randint(2024, 2026)}-{rng.randint(1000, 49999)}"
            title = rng.choice(_SEC_TITLES).format(cve=cve, thing=thing, org=org)
            sentences.insert(1, rng.choice(_SENT_SEC))
        else:
            title = rng.choice(_TITLES).format(org=org, thing=thing, feat=feat)
            if rng.random() < 0.8:                       # version tag keeps unrelated headlines distinct
                title += f" (v{rng.randint(1, 19)}.{rng.randint(0, 40)})"
        title = _tidy(title)
        sentences = [_tidy(s.format(org=org, thing=thing, feat=feat)) for s in sentences]
        parts = [f"<p>{s}</p>" for s in sentences]
        for noise in rng.sample(_NOISE, 3):
            parts.insert(rng.randint(0, len(parts)), noise)
        body = "<div class='post'>" + "".join(parts).replace(" & ", " &amp; ") + "</div>"
    url = f"https://{host}/{rng.choice(['news', 'posts', 'blog', 'a'])}/{_slug(title)}-{story_id}"
    return {"title": title, "url": url, "description": body, "topic": topic}


_BAD_URLS = ["javascript:alert(1)", "ftp://files.example/readme", "not a url", "http://", "https://localhost/admin",
             "", "https://nohost/page", "https://192.168.1.10/internal", "mailto:editor@example.com"]


def _url_variant(rng: random.Random, url: str) -> str:
    """Same page, different spelling: tracking params / http / www / trailing slash."""
    choice = rng.random()
    if choice < 0.35:
        return url + ("&" if "?" in url else "?") + f"utm_source={rng.choice(['rss', 'twitter', 'newsletter'])}&utm_medium=social"
    if choice < 0.5:
        return url.replace("https://", "http://www.", 1)
    if choice < 0.65:
        return url + "/"
    if choice < 0.75:
        return url + "#comments"
    return url


def simulated_items(seed: int, source: Source, page: int, count: int = 10) -> list:
    """Deterministic raw items for one page of one source."""
    rng = random.Random(f"{seed}|{source.name}|{page}")
    items = []
    for k in range(count):
        roll = rng.random()
        if roll < 0.04:                                                      # junk URL
            story = make_story(10_000 + zlib.crc32(f"{source.name}|{page}|{k}".encode()) % 9_000_000)
            story["url"] = rng.choice(_BAD_URLS)
        elif roll < 0.24:                                                    # cross-post of a hot story
            story = make_story(rng.randint(1, HOT_POOL))
            story = {**story, "url": _url_variant(rng, story["url"])}
        elif roll < 0.31:                                                    # near-duplicate: same title, new URL
            base = make_story(rng.randint(1, HOT_POOL))
            title = rng.choice([base["title"].upper(), "Show HN: " + base["title"], base["title"] + "!", base["title"].lower()])
            story = {**base, "title": title, "url": f"https://{rng.choice(_HOSTS)}/mirror/{_slug(base['title'])}-{rng.randint(1, 10**6)}"}
        else:                                                                # unique story
            story = make_story(10_000 + zlib.crc32(f"{seed}|{source.name}|{page}|{k}".encode()) % 9_000_000)
        items.append({"title": story["title"], "url": story["url"], "description": story["description"],
                      "published": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
    return items


# =============================================================================
# Live feeds (RSS 2.0 + Atom)
# =============================================================================
class TransientFetchError(Exception):
    """Retryable failure (HTTP 5xx, timeout, connection reset)."""


class LiveFetchError(Exception):
    """Live feed could not be fetched/parsed (network blocked, TLS problem, bad XML)."""


def _ssl_context() -> ssl.SSLContext:
    """Verified TLS context. Uses certifi's bundle when installed - this fixes the very
    common 'CERTIFICATE_VERIFY_FAILED' error of python.org builds on macOS."""
    try:
        import certifi  # type: ignore
        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        return ssl.create_default_context()


def parse_feed(data: bytes, limit: int = 20) -> list:
    root = ET.fromstring(data)
    atom = "{http://www.w3.org/2005/Atom}"
    content = "{http://purl.org/rss/1.0/modules/content/}encoded"

    def first(el, *names):
        for name in names:
            found = el.find(name)
            if found is not None and (found.text or "").strip():
                return found.text.strip()
        return ""

    items = []
    for it in root.iter("item"):                                  # RSS 2.0
        items.append({"title": first(it, "title"), "url": first(it, "link"),
                      "description": first(it, content, "description"), "published": first(it, "pubDate")})
    for en in root.iter(atom + "entry"):                          # Atom
        href = ""
        for link in en.findall(atom + "link"):
            if link.get("rel", "alternate") == "alternate" and link.get("href"):
                href = link.get("href")
                break
        items.append({"title": first(en, atom + "title"), "url": href,
                      "description": first(en, atom + "content", atom + "summary"),
                      "published": first(en, atom + "updated", atom + "published")})
    return items[:limit]


def fetch_live_sync(url: str, timeout: float = 6.0) -> list:
    req = urllib.request.Request(url, headers={
        "User-Agent": "EyesOnDev/1.0 (university parallel-processing project)",
        "Accept": "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_ssl_context()) as resp:
            data = resp.read(2_000_000)
        return parse_feed(data)
    except urllib.error.URLError as exc:
        reason = getattr(exc, "reason", exc)
        if isinstance(reason, ssl.SSLCertVerificationError):
            raise LiveFetchError("TLS certificate verification failed (macOS: run 'Install Certificates.command' "
                                 "or `pip install certifi`)") from exc
        raise LiveFetchError(str(reason)) from exc
    except (ET.ParseError, OSError, ValueError) as exc:
        raise LiveFetchError(f"{type(exc).__name__}: {exc}") from exc


class FeedClient:
    """Fetches one page of one source (async). Network waits are simulated with
    ``asyncio.sleep`` or performed in a thread (live), so hundreds can overlap on a single
    event loop - this is *concurrency* for I/O-bound work."""

    def __init__(self, seed: int = 7, live: bool = False, speed: float = 1.0,
                 flaky_pct: float = 0.12, timeout: float = 6.0, metrics=None) -> None:
        self.seed, self.live, self.speed = seed, live, max(speed, 0.01)
        self.flaky_pct, self.timeout, self.metrics = flaky_pct, timeout, metrics
        self._live_state: dict = {}          # source name -> "ok" | "fallback"

    def _flaky_failures(self, source: Source) -> int:
        """How many initial attempts fail for this source (0 = healthy). Deterministic."""
        h = zlib.crc32(f"{self.seed}|flaky|{source.name}".encode())
        if (h % 1000) / 1000.0 < self.flaky_pct:
            return 1 + (h >> 10) % 2           # fails the 1st (and sometimes 2nd) attempt
        return 0

    async def fetch_page(self, source: Source, page: int, attempt: int) -> list:
        if self.live and source.url and self._live_state.get(source.name) != "fallback":
            if page > 0:
                return []                              # a live feed is fetched in one request
            try:
                items = await asyncio.to_thread(fetch_live_sync, source.url, self.timeout)
                if not self._live_state.get(source.name) and self.metrics:
                    self.metrics.live_ok += 1
                self._live_state[source.name] = "ok"
                return items
            except LiveFetchError as exc:
                self._live_state[source.name] = "fallback"
                if self.metrics:
                    self.metrics.live_fallback += 1
                    self.metrics.log("warn", f"live feed '{source.name}' failed ({str(exc)[:60]}) -> simulated fallback")
        rng = random.Random(f"{self.seed}|lat|{source.name}|{page}|{attempt}")
        await asyncio.sleep(rng.uniform(*source.latency) / self.speed)
        if source.permanently_down:
            raise TransientFetchError(f"{source.name}: connection refused")
        if page == 0 and attempt <= self._flaky_failures(source):
            raise TransientFetchError(f"{source.name}: HTTP 503 (attempt {attempt})")
        return simulated_items(self.seed, source, page)
