import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { question, concepts } from '../src/curriculum.ts'
import { state, plan, day, build, initial, validateProgress, preference } from '../src/progress.ts'
import { combine, provider, fresh, validate } from '../src/sync.ts'
import { journeys } from '../src/lessons.ts'
import { startDraft } from '../src/drafts.ts'
const worker = readFileSync('src/exercise-worker.js', 'utf8')
const solve = vm.runInNewContext(worker + '\nrun', { self: {} })
const full = 'Math.ceil(total / size)',
  capacity = '(size - 1)'
const range = '(max(a,b,c) - min(a,b,c))'
const med = '(a + b + c - max(a,b,c) - min(a,b,c))'
const answers = [
  ['total / size', '(total-size)/size', 'total/size/2', '(total-size)/size/2'],
  [
    full,
    full + '*size-total',
    'Math.ceil(total/' + capacity + ')',
    'Math.ceil(total/' + capacity + ')*' + capacity + '-total',
  ],
  [range, range + '*2', range + '/2', range + '*2+2'],
  [med, med + '*1000', 'max(a,b,c)-' + med, '2*(max(a,b,c)-' + med + ')'],
  ['before-shared', '(before-shared)*3', '2*before-shared', 'before*2-shared'],
  [
    'before+after-2*shared',
    '(before+after-2*shared)*2',
    '2*before+after-3*shared',
    '2*before+3*after-4*shared',
  ],
]
for (const c of concepts)
  test(c.name + ' independent answer and execution checks', () => {
    const id = c.id
    for (let l = 0; l < 4; l++)
      for (let v = 0; v < 12; v++) {
        for (let k = 0; k < 4; k++) {
          const n = v + l * 7 + k * 3,
            a = 3 + n,
            b = 2 + (n % 5)
          const expected = [
            [a + 0.5, a, b / 2, (a + 0.5) * b],
            [a + 1, a, b - 1, a * b + 1],
            [b + 7 + n, b, 7 + n, a + b],
            [a + b, a, 7 + n, a + b],
            [b + 7 + n, a, b, a + b],
            [7 + n + b * 2, b * 2, a, a],
          ][id]
          const q = question(id, l, k, v)
          assert.equal(q.answer, expected[k])
          assert.ok(q.prompt && q.explanation)
        }
        const decision = question(id, l, 4, v)
        assert.equal(new Set(decision.options).size, 3)
        const rubric = [
          [c.decision[0], 'Multiply one share', 'Check the equal share'],
          [c.decision[0], 'Use a positive exact', 'Reserve one space per'],
          [c.decision[0], 'It stays fixed', 'Convert to the same'],
          [c.decision[0], 'Two tied low', 'Pair the median'],
          [c.decision[0], 'Match stable', 'A matching stable'],
          [c.decision[0], 'Deduplicate each', 'Weight the two'],
        ][id]
        assert.ok(decision.options[decision.answer].startsWith(rubric[([0, 1, 0, 2][l] + v) % 3]))
        const exercise = build(id, l, v)
        const code = 'return ' + answers[id][l] + (l === 0 && id % 2 ? ' + ' + (2 + (v % 4)) : '')
        const results = solve({
          language: exercise.language,
          code,
          params: exercise.params,
          cases: exercise.tests.map((t) => t.input),
        })
        exercise.tests.forEach((t, i) =>
          assert.ok(Math.abs(results.results[i].answer - t.expected) < 1e-8),
        )
      }
  })
let seq = 0
const event = (kind, opts = {}) => ({
  id: String(++seq),
  at: day,
  level: 0,
  kind,
  mode: 'check',
  correct: true,
  confidence: 0,
  concept: 0,
  variant: 0,
  assisted: false,
  ...opts,
})
const pass = (opts = {}) => Array.from({ length: 6 }, (_, i) => event(i, opts))
test('No shortcut from guesses, confidence, assistance, exploration or a supplied solution', () => {
  for (const opts of [{ assisted: true }, { mode: 'explore' }, { level: 2 }]) {
    assert.equal(state(pass(opts), 0).passed, 0)
  }
  const log = Array.from({ length: 20 }, () => event(0, { confidence: 2 }))
  assert.equal(state(log, 0).evidence.size, 1)
  const partial = pass().slice(0, 5)
  partial[4].correct = false
  assert.equal(state([...partial, event(5)], 0).passed, 0)
  partial[4] = event(4)
  partial[0].correct = false
  partial[1].correct = false
  assert.equal(state([...partial, event(5)], 0).passed, 0)
  partial.push(event(1, { variant: 1 }), event(5, { assisted: true }))
  assert.equal(state(partial, 0).passed, 0)
  partial.push(event(5, { variant: 1 }))
  assert.equal(state(partial, 0).passed, 1)
})
test('All tracks start at beginner and advance independently through four gates', () => {
  const p = { survey: { ...initial, track: 1, experience: 'Working developer' }, log: [] }
  assert.equal(plan(p, 0).next.id, 2)
  assert.ok(validateProgress(p))
  assert.ok(
    preference({ topics: [], level: 'Advanced' }, p.survey).topics.includes('Python Insider'),
  )
  for (const c of concepts) {
    assert.equal(state(p.log, c.id).passed, 0)
    for (let l = 0; l < 4; l++) {
      p.log.push(...pass({ level: l, concept: c.id }))
      assert.equal(state(p.log, c.id).passed, l + 1)
    }
  }
})
test('Spaced review resists early practice, adjusts after a miss and preserves milestones', () => {
  const log = pass()
  let due = day * 2
  for (const gap of [3, 7, 14, 30, 30]) {
    log.push(event(0, { at: due - 1, mode: 'mix' }))
    assert.equal(state(log, 0).due, due)
    log.push(event(1, { at: due, mode: 'review' }))
    due += day * gap
    assert.equal(state(log, 0).due, due)
  }
  log.push(event(1, { at: due, mode: 'review', correct: false }))
  assert.equal(state(log, 0).passed, 1)
  assert.equal(plan({ log }, due).due[0].id, 0)
  log.push(event(3, { at: due, mode: 'review', assisted: true }))
  assert.equal(state(log, 0).revisit, true)
  log.push(event(0, { at: due, mode: 'review' }))
  assert.equal(state(log, 0).due, due + day)
})
test('Guest merge is additive, repeatable and preserves conflicting originals', () => {
  const a = fresh(),
    b = fresh()
  a.work = [startDraft(journeys[0])]
  b.work = [startDraft(journeys[0]), startDraft(journeys[1])]
  b.work[0].values.name = 'Guest choice'
  b.reader.saved.push({ story: journeys[0], project: true })
  b.progress.log = pass()
  const once = combine(a, b)
  assert.deepEqual(validate(combine(once, b)), once)
  assert.equal(once.work.length, 2)
  assert.equal(once.work[0].values.name, a.work[0].values.name)
  assert.equal(b.work[0].values.name, 'Guest choice')
  assert.equal(once.reader.saved.length, 1)
  assert.equal(state(once.progress.log, 0).passed, 1)
  assert.throws(() => validate({ ...a, progress: { log: [{}] } }))
  assert.equal(provider('https://example.org', 'fake'), undefined)
  assert.equal(provider('https://aaaaaaaaaaaaaaaaaaaa.supabase.co', 'sb_secret_example'), undefined)
})

test('Allow one missed role after targeted repair, keep design and practical gates mandatory', () => {
  const log = [event(0, { correct: false })]
  assert.equal(state(log, 0).next, 0)
  log.push(event(0, { correct: false, variant: 1 }))
  assert.equal(state(log, 0).next, 1)
  log.push(...pass().slice(1, 5))
  assert.equal(state(log, 0).next, 5)
  log.push(event(5))
  assert.equal(state(log, 0).passed, 1)
  const partial = pass().slice(0, 5)
  partial.push(event(4, { correct: false }), event(5))
  assert.equal(state(partial, 0).passed, 1)
})
