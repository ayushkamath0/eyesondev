import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validEdition } from '../src/edition.ts'
import snapshot from '../baseline.json' with { type: 'json' }
test('accepts the bundled edition and rejects unsafe or malformed fields', () => {
  assert.ok(validEdition(snapshot))
  for (const mutate of [
    (e) => (e.articles.find((a) => a.project).project.art = 6),
    (e) => (e.sources[0].success = 'invalid'),
    (e) => (e.sources[0].feed = 'http://go.dev'),
    (e) => (e.articles[0].url = 'https://go.dev@untrusted.invalid'),
    (e) => (e.articles[0].published = '2026-02-30T00:00:00Z'),
    (e) => (e.articles[0].tags = [{}]),
    (e) => (e.articles.find((a) => a.project).project.steps = 'bad'),
    (e) => (e.articles.find((a) => a.project).project.name = null),
  ]) {
    const copy = structuredClone(snapshot)
    mutate(copy)
    assert.equal(validEdition(copy), false)
  }
})
