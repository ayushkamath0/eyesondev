import { concepts, levels } from './curriculum.ts'
import { lessons } from './lessons.ts'
import type { Preferences } from './rank.ts'
export const intervals = [1, 3, 7, 14, 30]
export const threshold = 0.8
export const day = 86400000
export const goals = ['Build an API client', 'Analyze measurements', 'Debug a migration']
export const backgrounds = ['Just starting', 'Some projects', 'Working developer']
export const minutes = [5, 10, 20]
export const duration = (value?: number) =>
  value === 5 ? 5 : value === 20 || value === 30 ? 20 : 10
export type Survey = {
  known: string[]
  track: number
  goal: number
  experience: string
  time: number
}
export const initial: Survey = {
  known: [],
  track: 0,
  goal: 0,
  experience: backgrounds[0],
  time: 10,
}
export function preference(p: Preferences, s?: Survey) {
  if (!s) return p
  const topics = [
    ...p.topics,
    ...s.known,
    ...(s.known.includes('JavaScript') ? ['Node.js', 'React'] : []),
    ...(s.known.includes('Python') ? ['Python Insider'] : []),
    ...[
      ['Rust', 'APIs'],
      ['Python Insider', 'Data'],
      ['TypeScript', 'Testing'],
    ][s.track],
    ['Backend', 'Data', 'Tooling'][s.goal],
  ]
  return { ...p, topics: [...new Set(topics)] }
}
export type Attempt = {
  id: string
  at: number
  concept: number
  level: number
  kind: number
  variant: number
  assisted: boolean
  correct: boolean
  confidence: number
  mode: 'check' | 'review' | 'mix' | 'explore'
}
export type Progress = { survey?: Survey; skipped?: boolean; log: Attempt[] }
export const empty = (): Progress => ({ log: [] })
export const progressKey = 'eyes.study.v1'
export function validateProgress(p: Progress) {
  const s = p?.survey
  const index = (x: number, size: number) => Number.isSafeInteger(x) && x >= 0 && x < size
  return (
    Array.isArray(p?.log) &&
    (!s ||
      (Array.isArray(s.known) &&
        s.known.every((x) =>
          ['JavaScript', 'Python', 'TypeScript', 'Rust', 'APIs', 'Testing'].includes(x),
        ) &&
        index(s.track, 3) &&
        index(s.goal, 3) &&
        backgrounds.includes(s.experience) &&
        [...minutes, 15, 30].includes(s.time))) &&
    p.log.every(
      (a) =>
        a &&
        typeof a.id === 'string' &&
        index(a.at, 8e15) &&
        index(a.concept, concepts.length) &&
        index(a.level, levels.length) &&
        index(a.kind, 6) &&
        index(a.variant, 1e6) &&
        index(a.confidence, 3) &&
        typeof a.assisted === 'boolean' &&
        typeof a.correct === 'boolean' &&
        ['check', 'review', 'mix', 'explore'].includes(a.mode),
    )
  )
}
export function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(progressKey) || 'null')
    if (validateProgress(p)) return p as Progress
  } catch {}
  return empty()
}
// Replay unique attempts. Only the current stage can contribute evidence.
export function state(log: Attempt[], id: number) {
  let passed = 0,
    interval = 0,
    due = 0,
    revisit = false
  const evidence = new Map<number, boolean>()
  const history = log.filter((a) => a.concept === id)
  const builds: Attempt[] = [],
    recalls: Attempt[] = []
  let misses = 0
  for (const a of history) {
    if (a.assisted || a.mode === 'explore') continue
    if (a.mode !== 'check') {
      if (!passed || a.level !== passed - 1) continue
      if (!a.correct) {
        revisit = true
        interval = 0
        due = a.at
      } else if (a.at >= due) {
        if (!revisit && a.mode === 'review') recalls.push(a)
        interval = revisit ? 0 : Math.min(intervals.length - 1, interval + 1)
        revisit = false
        due = a.at + day * intervals[interval]
      }
      continue
    }
    if (a.level !== passed || passed === levels.length) continue
    if (a.kind === 5) {
      if (
        evidence.size === 5 &&
        [...evidence.values()].filter(Boolean).length >= 5 * threshold &&
        a.correct &&
        evidence.get(4)
      ) {
        passed++
        builds.push(a)
        evidence.clear()
        interval = 0
        misses = 0
        revisit = false
        due = due ? Math.min(due, a.at + day) : a.at + day
      }
    } else {
      if (!a.correct) misses++
      // Combining an older partial attempt from a second device cannot revoke a pass.
      evidence.set(a.kind, a.correct || evidence.get(a.kind) === true)
    }
  }
  const score = [...evidence.values()].filter(Boolean).length
  const last = [...history].reverse().find((a) => a.mode === 'check' && !a.assisted)
  const retry =
    last?.mode === 'check' &&
    !last.correct &&
    last.level === passed &&
    !last.assisted &&
    last.kind !== 5 &&
    !evidence.get(last.kind) &&
    history.filter(
      (a) => a.mode === 'check' && a.level === passed && a.kind === last.kind && !a.assisted,
    ).length === 1
  const next = retry
    ? last.kind
    : ([0, 1, 2, 3, 4].find((k) => !evidence.has(k)) ??
      (!evidence.get(4)
        ? 4
        : score < 5 * threshold
          ? [...evidence].find(([, pass]) => !pass)![0]
          : 5))
  return { passed, history, score, revisit, due, next, evidence, misses, builds, recalls }
}
export function plan(p: Progress, now: number) {
  const stats = concepts.map((c) => state(p.log, c.id))
  const focus = p.survey?.track ?? 0
  const ranked = [...concepts].sort(
    (a, b) =>
      Number(b.track === focus) - Number(a.track === focus) ||
      Number(b.track === p.survey?.goal) - Number(a.track === p.survey?.goal) ||
      stats[a.id].passed - stats[b.id].passed ||
      a.id - b.id,
  )
  const due = concepts
    .filter((c) => stats[c.id].due && stats[c.id].due <= now)
    .sort((a, b) => stats[a.id].due - stats[b.id].due)
  const next = due[0] ?? ranked.find((c) => stats[c.id].passed < 4) ?? ranked[1]
  return { stats, due, next, ranked }
}
export function build(id: number, level: number, variant: number) {
  const c = concepts[id],
    base = lessons[c.track]
  const offset = 1 + variant
  const scenarios = [
    [
      'Share total seconds equally between size workers.',
      'Reserve one second per worker before splitting total seconds equally. Return each remaining share.',
      'Estimate per-worker seconds for two identical runs sharing a total of total seconds across size workers per run.',
      'A battery loses one unit to setup per station. Divide the remaining total energy equally between size stations for two nights. Return the per-station nightly amount.',
    ],
    [
      'Return the minimum page count for total items, size per page.',
      'Return empty slots on the last page. An empty list has zero empty slots.',
      'Count batches if one slot per batch is reserved for a header. size is at least two.',
      'Pack total identical samples in trays of size slots. Each tray requires a control in one slot. Return unused sample slots across all trays. size is at least two.',
    ],
    [
      'Return the span of readings a, b and c.',
      'Return twice the span to convert each unit to two milliseconds.',
      'Return half the span as a symmetric error radius.',
      'A sensor’s scale doubles each reading and adds a fixed bias. Return the calibrated span plus one unit of safety margin at each end.',
    ],
    [
      'Return the middle reading among a, b and c.',
      'Convert the median to milliseconds by multiplying by 1000.',
      'Return the distance from the largest reading to the median.',
      'Two identical deliveries each take the typical (median) duration. Return how much longer a worst-case pair takes than that typical pair.',
    ],
    [
      'Count removals from before, after and shared.',
      'Report minutes lost when each removal costs three minutes.',
      'Return removals plus one audit per earlier item, even if retained.',
      'Restoring each lost habitat costs two units. Monitoring each retained habitat costs one. Return total cost.',
    ],
    [
      'Count additions and removals together.',
      'Return total effort at two minutes per change.',
      'Charge two minutes for a removal and one for an addition. Return total minutes.',
      'Restoring each removed habitat costs two units. Each added one costs three. Include one survey per retained habitat. Return the combined cost.',
    ],
  ]
  const data = [
    [
      [12, 2],
      [9, 2],
      [7, 4],
      [16, 8],
      [6, 3],
      [13, 3],
      [20 + offset, 2],
    ],
    [
      [0, 3],
      [1, 4],
      [9, 3],
      [11, 5],
      [8, 2],
      [6, 4],
      [17 + offset, 3],
    ],
    [
      [8, 1, 2],
      [0, 0, 0],
      [9, 9, 2],
      [3, 7, 3],
      [15, 4, 21],
      [2, 1, 0],
      [offset, 14, 6],
    ],
    [
      [0, 2, 0],
      [3, 3, 3],
      [5, 2, 4],
      [7, 7, 1],
      [9, 1, 15],
      [1, 0, 4],
      [2, offset, 8],
    ],
    [
      [0, 3, 0],
      [2, 0, 0],
      [4, 4, 4],
      [5, 5, 1],
      [3, 4, 1],
      [6, 2, 2],
      [offset + 2, 3, 1],
    ],
  ][Math.min(id, 4)]
  const tests = data.map((input) => {
    const [a, b, d] = input,
      span = Math.max(...input) - Math.min(...input),
      median = [...input].sort((x, y) => x - y)[1],
      gap = Math.max(...input) - median,
      removed = a - d,
      added = b - d
    const expected = [
      [a / b, a / b - 1, a / (2 * b), (a - b) / (2 * b)],
      [
        Math.ceil(a / b),
        Math.ceil(a / b) * b - a,
        Math.ceil(a / (b - 1)),
        Math.ceil(a / (b - 1)) * (b - 1) - a,
      ],
      [span, span * 2, span / 2, 2 * span + 2],
      [median, median * 1000, gap, 2 * gap],
      [removed, removed * 3, removed + a, 2 * removed + d],
      [removed + added, 2 * (removed + added), 2 * removed + added, 2 * removed + 3 * added + d],
    ][id][level]
    return { input, expected }
  })
  // A guided lab's reference solution must not pass the independent application.
  const extra = level === 0 && id % 2 === 1 ? 2 + (variant % 4) : 0
  const overhead = [
    '',
    'additional metadata requests',
    '',
    'milliseconds of fixed setup time per trial',
    '',
    'additional changes from a separate module',
  ][id]
  const task =
    scenarios[id][level] +
    (extra ? ' Include ' + extra + ' ' + overhead + ' in your returned total.' : '')
  return {
    ...base,
    tests: tests.map((t) => ({ ...t, expected: t.expected + extra })),
    task,
    starter: '',
  }
}
