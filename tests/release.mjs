import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, cpSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
import { probe } from '../probe.mjs'

const workflow = readFileSync('.github/workflows/edition.yml', 'utf8')
assert.match(workflow, /cron: '17 \*\/6 \* \* \*'/)
assert.match(workflow, /timeout-minutes: 5/)
assert.ok(
  workflow.indexOf('probe.mjs') > 0 && workflow.indexOf('probe.mjs') < workflow.indexOf(' promote '),
)
const candidate =
  execFileSync(process.execPath, ['stage.mjs'], { encoding: 'utf8' }).trim() + '/.vercel/output/static'
const previous = mkdtempSync('.local/previous-')
cpSync(candidate, previous, { recursive: true })
writeFileSync(previous + '/edition.json', readFileSync('baseline.json'))
let live = previous
let staged = candidate
let fail = true
const server = createServer((req, res) => {
  if (fail && req.url === '/edition.json') {
    res.writeHead(503)
    res.end()
    return
  }
  res.end(readFileSync(staged + (req.url === '/' ? '/index.html' : req.url)))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = 'http://127.0.0.1:' + server.address().port
async function promote() {
  await probe(origin, staged)
  live = staged
}
try {
  await assert.rejects(promote)
  assert.equal(live, previous)
  fail = false
  await promote()
  assert.equal(live, candidate)
  staged = previous
  await promote()
  assert.equal(live, previous)
  console.log('Cron contract, six files, 503 gate, recovery and local rollback passed')
} finally {
  server.close()
}
