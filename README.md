# EyesOnDev

**[Open the live briefing](https://eyesondev.vercel.app)** · [Explore projects](https://eyesondev.vercel.app/#Projects)

[![Review](https://github.com/ayushkamath0/eyesondev/actions/workflows/ci.yml/badge.svg)](https://github.com/ayushkamath0/eyesondev/actions/workflows/ci.yml)

My individual coursework became a Python, PostgreSQL and React reader. Start with **Explore project**, save the plan and check **Sources**. A failed validation or five-second deadline selects the bundled snapshot. The **2.53×** median ingestion speedup applies only to a controlled local replay.

**Don’t just learn what’s new. Turn it into something of your own.**

Open [Projects](https://eyesondev.vercel.app/#Projects) for guided workshops, three runnable exercises and a five-level tutor. All three journeys work without a key. Experimental bring-your-own-key (BYOK) coaching and discovery are off by default. Shared AI is disabled.

### Try a learning session

Open the [daily briefing](https://eyesondev.vercel.app/) and choose **Warm up with Iris**. Make a prediction and move the slider to test it. The six unscored models cover division, pagination, range, median, removals and symmetric difference. Assisted attempts stay separate from independent demonstrations and later recall. Choose 5, 10 or 20 minutes for a session. Visit [Learn](https://eyesondev.vercel.app/#Learn) to explore the four levels of a concept. Saved holds your practice journal and project artifacts. Guest progress stays in this browser and can be lost if site data is cleared. Hosted sign-in is disabled. The sandbox supports a restricted numeric subset of JavaScript, Python and TypeScript. It cannot run arbitrary projects. Optional BYOK has been tested with simulated provider responses only. See [learning design, optional sync and tests](ADAPTIVE.md).

[Daytime briefing](evidence/iris-day.png) · [Night briefing](evidence/iris-night.png) · [Mobile](evidence/iris-mobile.png) · [Visual warm-up](evidence/iris-warmup.png)

After [setup](#reproduce-locally), open [Projects](http://127.0.0.1:4173/#Projects). Choose **Count every page**, then **Explore project** and **Make it yours**. In **Open sandbox**, run the starter. Inspect the 23-item case and ask the tutor a question. Return to the workshop to shape a different use case, save it and export the brief. Two more journeys cover Python benchmark data and TypeScript diagnostics.

[Learning architecture and tests](LEARNING.md) · [Privacy and optional AI](PRIVACY.md)

![Iris beside a JavaScript learning activity in the daytime briefing](evidence/iris-day.png)

| Editable workshop on mobile | Numeric exercise on mobile |
|---|---|
| ![Local editable project brief](evidence/learning-workshop.png) | ![Exercise and tutor](evidence/learning-mobile.png) |

![Local desktop sandbox with partial test results and a conceptual hint](evidence/learning-lab.png)

### Original news reader

EyesOnDev collects release and engineering links from 14 publisher feeds. Use **AI & ML** to compare four sources, or filter by category and publisher. For example, a crates.io pagination change becomes a contract test with 23 fixture versions. A broken client sees ten. The implementation plan explains how to detect the missing thirteen and verify the fix.

[Architecture](#architecture) · [Reproduce locally](#reproduce-locally) · [Benchmarks](RESULTS.md) · [Release checks](RELEASE.md) · [Source credits](SOURCES.md)

![Desktop briefing with an announcement and a linked project](evidence/briefing-1440.png)

| Mobile reader | Dark theme | Implementation plan |
|---|---|---|
| ![Mobile briefing](evidence/briefing-390.png) | ![Go briefing](evidence/dark-390.png) | ![Project detail](evidence/project-390.png) |

**Local verification** · See [adaptive checks](ADAPTIVE.md#local-verification) and [reader tests](LEARNING.md#reproduction). The [browser smoke test](tests/smoke.mjs) simulates a late edition, unsafe data and a lost connection. If a project disappears while its article remains, Saved opens the saved snapshot and identifies the original source.

## Architecture

![Ingestion, storage and browser data flow](architecture.svg)

The Python worker overlaps network waits across the [publisher registry](publishers.json). PostgreSQL stores canonical links, metadata digests and conditional HTTP validators. Each source commits its changes and validator together. A revision check rejects stale responses from competing workers. The reader runs from static files, so browsing does not wake the database.

The React and TypeScript client ranks stories by three points per matching interest, one for matching project difficulty and up to two for freshness with a 14-day half-life. **For you** gives each publisher one turn per round, counting the featured plan. Within each round, a headline adjustment favors security, releases and practical guides over promotions and prereleases. **Why this?** shows the preference score and adjustment. **Latest** orders by publication date. Guest preferences and saved snapshots stay in browser storage.

Ten hand-selected plans map to specific announcements, including a paired AI evaluation, a Python performance history, a TypeScript compiler comparison and a Next.js bundler migration. A rule creates a regression project when two consecutive Rust patch releases appear together. Other entries link directly to the publisher. These plans, the workshop, the exercises and local hints require no API. The optional Groq integration uses one personal key per explicit request. It selects constrained plan components or a coaching angle. It cannot write executable tests or replace the reference answers. No shared model key is deployed.

## Original three-feed engineering evidence

| Local measurement | Result |
|---|---|
| Live refresh into empty PostgreSQL | 70 distinct articles, zero changes on immediate recheck |
| Median batch time, sequential vs concurrent | 500.4 ms vs 197.8 ms, **2.53× speedup** |
| Cold process-pool median | 1,072.5 ms, so inline parsing is the default |
| Competing writers at the same revision | One commit, seven stale writes skipped |
| [Hosted browser checks](evidence/hosted.json) | Chrome, Edge, Firefox and WebKit at 1440 and 390 CSS pixels |

The original three-publisher timing experiment used 18 loopback replays with identical real feed bodies, 70 records and an imposed 120 ms wait per publisher. [Methods and raw evidence](RESULTS.md) document the original local measurements. No hosted latency or sustained capacity was measured.

## Reproduce locally

Use Node 24. A clean build starts with a captured metadata edition, so no database credentials are required to explore the UI.

```sh
npm ci
npm run build
npm test
node verify.mjs
node tests/release.mjs
npm run preview
```

Open [the local reader](http://127.0.0.1:4173) or open the generated EyesOnDev.html offline. Save a project, change interests to Go, then compare the personalized briefing with Latest. To run the compatibility suite, install Chrome and Edge plus the Playwright Firefox and WebKit binaries with `npx playwright-core install firefox webkit`, then run `npm run browser`.

### Refresh from the publishers

Use Python 3.13, PostgreSQL 16 and a non-administrator account. Set PGBIN to the PostgreSQL bin directory when necessary. The following PowerShell example uses the dedicated loopback cluster on port 55440. On Unix use the equivalent venv bin path.

```powershell
py -3.13 -m venv .venv
$py='.venv/Scripts/python.exe'
& $py -m pip install --only-binary=:all: -r requirements.lock
$env:DATABASE_URL=''
& $py localdb.py start
try {
  & $py -m unittest -v test_pipeline
  & $py refresh.py
  if ($LASTEXITCODE -ne 0) { throw 'Refresh failed' }
  & $py check_local.py
  npm.cmd run build
} finally {
  & $py localdb.py stop
}
```

For new timing trials, run `capture.py` once and `benchmark_local.py` while the isolated cluster is running. Private XML stays under .local and new measurements go to validation. Current publisher data will vary. The original trial bodies are excluded from distribution. The independent Node verifier recomputes the archived statistics without network access.

## Limitations and authorship

The reader shows the newest 20 eligible links per publisher, with up to 50 for Kubernetes. The first 5,000 feed entries are considered. Title-based prioritization is approximate. A successful feed check can return older posts. Feed history can miss items between checks. Publisher corrections and withdrawals may need manual review. Browser saves are device-specific. Static availability depends on the host. See [release operations](RELEASE.md) for failure handling.

Ayush Kamath is the sole human developer. EyesOnDev began as an individual course project and evolved into this separate personal portfolio implementation. The original work credited GitHub Copilot. OpenAI Codex assisted with the modern implementation, project explanations, tests and documentation.
