import registry from '../publishers.json' with { type: 'json' }

type Publisher = {
  feed: string
  category: string
  prefix: string
  path?: string
  slash?: boolean
  label?: string
  license?: string
  terms: string
  mark: string
  limit?: number
}
export const publishers: Record<string, Publisher> = registry
export const names = Object.keys(publishers)
export const categories = [...new Set(Object.values(publishers).map((p) => p.category))].sort()
export function publisherLabel(name: string) {
  return publishers[name].label ?? name
}

export function officialArticle(url: unknown, name: string) {
  if (typeof url !== 'string' || !Object.hasOwn(publishers, name)) return false
  const { prefix, path, slash } = publishers[name]
  if (!url.startsWith(prefix) || /[\s\\]/.test(url)) return false
  const tail = url.slice(prefix.length).replace(/\/$/, '')
  return (
    tail.length <= 360 &&
    /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*(?:\/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*$/.test(tail) &&
    (!path || new RegExp('^' + path + '$').test(tail)) &&
    url === prefix + tail + (slash && !tail.endsWith('.html') ? '/' : '')
  )
}
