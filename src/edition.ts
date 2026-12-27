import type { Edition } from './rank.ts'

const hosts: Record<string, string> = {
  Go: 'go.dev',
  Rust: 'blog.rust-lang.org',
  Kubernetes: 'kubernetes.io',
}
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const list = (v: unknown) => Array.isArray(v) && v.every(text)
function date(v: unknown) {
  if (
    !text(v) ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(v) ||
    !Number.isFinite(Date.parse(v))
  )
    return false
  const day = v.slice(0, 10)
  return new Date(day).toISOString().slice(0, 10) === day
}
function official(value: unknown, name: string) {
  if (!text(value) || !URL.canParse(value)) return false
  const url = new URL(value)
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    url.hostname === hosts[name]
  )
}
export function validEdition(value: unknown): value is Edition {
  const e = value as Edition
  if (
    !Array.isArray(e?.articles) ||
    !e.articles.length ||
    !Array.isArray(e.sources) ||
    !e.sources.length
  )
    return false
  const names = new Set<string>()
  for (const s of e.sources) {
    if (
      !s ||
      !text(s.name) ||
      names.has(s.name) ||
      !official(s.feed, s.name) ||
      typeof s.failed !== 'boolean' ||
      (s.success !== null && !date(s.success)) ||
      (s.checked !== null && !date(s.checked))
    )
      return false
    names.add(s.name)
  }
  return e.articles.every((a) => {
    if (
      !a ||
      !names.has(a.source) ||
      !official(a.url, a.source) ||
      !text(a.title) ||
      !text(a.author) ||
      !list(a.tags) ||
      !date(a.published) ||
      ![a.headline, a.summary, a.impact].every((v) => v === undefined || typeof v === 'string')
    )
      return false
    const p = a.project
    return (
      p === undefined ||
      (!!p &&
        Number.isSafeInteger(p.art) &&
        // Only the six bundled illustrations can be indexed by Art.
        p.art >= 0 && p.art < 6 &&
        [p.name, p.pitch, p.level, p.time, p.stack, p.reason, p.skills, p.done].every(text) &&
        list(p.steps) &&
        p.steps.length > 0)
    )
  })
}

export async function loadEdition(embedded?: unknown) {
  let data = embedded
  if (data === undefined) {
    const response = await fetch('./edition.json', {
      cache: 'no-cache',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw Error('Edition unavailable')
    data = await response.json()
  }
  if (!validEdition(data)) throw Error('Invalid edition')
  return data
}
