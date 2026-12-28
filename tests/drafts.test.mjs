import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restore, startDraft, markdown } from '../src/drafts.ts'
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
