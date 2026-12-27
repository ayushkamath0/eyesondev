import { test } from 'node:test'
import assert from 'node:assert/strict'
import { briefingOrder, defaults, explain, rank } from '../src/rank.ts'
import { publishers, names } from '../src/publishers.ts'
import { validEdition } from '../src/edition.ts'
import sample from '../baseline.json' with { type: 'json' }

const now = Date.UTC(2026, 11, 27)
test('each publisher gets a first turn, including the featured story', () => {
  const [lead, ...rest] = sample.articles
  const ordered = briefingOrder(rest, defaults, now, false, lead)
  assert.equal(
    new Set([lead, ...ordered.slice(0, names.length - 1)].map((a) => a.source)).size,
    names.length,
  )
  assert.deepEqual(briefingOrder(rest, defaults, now, true), rank(rest, defaults, now, true))
})
test('AI preferences and four curated projects match their publishers', () => {
  for (const source of ['Hugging Face', 'TypeScript', 'Python Insider', 'Next.js']) {
    const plan = sample.articles.find((a) => a.project && a.source === source)
    assert.ok(plan?.project.steps.length >= 3 && plan.url.startsWith(publishers[source].prefix))
    const prefs = { topics: ['AI & ML'], level: '' }
    assert.equal(explain(plan, prefs, now).matches.length, Number(source === 'Hugging Face'))
  }
})
test('technical and security posts outrank promotion and prereleases at equal age', () => {
  const stories = ['Community event', 'v1.2 beta', 'v1.1 release', 'Security patch'].map(
    (title) => ({ ...sample.articles[0], project: undefined, title }),
  )
  assert.deepEqual(briefingOrder(stories, defaults, now, false).slice(0, 2), [
    stories[3],
    stories[2],
  ])
})
test('edition rejects off-path, encoded traversal, markup, duplicate and unregistered feed', () => {
  for (const change of [
    (a) => (a.url = 'https://github.com/anthropics/claude-code/issues/2'),
    (a) => (a.url = publishers[a.source].prefix + '%2e%2e/abc'),
    (a) => (a.title = '<img src=x>'),
    (_, e) => e.articles.push(e.articles[0]),
    (_, e) => (e.sources[0].feed += '?other'),
  ]) {
    const e = structuredClone(sample)
    change(
      e.articles.find((a) => a.source === 'Anthropic Claude Code'),
      e,
    )
    assert.equal(validEdition(e), false)
  }
})

test('a first outage can coexist with a project-free healthy publisher', () => {
  const e = structuredClone(sample)
  e.articles = e.articles.filter((a) => a.source === 'React' && !a.project)
  for (const s of e.sources) {
    if (s.name === 'React') continue
    s.failed = true
    s.success = null
  }
  assert.ok(validEdition(e))
  e.sources.find((s) => s.name === 'React').success = null
  assert.equal(validEdition(e), false)
})
