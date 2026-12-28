# Learning desk · local review

Open [Learn](http://127.0.0.1:4173/#Learn) after `npm ci`, `npm run build` and `npm run preview`. Or open the generated `EyesOnDev.html` for a portable guest session. The production domain still serves the previous edition.

1. Choose Python, a goal and five minutes. Skip the survey to begin with JavaScript. Experience never unlocks a level.
2. Predict the range of three readings. Try a wrong answer with high confidence and read the feedback. Use a worked example, then try an alternate example independently.
3. Explain a design decision, complete the numeric body and return for the next recommendation. Open a later level directly for exploration. Try the guided sandbox to get five levels of help.
4. Choose **Make it yours** to specify the audience, constraints, alternatives and checks for your project. Export your editable brief with its source and suggestions. Next time, look for a review on the learning desk.

## Learning design

| Source and language | Foundation | Application | Example transfer |
| --- | --- | --- | --- |
| crates.io, JavaScript | Equal division | Partially filled pages | A control slot in each tray |
| Python Insider, Python | Extremes and span | Middle of three | Typical versus worst-case delivery |
| Compiler changes, TypeScript | Removed items | Symmetric difference | Different costs for restored and newly protected habitats |

All six concepts have a named reading, worked example, focused prompt, independently scored task and later review. Other stories remain available without a curriculum. The graph has three directed prerequisite edges. Demonstrating the first stage of a foundation opens the application. Each later level of a concept needs the previous one. A missed foundation review directs the learner back to it. Exploring a locked stage never advances it.

[IES practice guide](https://ies.ed.gov/ncee/wwc/PracticeGuide/1) informed the combination of worked examples, problem solving, spacing, retrieval and explanatory prompts. [Roediger and Karpicke](https://pubmed.ncbi.nlm.nih.gov/16507066/) studied prose recall. This research does not establish outcomes for EyesOnDev.

[Question bank](src/curriculum.ts) and [progression](src/progress.ts) are deterministic. Beginner uses a short prediction and a complete example on request. Developing offers a partial example. Later checks fade support to guiding questions. Confidence is compared with observed performance. Typed explanations are private reflection. The design rubric scores a selected rationale with a specific condition and consequence. It does not score prose. Code runs through the existing bounded numeric interpreter. TypeScript exercises practice numeric logic without static type checking. See [language and isolation limits](LEARNING.md).

A stage requires five distinct question roles, at least four correct including the design decision, and all seven numeric cases in a separate build. Numeric quiz inputs use exact equality. Code checks use absolute tolerance 1e-8. Repeated attempts update a role instead of adding votes. Assistance is recorded separately. A learner must attest independent work. The system cannot detect undeclared outside help or prevent inspection of bundled content. Milestones represent performance on this small bank, not general language proficiency.

After two current checks, a prior demonstrated concept can interrupt the sequence for one mixed recall. A review starts after one day. Independent due successes step through 3, 7, 14 and 30 days, then stay at 30. A missed review requests immediate repair. Recovery restarts at one day. New milestones can bring the next due date forward. Times use the device clock. Scheduling, the 80% rule, session lengths and queue limits are adjustable product choices. No speed bonuses or research-backed optimal cutoffs are claimed.

## Architecture

```mermaid
flowchart LR
  A[Static edition or snapshot] --> B[Reader and interest ranking]
  B --> C[Three source-linked paths]
  C --> D[Deterministic question and evidence engine]
  D --> E[Opaque numeric sandbox]
  D --> F[Review queue]
  F --> C
  C --> G[Project workshop and attribution]
  B --> H[Guest browser storage]
  D --> H
  G --> H
  H -. explicit merge .-> I[Signed-in memory]
  I <-->|Manual sync with revision check| J[Optional Supabase Auth and isolated profiles]
```

The ingestion database, publisher registry, schedule and deployment architecture are unchanged. No client access to Neon. The local reader, workshop and learning log have separate keys. Derived mastery and due dates replay from event IDs, avoiding two divergent sources of truth. Guest code and optional AI requests stay separate. No live model participates in scoring.

## Optional sync setup

Leave both variables unset for guest-only use. This branch does not provision resources. The supported configuration is an isolated **Supabase Free** project. [Published pricing](https://supabase.com/pricing) lists 50,000 monthly active users, 500 MB database space, 5 GB egress, at most two active free projects and a pause after one inactive week. These are provider limits, not capacity estimates. A profile is constrained to 512 KiB of JSON text. Full profile transfers consume bandwidth. The app does not upgrade plans.

1. Use a dedicated project with no unrelated identities. Enable [GitHub OAuth](https://supabase.com/docs/guides/auth/social-login/auth-github) and allow the exact app root callback, for example `http://127.0.0.1:4173/`. Keep GitHub client credentials in the provider console. Disable unused sign-in methods.
2. Review and run [accounts.sql](accounts.sql) once on that project only. It creates a private per-user profile using [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security). A constrained function deletes only the requesting identity and cascades to their profile. Never point this at a shared identity directory.
3. Supply `VITE_STUDY_ORIGIN` (the HTTPS project URL without a trailing slash) and `VITE_STUDY_KEY` (a publishable key only) in the process environment for both build and stage. Never expose a secret or service role. Use HTTPS or loopback. The release stage adds only the configured exact origin to connect-src. No account requests run from file URLs.
4. Use **Sign in with GitHub** on Learn. The [authorization code flow with PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) uses a temporary verifier and short-lived in-memory session. No persistent login or automatic token renewal. Sign-in resets the current page. Choose account only or merge guest work. Use **Sync now** before leaving or opening on another device. Sign out from the banner.
5. A revision mismatch never silently overwrites newer work. Clean sessions can load the latest copy. For divergent edits, export the unsynced copy first. Combining preserves remote settings and drafts on matching URLs, unions bookmarks and interests and deduplicates attempt IDs. Explicitly sync the combined result. Guest originals remain local. The export is for manual recovery. Closing, refreshing or expiring a session can discard unsynced account edits.
6. To disable sync, remove the variables and rebuild. Leave stored data alone unless an authorized owner has reviewed retention and deletion. See [privacy](PRIVACY.md).

## Local verification

Use Node 24. Install Playwright Chromium on Linux. Use Chrome on Windows. For the Python checks use the isolated PostgreSQL environment described in [README](README.md). The account policy test creates stand-in roles and users inside a rolled-back transaction.

```sh
python localdb.py start
python -m unittest test_pipeline test_accounts
python localdb.py stop
npm test
npm run build
node tests/study.mjs
node tests/paths.mjs
node tests/accounts.mjs
node tests/release.mjs
```

### Results on this review branch

- The local production build passed. The 19 existing Python tests and one new database policy test passed. All 35 Node tests passed, with no skips. The answer checks cover 12 generated variants per level for six concepts, five question types and seven-case builds. The reviewed rubrics have no independent educator assessment.
- Chrome completed 24 stages in 164 UI submissions, 20 of them interleaved, using the deterministic reference answers. The novice scenario covered a miss, assisted practice, repair, reloading, review and a second miss. A code check timed out during overlapping test runs. Isolated reruns passed with the original execution limits.
- After correcting dark-mode contrast, 22 adaptive axe scans at 320, 390, 768 and 1440 CSS pixels reported zero violations or horizontal overflow. Reader and existing learning regression suites passed, including the Chrome, Edge, Firefox and WebKit reader matrix at 390 and 1440 px. Mobile checks use emulation. Automated scans do not establish full accessibility compliance.
- All six concept links returned HTTP 200 with the named section present. The existing workshop, sandbox isolation, mock tutor, fallback and local release rehearsal passed. Supabase identities were simulated. The SQL checks ran on real local PostgreSQL with stand-ins for auth roles.

| Desktop learning desk | Mobile lesson |
| --- | --- |
| [Open desktop preview](evidence/adaptive-desktop.png) | [Open mobile preview](evidence/adaptive-mobile.png) |

[Unit tests](tests/study.test.mjs) independently check numeric keys, design options, interpreted reference bodies, progression and scheduling. [Browser checks](tests/study.mjs) exercise guest practice, repair, assistance, persistence, interleaving and review. [Account checks](tests/accounts.mjs) intercept all provider traffic with synthetic responses. No production Supabase project, real GitHub OAuth exchange, live model call, independent security certification or measurement of learning gains is included. Before enabling sync on a public site, verify real callback handling, provider grants, token expiry, two-device sync, deletion and available quota with disposable accounts.
