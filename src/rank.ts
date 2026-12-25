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
  project?: Project
}
export type Edition = { articles: Story[]; sources: Source[] }
export type Preferences = { topics: string[]; level: string }
export const defaults = { topics: ['Rust', 'APIs', 'Testing', 'Backend'], level: 'Intermediate' }
export function explain(a: Story, p: Preferences, now: number) {
  const matches = [...new Set(a.tags)].filter((t) => p.topics.includes(t))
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
