import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const read = (f) => JSON.parse(readFileSync('evidence/' + f + '.json'))
const { trials, inputs } = read('replay')
const { results } = read('live')
const recheck = read('recheck')
const db = read('database')
const browser = read('browser')
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const n = sum(inputs.map((x) => x.entries))
const median = (xs) => {
  const sorted = xs.toSorted((a, b) => a - b)
  return (sorted[Math.floor((xs.length - 1) / 2)] + sorted[Math.floor(xs.length / 2)]) / 2
}
const p95 = (xs) => xs.toSorted((a, b) => a - b)[Math.ceil(0.95 * xs.length) - 1]
assert.equal(sum(results.map((x) => x.changed)), n)
assert.equal(sum(recheck.results.map((x) => x.changed)), 0)
assert.equal(sum(db.tables.map((x) => x.unique_links)), n)
assert.equal(db.verified_export, n)
assert.equal(trials.length, 18)
assert.equal(new Set(trials.map((x) => x.sql.fingerprint)).size, 1)
for (const t of trials) {
  assert.equal(t.sql.n, n)
  assert.equal(t.sql.unique_urls, n)
  assert.equal(t.after, n)
  assert.ok(Math.abs(n / t.seconds - t.rows_per_second) < 1e-8)
  assert.equal(sum(t.feeds.map((x) => x.changed)), n)
  assert.ok(t.recheck.every((x) => x.changed === 0 && x.status === 'ok'))
}
const replay = {}
for (const mode of ['sequential', 'concurrent', 'processes']) {
  const rows = trials.filter((t) => t.mode === mode)
  assert.equal(new Set(rows.map((x) => x.pair)).size, 6)
  const latencies = rows.flatMap((r) => r.feeds.map((x) => x.seconds * 1000))
  replay[mode] = {
    batch_ms: median(rows.map((x) => x.seconds)) * 1000,
    rows_per_s: median(rows.map((x) => n / x.seconds)),
    source_p50_ms: median(latencies),
    source_p95_ms: p95(latencies),
  }
}
assert.equal(browser.checks.length, 18)
assert.ok(browser.checks.every((x) => !x.overflow && !x.violations.length))
assert.ok(browser.offline)
assert.deepEqual(browser.errors, [])
const paint = {}
for (const width of [390, 1440]) {
  const rows = browser.trials.filter((x) => x.width === width)
  assert.equal(rows.length, 5)
  assert.ok(rows.every((x) => x.fcp > 0 && x.lcp > 0))
  paint[width] = {
    fcp_ms: median(rows.map((x) => x.fcp)),
    lcp_ms: median(rows.map((x) => x.lcp)),
    transfer_bytes: median(rows.map((x) => x.transferred)),
  }
}
const summary = { n, replay, speedup: replay.sequential.batch_ms / replay.concurrent.batch_ms, paint }
console.log(summary)
assert.deepEqual(summary, read('summary'))
