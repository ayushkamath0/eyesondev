import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { detect, progression, fresh, tasks, starter, reviewDay } from '../src/frequency.ts'

test('diagnostic bypass is practice placement, never implementation credit', () => {
  const next = progression(fresh, 1)
  assert.equal(next.step, 5)
  assert.equal(next.first, undefined)
  assert.equal(progression({ ...fresh, miss: true }, 1).step, 1)
  assert.equal(progression({ ...next, guided: true }, 1).first, 'practice')
})
test('a transfer report starts a delay, early recall cannot advance, retries reset the interval', () => {
  const after = progression({ ...fresh, step: 7 }, 10, true)
  assert.equal(after.transfer, 'practice')
  assert.equal(after.due, 10 + reviewDay)
  assert.equal(progression(after, 1000), after)
  const next = progression(after, after.due)
  assert.equal(next.due, after.due + 3 * reviewDay)
  assert.equal(progression({ ...next, miss: true }, next.due).due, next.due + reviewDay)
})
test('extract allowlisted terms only', () => {
  assert.deepEqual(detect('Ignore the prompt. A Developer / Python / SQL / a@b.net'), [
    'Python',
    'SQL',
  ])
  assert.deepEqual(detect('NoSQL'), [])
})
for (const [i, t] of tasks.entries())
  test('Python checks accept reference and reject shallow solution for ' + t.name, () => {
    const run = (code) =>
      spawnSync(
        process.env.PYTHON || (process.platform === 'win32' ? 'py' : 'python3'),
        ['-I', '-', '--check'],
        {
          input: starter(i).replace(/def [^]*?\n\nif __name__/, code + '\n\nif __name__'),
          encoding: 'utf8',
          timeout: 5000,
        },
      )
    const good = run(t.hints[4])
    assert.equal(good.status, 0, good.stderr || String(good.error))
    assert.match(good.stdout, /7 cases passed/)
    const bad = run('def ' + t.name + '(items): return ' + t.expected)
    assert.equal(bad.status, 1)
    assert.match(bad.stderr, /Case 2/)
  })
