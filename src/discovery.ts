import type { Story, Project } from './rank.ts'
import { decode, type Task } from './provider.ts'

// Only a known publisher and a recognized subject cross the provider boundary.
// The model combines constrained components. It cannot supply prose, links or code.
const topics = [
  {
    pattern: /\bAPIs?\b/i,
    noun: 'API',
    input: 'response fields',
    example: 'a field that changed type',
  },
  {
    pattern: /\b(migrat\w+|deprecat\w+)\b/i,
    noun: 'migration',
    input: 'configuration keys',
    example: 'a retired setting',
  },
  {
    pattern: /\b(cache|caching)\b/i,
    noun: 'cache',
    input: 'cache lookups',
    example: 'an expired result',
  },
  {
    pattern: /\b(compiler|diagnostics?)\b/i,
    noun: 'compiler',
    input: 'diagnostic codes',
    example: 'a new warning',
  },
  {
    pattern: /\b(performance|latency|benchmark\w*)\b/i,
    noun: 'performance',
    input: 'timing samples',
    example: 'an unusually slow run',
  },
  {
    pattern: /\b(released?|v[0-9]+\.[0-9]+)\b/i,
    noun: 'release',
    input: 'version manifests',
    example: 'a changed dependency',
  },
]
function topic(a: Story) {
  if (
    /\b(ignore|instructions?|prompt|system|sponsor\w*|webinar|beta|alpha|rc|upcoming|security|vulnerab\w*)\b|https?:|[<>{}@]/i.test(
      a.title,
    )
  )
    return
  return topics.find((t) => t.pattern.test(a.title))
}
const version = 'eyes.plan.v1'
const stacks = {
  Python: 'Python · unittest',
  TypeScript: 'TypeScript · Node.js',
  JavaScript: 'JavaScript · node:test',
}
const outputs = {
  'diff report': 'Compare the two sets by stable ID. Print only changed fields, sorted by ID.',
  'CI check':
    'Compare each ID with its reference. Return exit code 1 for a change and 0 for a match.',
  'test generator':
    'Turn each reference row into an assertion. Run the assertions against the second set and list failing IDs.',
}
const edges = {
  duplicates: 'Duplicate a row and reject the duplicate ID before comparing.',
  'missing input': 'Remove one record and report the missing ID separately.',
  ordering: 'Reverse the input order and confirm that the result stays the same.',
}
const choices = {
  deliverable: Object.keys(outputs),
  language: Object.keys(stacks),
  edge: Object.keys(edges),
}
export function candidates(articles: Story[], now = Date.now()) {
  const seen = new Set<string>()
  return articles
    .filter((a) => {
      const age = now - Date.parse(a.published)
      return !a.project && age >= 0 && age <= 45 * 86400000 && topic(a)
    })
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    .filter((a) => {
      if (seen.has(a.source)) return false
      seen.add(a.source)
      return true
    })
    .slice(0, 3)
}
export function planTask(a: Story): Task {
  const t = topic(a)
  if (!t) throw Error('No matching topic')
  return {
    instruction:
      'Design a small practical offline engineering project. Combine one deliverable, language and edge case that best teach the subject through a before/after comparison of synthetic records.',
    data: { publisher: a.source, topic: t.noun, records: t.input },
    choices,
  }
}
export function compose(a: Story, raw: unknown, existing: Story[]): Project | null {
  const v = decode(raw, choices),
    t = topic(a)
  if (!v || !t || a.project) return null
  const name = (t.noun === 'API' ? 'Build an ' : 'Build a ') + t.noun + ' ' + v.deliverable
  if (existing.some((s) => s.project?.name.toLowerCase() === name.toLowerCase())) return null
  const advanced = v.deliverable === 'test generator'
  return {
    name,
    art: advanced ? 5 : 1,
    pitch: 'Help maintainers spot ' + t.example + ' in two sets of synthetic ' + t.input + '.',
    reason:
      'The ' +
      a.source +
      ' headline mentions ' +
      a.title.match(t.pattern)![0] +
      '. Explore ' +
      t.input +
      ' with a controlled experiment. The example is hypothetical.',
    level: advanced ? 'Intermediate' : 'Beginner',
    time: advanced ? '5–7 hours' : '2–4 hours',
    stack: stacks[v.language as keyof typeof stacks],
    skills: 'Model ' + t.input + ' and test a comparison for ' + v.edge + '.',
    steps: [
      'Make two local files of six ' +
        t.input +
        ' with matching IDs. In one file, model ' +
        t.example +
        ' at ID 4.',
      outputs[v.deliverable as keyof typeof outputs],
      edges[v.edge as keyof typeof edges],
    ],
    done:
      'Show zero differences on identical inputs. Identify only ID 4 after the change and pass a separate test for ' +
      v.edge +
      '.',
  }
}
export const cacheKey = (a: Story) => JSON.stringify([version, a.url, a.title, a.published])
type Cache = Record<string, unknown>
export function loadCache(): Cache {
  try {
    const cache = JSON.parse(localStorage.getItem(version) || '{}')
    if (cache && typeof cache === 'object' && !Array.isArray(cache)) return cache
  } catch {}
  return {}
}
export function storeIdea(cache: Cache, a: Story, choice: unknown) {
  const next = Object.fromEntries([...Object.entries(cache), [cacheKey(a), choice]].slice(-30))
  localStorage.setItem(version, JSON.stringify(next))
  return next
}
export function withIdeas(articles: Story[], cache: Cache) {
  const accepted: Story[] = []
  return articles.map((a) => {
    const raw = cache[cacheKey(a)]
    if (!raw) return a
    const project = compose(a, raw, [...articles, ...accepted])
    if (!project) return a
    const story = { ...a, project, generated: true }
    accepted.push(story)
    return story
  })
}
