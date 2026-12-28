import { test } from 'node:test'
import assert from 'node:assert/strict'
import { experiments, model } from '../src/models.ts'
import { concepts } from '../src/curriculum.ts'

test('Each concept has one unambiguous prediction and a valid slider range', () => {
  assert.equal(experiments.length, concepts.length)
  for (const [i, task] of experiments.entries()) {
    assert.equal(new Set(task.choices).size, 3)
    assert.ok(task.start >= task.min && task.start <= task.max)
    assert.equal(task.choices.filter((n) => n === model(i, task.start).value).length, 1)
    for (let j = task.min; j <= task.max; j++) assert.ok(Number.isFinite(model(i, j).value))
  }
})

test('Worker shares conserve time and partially filled pages are counted', () => {
  for (let n = 2; n <= 6; n++) assert.equal(n * model(0, n).value, 18)
  assert.deepEqual(
    [6, 7, 12, 13, 18].map((n) => model(1, n).value),
    [1, 2, 2, 3, 3],
  )
})

test('Timings support ties, reordered values and outliers', () => {
  for (const t of [1, 8, 12, 14, 30]) {
    assert.equal(model(2, t).value, Math.max(t, 14) - Math.min(t, 8))
    assert.equal(model(3, t).value, Math.min(14, Math.max(8, t)))
  }
})

test('Shared identities do not count as changes', () => {
  for (let overlap = 0; overlap <= 5; overlap++) {
    assert.equal(model(4, overlap).value, 5 - overlap)
    assert.equal(model(5, overlap).value, 10 - 2 * overlap)
  }
})
