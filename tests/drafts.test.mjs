import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  editDraft,
  reviewPlan,
  toggleArtifact,
  restore,
  startDraft,
  markdown,
} from '../src/drafts.ts'
import sample from '../baseline.json' with { type: 'json' }
test('draft roundtrip, attribution and safe Markdown', () => {
  const story = sample.articles.find((a) => a.project)
  const d = startDraft(story)
  d.values.problem = '<img> [go](https://invalid.example)'
  d.values.milestones = 'my tests'
  const [saved] = restore(JSON.stringify([d]))
  assert.deepEqual(saved, d)
  const text = markdown(saved)
  for (const s of [
    'My decisions',
    'my tests',
    'Source inspiration',
    story.url,
    'EyesOnDev suggestion',
  ])
    assert.ok(text.includes(s))
  assert.ok(!text.includes('<img>') && !text.includes('[go]'))
  assert.equal(restore('broken').length, 0)
  assert.equal(
    restore(JSON.stringify([{ ...d, story: { ...story, url: 'javascript:bad' } }])).length,
    0,
  )
})

test('scope changes preserve decisions, require a fresh review and separate old evidence', () => {
  const initial = startDraft(sample.articles.find((a) => a.project))
  const d = toggleArtifact(
    reviewPlan(
      editDraft(editDraft(initial, 'milestones', 'Run small fixture'), 'check', 'Expect 4 rows'),
    ),
    'README',
  )
  for (const field of [
    'problem',
    'audience',
    'scope',
    'constraint',
    'difference',
    'milestones',
    'check',
  ]) {
    assert.equal(editDraft(d, field, d.values[field]), d)
    const [next] = restore(JSON.stringify([editDraft(d, field, 'new')]))
    assert.equal(next.reviewed, false)
    assert.deepEqual(next.values, { ...d.values, [field]: 'new' })
    assert.deepEqual(next.previousEvidence, ['README'])
    assert.deepEqual(next.evidence, [])
    assert.match(markdown(next), /Review milestones/)
    assert.match(markdown(next), /README · Planned/)
    assert.match(markdown(reviewPlan(next)), /Scope reviewed/)
  }
  assert.equal(restore(JSON.stringify([{ ...d, evidence: ['Verified'] }])).length, 0)
})
