import { publishers } from './publishers.ts'
export type Source = {
  name: string
  feed: string
  success: string | null
  failed: boolean
  checked: string | null
}
export type Project = {
  art: number
  name: string
  pitch: string
  level: string
  time: string
  stack: string
  reason: string
  steps: string[]
  skills: string
  done: string
}
export type Story = {
  title: string
  url: string
  author: string
  source: string
  published: string
  tags: string[]
  headline?: string
  summary?: string
  impact?: string
  generated?: boolean
  project?: Project
}
export type Edition = { articles: Story[]; sources: Source[] }
export type Preferences = { topics: string[]; level: string }
export const defaults = { topics: ['Rust', 'APIs', 'Testing', 'Backend'], level: 'Intermediate' }
export function explain(a: Story, p: Preferences, now: number) {
  const matches = [...new Set([...a.tags, publishers[a.source]?.category])].filter((t) =>
    p.topics.includes(t),
  )
  const age = Math.max(0, (now - Date.parse(a.published)) / 86400000)
  const freshness = 2 ** (1 - age / 14),
    level = Number(a.project?.level === p.level)
  return { matches, age, freshness, level, total: matches.length * 3 + level + freshness }
}
export function rank(items: Story[], prefs: Preferences, now: number, latest = false) {
  return [...items].sort(
    (a, b) =>
      (latest ? 0 : explain(b, prefs, now).total - explain(a, prefs, now).total) ||
      Date.parse(b.published) - Date.parse(a.published) ||
      a.url.localeCompare(b.url, 'en'),
  )
}

// Retain a separate, inspectable preference score. Editorial adjustments
// affect the briefing only. Latest remains strictly chronological.
export function editorialWeight(a: Story) {
  if (/\b(security|vulnerabilit\w*|CVE-\d+|patches)\b/i.test(a.title)) return 2
  if (/\b(alpha|beta|canary|rc|nightly|pre[- ]?release|release candidate)\d*\b/i.test(a.title))
    return -2
  if (
    /\b(sponsor\w*|partnership\w*|summit|conference|recap|customer\w*|webinar|event|celebrat\w*|opening|office|award\w*|welcom\w*)\b/i.test(
      a.title,
    )
  )
    return -2
  if (
    a.project ||
    /\b(^v?\d+\.\d+|how we built|inference|changelog|releas\w*|api[s]?|sdk|libraries|library|migration|performance|testing|debug\w*|compiler|benchmark\w*|deprecat\w*|how to)\b/i.test(
      a.title,
    )
  )
    return 1
  return 0
}

export function briefingOrder(
  items: Story[],
  prefs: Preferences,
  now: number,
  latest: boolean,
  lead?: Story,
) {
  if (latest) return rank(items, prefs, now, true)
  const seen = new Map<string, number>()
  if (lead) seen.set(lead.source, 1)
  return rank(items, prefs, now)
    .map((story) => ({ story, score: explain(story, prefs, now).total + editorialWeight(story) }))
    .sort((a, b) => b.score - a.score)
    .map(({ story }) => {
      const round = seen.get(story.source) ?? 0
      seen.set(story.source, round + 1)
      return { story, round }
    })
    .sort((a, b) => a.round - b.round)
    .map(({ story }) => story)
}
