import type { Edition } from './rank.ts'

import { publishers, officialArticle } from './publishers.ts'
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
      !Object.hasOwn(publishers, s.name) ||
      s.feed !== publishers[s.name].feed ||
      typeof s.failed !== 'boolean' ||
      (s.success !== null && !date(s.success)) ||
      (s.checked !== null && !date(s.checked))
    )
      return false
    names.add(s.name)
  }
  const links = new Set<string>()
  const counts = new Map<string, number>()
  const valid = e.articles.every((a) => {
    if (!a || !names.has(a.source) || links.has(a.url)) return false
    links.add(a.url)
    const count = (counts.get(a.source) ?? 0) + 1
    counts.set(a.source, count)
    return count <= (publishers[a.source].limit ?? 20) && validStory(a)
  })
  return valid && e.sources.every((s) => {
    const rows = counts.has(s.name)
    return rows ? !!s.success : s.failed || !s.success
  })
}

export function validStory(a: Edition['articles'][number]) {
  if (
    !a ||
    !text(a.source) ||
    !officialArticle(a.url, a.source) ||
    !text(a.title) ||
    !text(a.author) ||
    /[<>\u202a-\u202e\u2066-\u2069]/.test(a.title + a.author) ||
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
      p.art >= 0 &&
      p.art < 6 &&
      [p.name, p.pitch, p.level, p.time, p.stack, p.reason, p.skills, p.done].every(text) &&
      list(p.steps) &&
      p.steps.length > 0)
  )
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
