"""ai_pipeline.py - tiered, batched AI analysis.

                       +--------------------------+
 article batches  -->  | Tier 1  FAST PASS        |  cleanup, language check, tags, urgent flag
 (per partition)       +------------+-------------+
                                    | drop: near-duplicates, non-English   (cheap funnel)
                       +------------v-------------+
                       | Tier 2  STANDARD PASS    |  extractive summary + per-user relevance score
                       +------------+-------------+
                                    | keep: best relevance >= TIER3_THRESHOLD   (top-tier items only)
                       +------------v-------------+
                       | Tier 3  DEEP PASS        |  personalised project suggestions
                       +--------------------------+

Parallelism
* The ``run_tierN`` functions are module-level and pure, so a ``ProcessPoolExecutor``
  can run them in separate processes: **data parallelism** with true multi-core speedup (the
  GIL is not a problem because every worker is its own interpreter).
* ``_inference_cost`` stands in for a real model: a fixed per-batch setup cost plus a
  per-item cost. Because the fixed part is paid once per batch, *bigger batches are cheaper per
  article* - the "1,000 articles -> one batch transfer -> parallel inference" pattern.
* ``AIPipeline.process_batch`` is the async orchestrator that moves a batch through the tiers,
  writing each tier to SQLite under the run's version timestamp.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
import time
from collections import Counter
from typing import Optional

# =============================================================================
# Configuration
# =============================================================================
TIER3_THRESHOLD = 9.0       # best relevance needed for the deep pass (top-tier items only)
FEED_MIN_SCORE = 7.5        # minimum personalised score to appear in a user's feed

USER_PROFILES = {
    "user_dev_1": {
        "label": "ML-focused Python dev",
        "interests": {"AI/ML": 1.0, "Software Dev": 0.8, "Data": 0.6, "Systems/Perf": 0.4},
        "keywords": {"python", "llm", "inference", "embedding", "agent", "pytorch", "rag", "fine-tuning"},
    },
    "user_dev_2": {
        "label": "Cloud & security engineer",
        "interests": {"Cloud Infra": 1.0, "Cybersecurity": 0.95, "DevOps": 0.9, "Systems/Perf": 0.4},
        "keywords": {"kubernetes", "terraform", "aws", "vulnerability", "zero-day", "serverless", "observability"},
    },
    "user_dev_3": {
        "label": "Systems / Rust programmer",
        "interests": {"Systems/Perf": 1.0, "Software Dev": 0.85, "Web": 0.3, "Career/OSS": 0.3},
        "keywords": {"rust", "kernel", "compiler", "lock-free", "simd", "gpu", "allocator", "latency"},
    },
}

# =============================================================================
# Simulated model cost (CPU-bound stand-in for real inference)
# =============================================================================
# (fixed cost per batch, cost per item) in "hash units"; 1 unit ~ 0.3-0.5 microseconds.
_COSTS = {1: (3_000, 350), 2: (14_000, 2_200), 3: (30_000, 9_000)}


def _burn(units: int) -> None:
    """Deterministic CPU work (chained SHA-256). Runs in pure C calls, ~0.4 us/unit."""
    digest = b"eyesondev"
    sha = hashlib.sha256
    for _ in range(int(units)):
        digest = sha(digest).digest()


def _inference_cost(tier: int, items: int, work_scale: float) -> None:
    fixed, per_item = _COSTS[tier]
    _burn((fixed + per_item * items) * work_scale)


# =============================================================================
# Tier 1 helpers: cleanup, language, tags, urgency
# =============================================================================
_URL_IN_TEXT = re.compile(r"https?://\S+")
_EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿]")
_SENT_SPLIT = re.compile(r"(?<=[.!?。])\s+")


def cleanup_text(text: str, limit: int = 520) -> str:
    """Text-level cleanup (HTML was already removed by the collector): drop inline URLs
    and emoji, collapse whitespace, de-duplicate repeated sentences, trim on a sentence boundary."""
    text = _URL_IN_TEXT.sub(" ", text)
    text = _EMOJI.sub("", text)
    seen, sentences = set(), []
    for sent in _SENT_SPLIT.split(re.sub(r"\s+", " ", text).strip()):
        key = sent.lower().strip(" .")
        if key and key not in seen:
            seen.add(key)
            sentences.append(sent.strip())
    out = " ".join(sentences)
    if len(out) > limit:
        cut = out[:limit]
        end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
        out = cut[: end + 1] if end > limit // 2 else cut.rsplit(" ", 1)[0] + "…"
    return out


_STOP = {
    "en": {"the", "and", "of", "to", "in", "is", "that", "for", "it", "with", "as", "on", "was", "are", "this", "by", "be", "has", "have", "from", "said", "their", "its", "will", "can"},
    "es": {"la", "el", "de", "que", "y", "en", "los", "las", "un", "una", "para", "con", "por", "del", "se", "al"},
    "de": {"die", "der", "und", "das", "den", "ist", "mit", "für", "von", "zu", "ein", "eine", "es", "den", "bauen"},
    "fr": {"la", "le", "les", "de", "des", "et", "un", "une", "pour", "avec", "du", "que", "en", "pour"},
    "pt": {"o", "a", "os", "as", "de", "que", "e", "para", "com", "um", "uma", "do", "da", "em", "melhor"},
}


def detect_language(text: str) -> str:
    """Tiny stop-word / script based language check (no external libraries)."""
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return "unk"
    cjk = sum(1 for c in letters if "぀" <= c <= "ヿ" or "一" <= c <= "鿿")
    if cjk / len(letters) > 0.3:
        return "ja" if any("぀" <= c <= "ヿ" for c in letters) else "zh"
    if sum(1 for c in letters if "Ѐ" <= c <= "ӿ") / len(letters) > 0.3:
        return "ru"
    tokens = re.findall(r"[^\W\d_]+", text.lower())
    if not tokens:
        return "unk"
    scores = {lang: sum(1 for t in tokens if t in words) / len(tokens) for lang, words in _STOP.items()}
    best = max(scores, key=scores.get)
    return best if scores[best] >= 0.10 else "en"        # code-heavy / short text: assume English


_TAG_RX = {
    "AI/ML": re.compile(r"\b(ai|llms?|gpt|neural|machine learning|deep learning|transformers?|rag|retrieval-augmented|embeddings?|inference|fine-tuning|lora|agents?|diffusion|vector database|open-weight|quantized)\b", re.I),
    "Cloud Infra": re.compile(r"\b(cloud|aws|azure|serverless|kubernetes|k8s|object storage|edge function|multi-region|managed postgres|autoscaler|cold starts?|egress)\b", re.I),
    "DevOps": re.compile(r"\b(devops|ci|cd|ci/cd|runner|terraform|docker|container|observability|github actions|build cache|pipelines?|tracing)\b", re.I),
    "Software Dev": re.compile(r"\b(python|rust|golang|java|typescript|compiler|jit|type checker|package manager|async runtime|standard library|sdk|refactor)\b", re.I),
    "Web": re.compile(r"\b(react|svelte|vue|css|javascript|webassembly|wasm|browser|bundler|frontend|hydration)\b", re.I),
    "Data": re.compile(r"\b(duckdb|sql|postgres|database|data warehouse|columnar|arrow|stream processor|query engine|etl|spark|parquet|lakehouse)\b", re.I),
    "Cybersecurity": re.compile(r"\b(vulnerabilit(y|ies)|cve-\d+-\d+|exploit(ed|s)?|zero-day|breach|malware|ransomware|supply-chain|phishing|authentication|encryption|patch)\b", re.I),
    "Systems/Perf": re.compile(r"\b(kernel|io_uring|gpu|cuda|lock-free|allocator|latency|throughput|parallel|concurrency|simd|llvm|garbage collector|scheduler|numa|multicore)\b", re.I),
    "Career/OSS": re.compile(r"\b(open-source|internships?|hiring|careers?|survey|bootcamp|mentorship)\b", re.I),
}


def assign_tags(title: str, body: str, max_tags: int = 3) -> list:
    scores = {}
    for tag, rx in _TAG_RX.items():
        s = 2 * len(rx.findall(title)) + len(rx.findall(body))      # title hits count double
        if s:
            scores[tag] = s
    if not scores:
        return ["General Tech"]
    return [t for t, _ in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[:max_tags]]


_URGENT_RX = re.compile(
    r"(cve-\d{4}-\d+|zero-day|0-day|actively exploited|critical vulnerability|remote code execution|"
    r"\brce\b|data breach|supply-chain attack|ransomware)", re.I)


def is_urgent_text(text: str) -> bool:
    """Cheap check used by the router to send breaking security news to the streaming lane."""
    return bool(_URGENT_RX.search(text))


# =============================================================================
# Tier 2 helpers: summary + relevance
# =============================================================================
def summarize(text: str, sentences: int = 2, limit: int = 260) -> str:
    """Extractive summary: keep the highest-scoring sentences (word-frequency score), in order."""
    sents = [s for s in _SENT_SPLIT.split(text) if len(s) > 20]
    if len(sents) <= sentences:
        return text[:limit]
    freq = Counter(w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in _STOP["en"] and len(w) > 3)
    scored = []
    for i, s in enumerate(sents):
        words = [w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 3]
        scored.append((sum(freq[w] for w in words) / (len(words) ** 0.5 + 1), i))
    keep = sorted(i for _, i in sorted(scored, reverse=True)[:sentences])
    out = " ".join(sents[i] for i in keep)
    return out if len(out) <= limit else out[: limit - 1].rsplit(" ", 1)[0] + "…"


def relevance_for(profile: dict, tags: list, text: str, urgent: bool, src_w: float) -> float:
    """0-10 relevance of one article to one user profile."""
    weights = sorted((profile["interests"].get(t, 0.0) for t in tags), reverse=True)
    affinity = min(1.0, (weights[0] if weights else 0.0) + 0.15 * sum(1 for w in weights[1:] if w > 0))
    words = set(re.findall(r"[a-z0-9\-]+", text.lower()))
    kw_hits = min(3, len(words & profile["keywords"]))
    bonus = 0.6 if urgent and profile["interests"].get("Cybersecurity", 0) >= 0.9 else 0.0
    score = 2.0 + 5.8 * affinity + 0.7 * kw_hits + bonus + src_w
    return round(max(0.0, min(9.9, score)), 1)


# =============================================================================
# Tier 3 helpers: project suggestions
# =============================================================================
_PROJECTS = {
    "AI/ML": [("Build a retrieval-augmented Q&A bot over the docs behind '{t}'", "Python · sentence-transformers · SQLite FTS5", "a weekend"),
              ("Write an evaluation harness that benchmarks two models on '{t}'", "Python · pytest · matplotlib", "2-3 days")],
    "Cloud Infra": [("Deploy a tiny autoscaling service inspired by '{t}' and load-test it", "Docker · k3s · Locust", "a weekend"),
                    ("Compare cold-start and cost for '{t}' across two providers", "Terraform · Python · Grafana", "2-3 days")],
    "DevOps": [("Make a CI pipeline that reproduces the ideas in '{t}' and measures build time", "GitHub Actions · Docker · Make", "1-2 days")],
    "Cybersecurity": [("Write a scanner that flags the pattern behind '{t}' in your own dependencies", "Python · pip-audit · SQLite", "a weekend"),
                      ("Add a CI security gate (SBOM + CVE check) motivated by '{t}'", "GitHub Actions · syft · grype", "1-2 days")],
    "Software Dev": [("Port a small module to apply '{t}' and publish a before/after benchmark", "Python/Rust · pytest-benchmark", "a weekend")],
    "Web": [("Prototype a mini app that demonstrates '{t}' and measure Core Web Vitals", "TypeScript · Vite · Lighthouse", "a weekend")],
    "Data": [("Load a public dataset and benchmark the technique from '{t}' against SQLite", "DuckDB · Python · pandas", "1-2 days")],
    "Systems/Perf": [("Implement and benchmark a lock-free version of the idea in '{t}'", "Rust/C++ · criterion · perf", "a weekend"),
                     ("Profile a parallel workload and apply the technique from '{t}'", "Python · multiprocessing · py-spy", "2-3 days")],
    "Career/OSS": [("Contribute a good-first-issue fix and write up what '{t}' means for your portfolio", "Git · GitHub", "1-2 days")],
    "General Tech": [("Build a small open-source tool that demonstrates the concepts in '{t}'", "Python · SQLite", "a weekend")],
}


def key_phrase(title: str, words: int = 8) -> str:
    t = re.sub(r"^(show hn:|ask hn:|how we built an?)\s*", "", title, flags=re.I)
    return " ".join(t.split()[:words]).rstrip(":,.!")


def make_suggestion(article: dict, profile: dict, score: float) -> dict:
    tags = article["tags"]
    ranked = sorted(tags, key=lambda t: -profile["interests"].get(t, 0.0))
    tag = ranked[0] if ranked else "General Tech"
    options = _PROJECTS.get(tag, _PROJECTS["General Tech"])
    idx = int(hashlib.md5(article["article_id"].encode()).hexdigest(), 16) % len(options)
    project, stack, effort = options[idx]
    return {
        "project": project.format(t=key_phrase(article["title"])),
        "stack": stack,
        "effort": effort,
        "why": f"{tag} matches your {profile['label']} profile (relevance {score})",
    }


# =============================================================================
# Process-pool entry points (module level => picklable). Each returns (rows, cpu_seconds).
# =============================================================================
def warm_up(_: int = 0) -> int:
    """Imported + executed once per worker so process start-up cost is paid before timing."""
    _burn(2000)
    return 1


def run_tier1(batch: list, work_scale: float = 1.0) -> tuple:
    t0 = time.perf_counter()
    _inference_cost(1, len(batch), work_scale)
    rows = []
    for art in batch:
        body = cleanup_text(art["body"])
        text = f"{art['title']}. {body}"
        rows.append({
            "article_id": art["article_id"],
            "body": body,
            "language": detect_language(text),
            "tags": assign_tags(art["title"], body),
            "urgent": 1 if is_urgent_text(text) else 0,
        })
    return rows, time.perf_counter() - t0


def run_tier2(batch: list, profiles: Optional[dict] = None, work_scale: float = 1.0) -> tuple:
    t0 = time.perf_counter()
    profiles = profiles or USER_PROFILES
    _inference_cost(2, len(batch), work_scale)
    rows = []
    for art in batch:
        text = f"{art['title']}. {art['body']}"
        scores = {uid: relevance_for(p, art["tags"], text, bool(art.get("urgent")), float(art.get("src_w", 0.3)))
                  for uid, p in profiles.items()}
        rows.append({
            "article_id": art["article_id"],
            "summary": summarize(art["body"]),
            "relevance": max(scores.values()),
            "scores": scores,
        })
    return rows, time.perf_counter() - t0


def run_tier3(batch: list, profiles: Optional[dict] = None, work_scale: float = 1.0) -> tuple:
    """``batch`` items carry ``scores`` (per user) from tier 2. Suggest a project to every user
    whose score is high enough."""
    t0 = time.perf_counter()
    profiles = profiles or USER_PROFILES
    _inference_cost(3, len(batch), work_scale)
    rows = []
    for art in batch:
        suggestion = {uid: make_suggestion(art, profiles[uid], s)
                      for uid, s in art["scores"].items() if s >= TIER3_THRESHOLD - 0.5}
        rows.append({"article_id": art["article_id"], "suggestion": suggestion})
    return rows, time.perf_counter() - t0


# =============================================================================
# Async orchestrator
# =============================================================================
class AIPipeline:
    """Moves one batch through the three tiers; every write carries the run's version."""

    def __init__(self, db, executor, metrics, work_scale: float = 2.0, profiles: Optional[dict] = None) -> None:
        self.db, self.executor, self.metrics = db, executor, metrics
        self.work_scale = work_scale
        self.profiles = profiles or USER_PROFILES

    async def _in_pool(self, fn, *args):
        loop = asyncio.get_running_loop()
        rows, cpu = await loop.run_in_executor(self.executor, fn, *args)
        self.metrics.cpu_seconds += cpu
        return rows

    async def process_batch(self, batch: list, lane: str = "batch") -> None:
        m, db = self.metrics, self.db
        version = db.next_version()                      # timestamp = authority of this run
        by_id = {a["article_id"]: a for a in batch}

        # ---- Tier 1: fast pass (all articles) --------------------------------------
        t1 = await self._in_pool(run_tier1, batch, self.work_scale)
        applied, stale = await db.arun(db.write_analysis, "tier1", t1, version)
        m.stale_rejected += len(stale)
        m.t1_done += len(applied)
        applied_set = set(applied)
        dups = set(await db.arun(db.find_near_duplicates, applied))
        if dups:
            await db.arun(db.write_analysis, "duplicate", [{"article_id": d} for d in dups], version)
            m.filtered_dup += len(dups)

        survivors = []
        for row in t1:
            aid = row["article_id"]
            if aid not in applied_set or aid in dups:
                continue
            if row["language"] != "en":
                m.filtered_lang += 1
                continue
            survivors.append({**by_id[aid], "body": row["body"], "tags": row["tags"], "urgent": row["urgent"]})

        # ---- Tier 2: standard pass (English, canonical articles) -------------------
        if survivors:
            t2 = await self._in_pool(run_tier2, survivors, self.profiles, self.work_scale)
            rows2 = [{"article_id": r["article_id"], "summary": r["summary"], "relevance": r["relevance"]} for r in t2]
            applied2, stale2 = await db.arun(db.write_analysis, "tier2", rows2, version)
            m.stale_rejected += len(stale2)
            m.t2_done += len(applied2)
            ok2 = set(applied2)
            feed = [(uid, r["article_id"], s) for r in t2 if r["article_id"] in ok2
                    for uid, s in r["scores"].items() if s >= FEED_MIN_SCORE]
            if feed:
                inserted, blocked = await db.arun(db.add_feed_items, feed)
                m.feed_inserted += inserted
                m.feed_blocked += blocked

            # ---- Tier 3: deep pass (top-tier items only) ---------------------------
            surv_by_id = {s["article_id"]: s for s in survivors}
            top = [{**surv_by_id[r["article_id"]], "scores": r["scores"]} for r in t2
                   if r["relevance"] >= TIER3_THRESHOLD and r["article_id"] in ok2]
            if top:
                t3 = await self._in_pool(run_tier3, top, self.profiles, self.work_scale)
                applied3, stale3 = await db.arun(db.write_analysis, "tier3", t3, version)
                m.stale_rejected += len(stale3)
                m.t3_done += len(applied3)

        done = time.monotonic()
        bucket = m.lat_stream if lane == "stream" else m.lat_batch
        for art in batch:
            if "_t_in" in art:
                bucket.append(done - art["_t_in"])
        if lane == "stream":
            m.urgent_done += len(batch)
        m.batches_done += 1
