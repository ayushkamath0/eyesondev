import { validStory } from './edition.ts'
import type { Story } from './rank.ts'

export const fields = {
  problem: 'What problem would you solve?',
  audience: 'Who would use it?',
  angle: 'What personal interest or different use case brought you here?',
  scope: 'What is the smallest useful version?',
  constraint: 'What will you leave out or limit?',
  tech: 'Which tools would you choose, and why?',
  difference: 'What will you change from the suggested project?',
  name: 'Project title',
  milestones: 'Implementation milestones',
  goals: 'Learning objectives',
  check: 'Measurable success criteria',
}
export type Field = keyof typeof fields
export const artifacts = [
  'Working repository',
  'Runnable tests',
  'Reproducible setup',
  'README',
  'Architecture decisions',
  'Known limitations',
  'Demo (optional)',
] as const
type Artifact = (typeof artifacts)[number]
const context = [
  'problem',
  'audience',
  'scope',
  'constraint',
  'tech',
  'difference',
  'angle',
] as Field[]
export type Draft = {
  changed?: Field[]
  reviewed?: boolean
  revisedAt?: number
  previousEvidence?: Artifact[]
  evidence?: Artifact[]
  story: Story
  step: number
  values: Record<Field, string>
}
export function startDraft(story: Story): Draft {
  const p = story.project!
  return {
    story,
    step: 0,
    values: {
      problem: '',
      audience: '',
      angle: '',
      scope: '',
      constraint: '',
      tech: '',
      difference: '',
      name: p.name,
      milestones: p.steps.join('\n'),
      goals: p.skills,
      check: p.done,
    },
  }
}
export function editDraft(d: Draft, key: Field, value: string): Draft {
  if (d.values[key] === value) return d
  const next = { ...d, values: { ...d.values, [key]: value } }
  if (context.includes(key) || key === 'milestones' || key === 'check') {
    next.reviewed = false
    next.revisedAt = Date.now()
    if (d.evidence?.length) {
      next.previousEvidence = Array.from(new Set([...(d.previousEvidence ?? []), ...d.evidence]))
      next.evidence = []
    }
    next.changed = Array.from(new Set([...(d.changed ?? []), key]))
  }
  return next
}
export function reviewPlan(d: Draft): Draft {
  return { ...d, reviewed: true, changed: [] }
}
export function toggleArtifact(d: Draft, item: Artifact): Draft {
  const list = d.evidence ?? []
  return { ...d, evidence: list.includes(item) ? list.filter((x) => x !== item) : [...list, item] }
}
export const storage = 'eyes.workshop.v1'
export function restore(raw: string | null): Draft[] {
  try {
    const list = JSON.parse(raw || '[]')
    if (Array.isArray(list))
      return list.filter(
        (d) =>
          validStory(d?.story) &&
          d.story.project &&
          Number.isInteger(d.step) &&
          d.step >= 0 &&
          d.step <= 4 &&
          (d.revisedAt === undefined || Number.isFinite(d.revisedAt)) &&
          (d.reviewed === undefined || typeof d.reviewed === 'boolean') &&
          (d.changed === undefined ||
            (Array.isArray(d.changed) &&
              d.changed.length <= Object.keys(fields).length &&
              d.changed.every((k: Field) => Object.hasOwn(fields, k)))) &&
          (d.previousEvidence === undefined ||
            (Array.isArray(d.previousEvidence) &&
              d.previousEvidence.length <= artifacts.length &&
              d.previousEvidence.every((x: Artifact) => artifacts.includes(x)))) &&
          (d.evidence === undefined ||
            (Array.isArray(d.evidence) &&
              d.evidence.length <= artifacts.length &&
              d.evidence.every((x: Artifact) => artifacts.includes(x)))) &&
          Object.keys(fields).every(
            (k) => typeof d.values?.[k] === 'string' && d.values[k].length <= 2000,
          ),
      )
  } catch {}
  return []
}
export function drafts() {
  try {
    return restore(localStorage.getItem(storage))
  } catch {
    return []
  }
}
const escape = (text: string) =>
  text
    .split('\n')
    .map((s) => s.trim().replace(/[\\`*_{}\[\]()<>#+.!|~-]/g, '\\$&'))
    .join('  \n')
export function markdown(d: Draft) {
  const v = d.values,
    s = d.story,
    p = s.project!
  const part = (key: Field) => '### ' + fields[key] + '\n\n' + escape(v[key] || 'Undecided')
  return (
    [
      '# ' + escape(v.name),
      '## My decisions',
      ...(
        ['problem', 'audience', 'angle', 'scope', 'constraint', 'tech', 'difference'] as Field[]
      ).map(part),
      '## Editable MVP plan',
      'Started from the suggested template. Unedited prompts are suggestions.',
      part('milestones'),
      part('goals'),
      part('check'),
      d.reviewed
        ? 'Scope reviewed by learner.'
        : 'Review milestones and tests against the latest scope. Prior evidence may be stale.',
      '## Build evidence',
      'No artifacts independently verified. Checks are learner reports, not mastery.',
      artifacts
        .map((x) => '- ' + x + ' · ' + (d.evidence?.includes(x) ? 'Self-reported' : 'Planned'))
        .join('\n'),
      ...(d.previousEvidence?.length
        ? ['Earlier scope (self-reported only): ' + d.previousEvidence.join(', ')]
        : []),
      '## Source inspiration',
      escape(s.source + ' · ' + s.title) + '\n\n' + s.url,
      s.generated
        ? '## AI suggestion · Groq selection and EyesOnDev template'
        : '## EyesOnDev suggestion · AI-assisted editorial or rule-based plan',
      escape(
        p.name +
          '\n' +
          p.pitch +
          '\n' +
          p.reason +
          '\n' +
          p.stack +
          '\n' +
          p.steps.join('\n') +
          '\n' +
          p.skills +
          '\n' +
          p.done,
      ),
      'This brief records decisions and inspiration. It makes no claim of exclusive ownership.',
    ].join('\n\n') + '\n'
  )
}
export function download(content: string, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
