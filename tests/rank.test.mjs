import { test } from 'node:test'
import assert from 'node:assert/strict'
import { explain, rank, defaults } from '../src/rank.ts'
import { readFileSync } from 'node:fs'
const { articles } = JSON.parse(readFileSync(process.env.EDITION || 'baseline.json'))
const now = Date.UTC(2026, 11, 25)
const old = {
  published: '2026-12-11',
  tags: ['Rust', 'Rust', 'Testing'],
  url: 'b',
  project: { level: 'Intermediate' },
}
const fresh = { published: '2026-12-25', tags: ['Go'], url: 'a' }
test('exact half life, distinct interests, difficulty bonus', () =>
  assert.deepEqual(explain(old, defaults, now), {
    matches: ['Rust', 'Testing'],
    age: 14,
    level: 1,
    total: 8,
    freshness: 1,
  }))
test('chronology overrides preference, no mutation', () => {
  const list = [fresh, old]
  assert.equal(rank(list, defaults, now)[0], old)
  assert.deepEqual(rank([old, fresh], defaults, now, true), list)
  assert.equal(list[0], fresh)
})
test('future dates never inflate freshness', () =>
  assert.equal(explain(fresh, defaults, 0).freshness, 2))
test('tie by permalink regardless of input order', () =>
  assert.equal(rank([old, { ...old, url: 'a' }], defaults, now)[0].url, 'a'))
test('preferences reverse order', () =>
  assert.equal(rank([old, fresh], { topics: ['Go'], level: 'Beginner' }, now)[0], fresh))
test('level influences ordering without interests', () =>
  assert.equal(
    rank(
      [
        { ...fresh, project: { level: 'Beginner' } },
        { ...fresh, project: { level: 'Advanced' } },
      ],
      { topics: [], level: 'Advanced' },
      now,
    )[0].project.level,
    'Advanced',
  ))
test('independent formula over every article and six profiles', () => {
  for (const source of ['Rust', 'Go', 'Kubernetes'])
    for (const level of ['Intermediate', 'Beginner']) {
      const prefs = { topics: [source], level }
      function score(a) {
        return (
          (a.tags.includes(source) ? 3 : 0) +
          (a.project?.level === level ? 1 : 0) +
          2 * Math.exp((-Math.LN2 * Math.max(0, now - Date.parse(a.published))) / (14 * 86400000))
        )
      }
      const sorted = rank(articles, prefs, now)
      for (const [i, a] of sorted.entries()) {
        assert.ok(Math.abs(score(a) - explain(a, prefs, now).total) < 1e-10)
        if (i) assert.ok(score(sorted[i - 1]) + 1e-10 >= score(a))
      }
    }
})
test('each linked plan includes a measurable outcome and unique source', () => {
  assert.equal(new Set(articles.map((a) => a.url)).size, articles.length)
  for (const a of articles.filter((a) => a.project)) {
    assert.ok(a.impact && a.project.done && a.project.steps.length >= 3 && a.project.stack)
  }
})
