export const pathNames = [
  'Check your foundations',
  'See the counts',
  'Trace a stream',
  'Put the steps in order',
  'Complete the update',
  'First unique event',
  'Defend your approach',
  'Transfer across workflows',
  'Recall without notes',
]
export type Frequency = {
  step: number
  guided: boolean
  first?: 'practice' | 'reported'
  pairing?: 'practice' | 'reported'
  downloaded?: boolean
  placed?: boolean
  scaffolded?: boolean
  reasoningRetry?: boolean
  transfer?: 'practice' | 'reported'
  due?: number
  reviewed?: number
  miss?: boolean
  count?: number
  started?: number
}
export const fresh: Frequency = { step: 0, guided: false }
export const reviewDay = 86400000
export function progression(f: Frequency, now: number, assisted = false): Frequency {
  const record = f.guided || assisted ? 'practice' : 'reported'
  if (f.downloaded) f = { ...f, downloaded: false }
  switch (f.step) {
    case 0:
      return f.placed && !f.miss && !assisted
        ? { ...f, step: 5 }
        : { ...f, step: 1, scaffolded: true, miss: false }
    case 5:
      return {
        ...f,
        first: f.scaffolded || !f.placed ? 'practice' : record,
        step: 6,
        guided: false,
      }
    case 6:
      return { ...f, step: 7, reasoningRetry: !!f.miss, miss: false, guided: false }
    case 7:
      if (!f.pairing) return { ...f, pairing: record, guided: false }
      return { ...f, transfer: record, step: 8, guided: false, due: now + reviewDay }
    case 8: {
      if (!f.due || now < f.due) return f
      const count = f.miss ? 0 : (f.count ?? 0) + 1
      return {
        ...f,
        miss: false,
        reviewed: now,
        count,
        due: now + reviewDay * [1, 3, 7, 14][Math.min(count, 3)],
      }
    }
    default:
      return { ...f, step: f.step + 1, guided: false, miss: false }
  }
}
// Prompt variants are for practice, not secret tests.
export function probe(seed: number, recall = false) {
  const labels = ['A', 'B', 'C', 'D', 'E'].map((_, i) => 'ABCDE'[(i + seed) % 5])
  const ids = ['012031', '0101232', '001221', '0123143', '0123024', '01230132'][
    Math.floor(seed / 5) % 6
  ]
  const stream = Array.from(ids, (n) => labels[Number(n)])
  const once = stream.find((x) => stream.filter((y) => x === y).length === 1)
  const questions = [
    { label: 'First ID occurring exactly once (or NONE)', value: once ?? 'NONE' },
    {
      label: recall ? 'How many IDs occur at least twice?' : 'How many distinct IDs?',
      value: String(
        [...new Set(stream)].filter((x) => !recall || stream.filter((y) => x === y).length >= 2)
          .length,
      ),
    },
  ]
  if (!recall)
    questions.push({
      label:
        'If the last event were removed, which ID would be first to occur exactly once (or NONE)?',
      value:
        stream.slice(0, -1).find((x, _, arr) => arr.indexOf(x) === arr.lastIndexOf(x)) ?? 'NONE',
    })
  return { stream, questions }
}
export const tasks = [
  {
    name: 'first_unique',
    goal: 'Return the first event ID that occurs exactly once, or None if there is no such event.',
    sample: "['db','auth','db','cache']",
    expected: "'auth'",
    tests:
      "[([],None),(['x'],'x'),(['z','z'],None),(['b','a','b','c'],'a'),(['','q','q'],''),(['A','a'],'A')]",
    hints: [
      'Can the first item lose its unique status later?',
      'Keep a total for each ID before deciding.',
      'A set alone cannot distinguish one occurrence from two.',
      'Count all events, then walk the original list until a count equals one.',
      `def first_unique(items):
    counts = {}
    for key in items:
        counts[key] = counts.get(key, 0) + 1
    for key in items:
        if counts[key] == 1:
            return key
    return None`,
    ],
  },
  {
    name: 'pairable',
    goal: 'A build agent can compare two logs only when they have the same label. Return the maximum number of disjoint pairs. Each log can be used once.',
    sample: "['api','ui','api','api','ui']",
    expected: '2',
    tests:
      "[([],0),(['x'],0),(['x','x','x','x'],2),(['a','b','c'],0),(['a','b','a','b','b','b'],3),(['A','a'],0)]",
    hints: [
      'When can a log be matched safely?',
      'Each label can have at most one unmatched log after pairing.',
      'Do not count a third copy as a second pair.',
      'Toggle membership in a pending set. Count each removal.',
      `def pairable(items):
    waiting = set()
    pairs = 0
    for key in items:
        if key in waiting:
            waiting.remove(key)
            pairs += 1
        else:
            waiting.add(key)
    return pairs`,
    ],
  },
  {
    name: 'shortfall',
    goal: 'A library reconciles a day of orders (+ID) and cancellations (-ID), in any order. Return the total number of cancellations with no matching order for the same ID. Match each order at most once. IDs are nonempty and case-sensitive.',
    sample: "['-red','+blue','-red','+red']",
    expected: '1',
    tests:
      "[([],0),(['-x','+x'],0),(['+x','+x','-y','-y'],2),(['-R','+r'],1),(['-ab','+a','-ab','+ab','-z'],2),(['+z','+z'],0),(['-a','-a','+a','-b','+b','-b'],2)]",
    hints: [
      'Can an order for one ID cover a different ID?',
      'The final balance matters more than arrival order.',
      'Strip only the first sign. A surplus in one bucket must not erase a deficit in another.',
      'Add one per order and subtract one per cancellation by ID. Sum the magnitudes of negative totals.',
      `def shortfall(items):
    balance = {}
    for event in items:
        key = event[1:]
        balance[key] = balance.get(key, 0) + (1 if event[0] == '+' else -1)
    return sum(-v for v in balance.values() if v < 0)`,
    ],
  },
]
export function starter(index: number) {
  const t = tasks[index]
  return `# Python 3. Run python ${t.name}.py, then python ${t.name}.py --check
# ${t.goal}
# Input is a list of case-sensitive strings. Do not mutate the list.
import sys

def ${t.name}(items):
    raise NotImplementedError("Replace this line with your solution")

if __name__ == "__main__":
    cases = [(${t.sample}, ${t.expected})]
    if "--check" in sys.argv:
        cases += ${t.tests}
    for i, (items, expected) in enumerate(cases):
        original = items.copy()
        actual = ${t.name}(items)
        if items != original or type(actual) != type(expected) or actual != expected:
            raise SystemExit(f"Case {i+1}: {original!r} expected {expected!r}, got {actual!r}. Keep input unchanged.")
    print(f"{len(cases)} cases passed")
`
}
export const skills = ['Python', 'JavaScript', 'TypeScript', 'SQL', 'Rust', 'Testing', 'APIs']
export function detect(text: string) {
  return skills.filter((s) => new RegExp('\\b' + s + '\\b', 'i').test(text))
}
