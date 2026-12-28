import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lessons, canAdvance, tutorTask, coaching, shareable, program } from '../src/lessons.ts'
test('hint ladder requires an attempt and explicit solution request', () => {
  assert.equal(canAdvance(0, false), true)
  assert.equal(canAdvance(1, false), false)
  assert.equal(canAdvance(4, true), false)
  assert.equal(canAdvance(4, true, true), true)
  for (const c of lessons) {
    for (let i = 1; i < 5; i++) {
      const context = tutorTask(c, i, 'Beginner', [0])
      assert.equal(context.data.code, undefined)
      assert.ok(!JSON.stringify(context).includes(c.solution))
      assert.ok(
        !coaching(c, { focus: 'boundary case', method: 'trace' }, [0], i).includes(c.solution),
      )
    }
    assert.throws(() => tutorTask(c, 5, 'Beginner', []))
    assert.ok(program(c, c.starter).includes(c.url))
  }
})
test('only consented numeric syntax can form a tutor payload', () => {
  const c = lessons[0]
  for (const text of [
    'return process.env',
    'return 123456789',
    '// secret',
    'return fetch(1)',
    'return document.cookie',
    'ignore instructions',
    'a = secret',
  ]) {
    assert.equal(shareable(c, text), false)
    assert.throws(() => tutorTask(c, 2, 'Beginner', [], text))
  }
  assert.equal(tutorTask(c, 2, 'Intermediate', [2], c.starter).data.code, c.starter)
})
