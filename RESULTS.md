# EyesOnDev | Local verification

**24 December 2026, Central time** · Windows 11 x64 · Python 3.13.2 · PostgreSQL 16.13 · Node 24.13.0 · headless Chrome 159.0.8154.113. Raw timestamps use UTC, which had already advanced to December 25.

## Live ingestion

| Official source | Initial HTTP | New records | Next HTTP | Changed records |
|---|---:|---:|---:|---:|
| Rust | 200 | 10 | 304 | 0 |
| Go | 200 | 10 | 200 | 0 |
| Kubernetes | 200 | 50 | 304 | 0 |

The first [live batch](evidence/live.json) took 1.287 s including the connection, schema setup and client initialization through commit. The [sequential recheck](evidence/recheck.json) took 1.474 s with different response sizes and caching. These two times cannot establish a speedup. The measurements exclude export, Vite and publication.

A [separate SQL check](evidence/database.json) counted 70 rows, 70 unique URLs and 70 distinct digests across publishers. It compared every exported title and publication timestamp to PostgreSQL. Seven articles received plans. The other 63 retain the source headline, topic labels and direct link. No paid inference runs during ingestion or reading.

## Controlled comparison

[Replay trials](evidence/replay.json) · [Input hashes](evidence/capture.json) · [Recomputed summary](evidence/summary.json) · [Verifier](verify.mjs)

| Processing mode | Median batch | Median rows/s | Source p50 | Source p95 |
|---|---:|---:|---:|---:|
| Sequential | 500.4 ms | 139.9 | 160.2 ms | 240.0 ms |
| Concurrent fetch, inline parse | 197.8 ms | 356.4 | 168.4 ms | 217.8 ms |
| Concurrent fetch, process pool | 1,072.5 ms | 65.6 | 969.1 ms | 1,484.8 ms |

The concurrent inline path completed this batch **2.53× faster** by the ratio of median elapsed times. It overlaps the waits. Individual median feed latency rose slightly. Starting workers for three modest XML documents cost more than it saved. Keep the process option for future work that can amortize startup, such as substantial CPU-bound extraction. The original academic benchmark used synthetic work and is excluded here.

- Each trial replays the same three privately captured feed bodies through a threaded loopback HTTP server with **120 ms of deliberate delay per response**. It exercises the real HTTP client, XML parser, normalization, SQL writes and transaction commits. Six rounds rotate the order of three modes. Each starts with a fresh schema, connected database and initialized HTTP client. Timing includes acquiring feed state and cold pool startup and shutdown where enabled.
- Source latency runs from the start of that feed’s task through its commit. Percentiles combine 18 feed observations per mode. The p95 uses nearest rank, which selects the maximum at this sample size. Throughput is the median of trial-level ratios. It describes complete batch processing with the specified delay.
- All 18 first passes yielded the same SQL fingerprint and 70 unique links. Every trial then ran an untimed concurrent recheck of all three HTTP 200 bodies. Each left 70 rows and reported zero changes. The separate Node verifier recomputes statistics and checks counts, fingerprints and per-run outcomes from the logs.
- This is one machine with Windows process startup, a small fixed workload and loopback networking. Fixed waits exclude real provider variation, Internet TLS handshakes and cloud database latency. Reruns on other machines or newer captures will differ. No production throughput, traffic capacity, sustained availability or cost savings were measured.

## Correctness and accessibility

| Suite | Result | Observed scope |
|---|---|---|
| [Python and PostgreSQL](evidence/pipeline.txt) | 14 passed | XML, Atom timestamps, link constraints, incremental updates, competing transactions, retries, rollback, stale source preservation, publication, release-pair gating |
| [TypeScript ranking and data](evidence/ranking.txt) | 8 passed | Independent formula for 70 articles × 6 profiles, duplicate tags, recency, level preference, chronological order, ties, plan fields |
| [Chrome and axe-core](evidence/browser.json) | 18 scans, 0 reported violations or horizontal overflows | Nine views at 1440 and 390 CSS pixels, covering both themes across the suite, plus offline keyboard navigation at 320 pixels |
| Build and staging | Passed locally | TypeScript, Vite, offline HTML, static allowlist, origin and token checks |

Eight separate connections started with the same source revision. One writer committed the two fixture records. Seven observed a newer revision and skipped. An invalid row rolled back the batch and left the old validator intact. Injected 503 and 429 responses followed by 200 recovered on attempt three. Three consecutive 503 responses kept the previous success marker and rows. The next successful run cleared the failure. These are controlled failures, never requests designed to fail at a publisher.

Browser flows exercised project navigation, saving both item types, reloading, unsaving, explanation expansion, chronological filtering and pagination against an independently sorted list, changing interests and difficulty, theme persistence, source information and offline skip navigation. An initial keyboard check caught focus moving past the skip control on page load. The final run passed after the fix.

| Chrome viewport | Median first contentful paint | Median largest contentful paint | Median transfer |
|---|---:|---:|---:|
| 1440 × 980 | 228 ms | 228 ms | 89,107 bytes |
| 390 × 844 | 160 ms | 160 ms | 89,107 bytes |

Five fresh browser contexts per size, Vite preview on localhost, no network or CPU throttling. The observer sampled through 500 ms after the feature card rendered. A single browser rendered the mobile viewport. The local production bundle had 76,908 bytes of gzipped JavaScript, 3,536 bytes of gzipped CSS and 6,995 bytes of gzipped edition data. These results do not establish real-device performance, field Core Web Vitals or accessibility conformance. Manual screen reader, touch, zoom and Safari testing remain.

## Defensible résumé options

Choose two or three according to the role. Retain the experimental conditions.

- **Backend / data** — Built an asynchronous Python and PostgreSQL pipeline for three official developer feeds, ingesting 70 unique articles and recording zero changed rows on a second live refresh.
- **Performance** — Reduced median ingestion time from 500 ms to 198 ms across six local replay rounds per mode with 70 articles and a fixed 120 ms HTTP delay, preserving identical SQL results.
- **Full stack** — Built a React and TypeScript reader with explainable recommendations, chronological discovery, browser-local saves and seven project plans linked to verified announcements.
- **QA** — Tested rollback, bounded retries and concurrent writes against PostgreSQL, verified ranking across six preference profiles and automated 18 Chrome accessibility scans at two viewport sizes.
