# From briefing to practice

The [learning desk](ADAPTIVE.md) adds prerequisite paths, independent checks, spaced review and optional manual account sync to the original three journeys described here. The release results below are historical.

The [Projects page](https://eyesondev.vercel.app/#Projects) offers three local learning journeys. Experimental BYOK is optional. Shared AI is disabled.

| Original announcement | Exercise and outcome | Example |
|---|---|---|
| [Rust · crates.io versions](https://blog.rust-lang.org/2026/12/18/crates-io-api-crate-versions/) | JavaScript · Count every page, including a partial last page | 23 items at 10 per page need 3 requests |
| [Python Insider · benchmark history](https://blog.python.org/2026/12/spe-refresh/) | Python · Compute a median robust to one extreme timing | 1, 2, 90 gives 2 |
| [TypeScript 7.1](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/) | TypeScript · Count diagnostics unique to either build | Two lists of 3 sharing 1 have 4 changes |

These exercises use synthetic inputs. They teach one operation from a larger suggested project. [The three metadata snapshots](src/journeys.json) preserve source links and practice plans when the feed window moves. The reader still prefers live plans and saved copies. Published benchmarks concern the original reader only.

## Try it

1. Open **Projects**, select a journey, follow **Explore project** and choose **Make it yours**.
2. Choose a problem and audience. Decide which constraints and tools matter. Edit the suggested milestones, objectives and success criteria. Resume under **Saved** or **Projects**. Download Markdown from Attribution.
3. Open the sandbox from the workshop. Run the starter first, then change the function body. Each exercise has four visible tests. Open Practice tutor, try one guiding question and run an attempt before advancing. A separate button reveals the full solution.
4. Download the starter or your code as a self-contained source file with assertions. The starter intentionally fails some checks. Run the Python file with Python 3, the JS file with Node 24 and the TS file with Node 24's type stripping. Review downloads before running them outside the sandbox. Projects without a numeric exercise have a downloadable Python checklist with pending tests in Build notes. This checklist is a scaffold for local work, not a working full-stack app.

## Architecture

```mermaid
flowchart LR
  A[14 official feeds] --> B[Scheduled Python ingestion]
  B --> C[(PostgreSQL)]
  C --> D[Static edition and fallback]
  D --> E[React reader and editorial plans]
  E --> F[Local workshop and Markdown]
  F --> G[Numeric editor]
  G -->|body and public fixtures| H[Opaque iframe]
  H --> I[Disposable worker and interpreter]
  I -->|numbers or bounded error| G
  E -.optional BYOK.-> J[Groq schema selections]
  G -.optional BYOK.-> J
```

Guest mode requires no database migration, new runtime dependency, server execution, account or background model job. The six-hour schedule is unchanged. Optional account sync uses a separate Supabase project. Previous Git revisions remain usable with their original guest keys.

**Discovery** keeps curated and deterministic plans. For eligible technical headlines up to 45 days old, the selector offers up to three distinct publishers at a time. The model combines a deliverable, language and edge case from finite sets. The client rejects unknown or extra fields and duplicate plan names, then builds a hypothetical exercise from local text and the actual source. This limits unsupported claims and unsafe links. A classifier may miss relevant announcements or suggest an imperfect match. If no recent item qualifies, the reader still works.

**Workshop** stores a separate record per article with a source snapshot, user decisions and editable template. Export separates source, decisions, working plan and initial suggestions. Reopening an old draft preserves its original source. An unavailable browser store can prevent persistence.

**Lab** interprets a small numeric subset of Python and JavaScript syntax, including TypeScript function signatures on download. There is no TS type checker, package installation, filesystem, DOM, external input, nested loop, object access or general-purpose language runtime. The numeric evaluator has finite-number semantics and explicit math primitives. Syntax and diagnostics may differ from a native interpreter. Finite tests illustrate behavior and do not prove correctness.

The reader creates a hidden iframe with only `allow-scripts`. A hashed static bootstrap starts a fresh blob worker. The parent passes a fixed interpreter separately from the body and numeric cases over a one-use channel. No key, account, reader state or AI response is included. The iframe has an opaque origin and its own policy denies connections. The reader allows its own assets and direct Groq requests. The worker parses input as data without eval, dynamic functions or native learner code execution. Limits are 2,048 characters, 48 lines, 128 tokens per expression, depth 20, 20,000 interpreter steps, eight output values per case and eight cases maximum. The frame terminates workers after 800 ms. The parent removes unresponsive frames after 2.5 s. If unavailable, use the downloads. These are algorithmic memory bounds, not an OS-level memory quota or independent security certification. Never loosen the frame policy to run general applications.

**Tutor** supplies all five local levels without a model. Optional AI selects a coaching angle and technique using the approved context. Only vetted hints for the current level are shown. The model cannot supply runnable code, tests, links, solutions or new challenges. The bundled reference solutions are available to someone inspecting the assets. This is a learning tool, not a secure exam.

## Reproduction

Use the [reader setup](README.md#reproduce-locally). Build before testing. Use Chrome on Windows or install Playwright Chromium on Linux. The Chrome UI checks use a clean browser profile.

```sh
npm test
npm run build
node tests/release.mjs
node tests/smoke.mjs
node tests/assist.mjs
node tests/workshop.mjs
node tests/isolation.mjs
node tests/learning.mjs
node tests/learning-a11y.mjs
node tests/browser.mjs
npm run browser
```

Set `ALL_ENGINES=yes` for Firefox and WebKit in the isolation checks and for Edge, Firefox and WebKit in the Windows learning flows. Install those browsers first. The stage-based tests exercise the actual security headers on loopback. The isolation test deliberately triggers a blocked request and interrupts a test worker. The mock AI checks require no key. See [privacy and provider limits](PRIVACY.md). See the [hosted checks](https://github.com/ayushkamath0/eyesondev/actions/workflows/ci.yml) for run results.

## Local review results

- The build and local stage, probe and rollback rehearsal passed. All 19 Python pipeline tests passed against the isolated PostgreSQL 16 cluster. All 24 Node tests passed with no skips. The archived three-publisher replay still verifies at 2.53× median local speedup. No new speedup was measured.
- Chrome, Edge, Firefox and WebKit each completed all three journeys at 1440 and 390 CSS pixels. Each reference solution passed four numeric cases. The exported reference files passed under local Python and Node 24. Chrome also ran the Python exercise from the offline HTML.
- The isolation harness checked opaque origin, IndexedDB denial, a blocked loopback request with zero server hits and forced termination of a deliberately nonresponsive test worker in Chrome, Firefox and WebKit. The reader never interprets an AI response as code. The test worker is a fixed local fixture.
- Across 18 reader, 32 compatibility and 16 learning scans, axe reported zero violations or horizontal overflow. The learning scans used 320, 390, 768 and 1440 px with keyboard and reduced-motion checks. This does not establish full accessibility compliance, physical mobile hardware coverage or independent sandbox certification.
- One concurrent smoke run timed out waiting for slow-response fallback. The unchanged test passed on its next isolated run. Two additional timed copies switched to the snapshot after 5.67 and 5.28 seconds including navigation. The timeout remains a test stability risk.
- Mock-only provider tests covered opt-in, consent invalidation, schema restrictions, duplicate plans, rejected keys, exhausted quota, cancellation, a deadline and cache reuse. The CORS preflight returned 204. No inference calls, subscriptions, hosting changes or new paid resources were used. Live model behavior remains unverified.
