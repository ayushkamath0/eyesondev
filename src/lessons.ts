import type { Task } from './provider.ts'
import type { Story } from './rank.ts'
import archive from './journeys.json' with { type: 'json' }

export type Challenge = {
  id: string
  url: string
  language: 'Python' | 'JavaScript' | 'TypeScript'
  title: string
  task: string
  params: string[]
  starter: string
  tests: { input: number[]; expected: number }[]
  hints: string[]
  solution: string
  why: string
  focus: string
}
export const journeys: Story[] = archive
export const lessons: Challenge[] = [
  {
    id: 'pages',
    url: archive[0].url,
    language: 'JavaScript',
    title: 'Count every page',
    task: 'A release list may span multiple requests. Return the fewest pages needed for total versions at a positive page size. Count a partial page, but never count an empty one.',
    params: ['total', 'size'],
    starter: 'const pages = total / size;\nreturn pages;',
    tests: [
      { input: [23, 10], expected: 3 },
      { input: [20, 10], expected: 2 },
      { input: [0, 10], expected: 0 },
      { input: [1, 10], expected: 1 },
    ],
    hints: [
      'After two full pages, where do the last three versions go?',
      'A request can return fewer items than its limit. Any positive remainder needs a page of its own.',
      'Compare the outputs for 20 and 23 items. Which value needs rounding?',
      'Find the quotient, then choose the smallest integer at least that large.',
    ],
    solution: 'return Math.ceil(total / size);',
    why: 'Ceiling keeps whole quotients unchanged and rounds a leftover fraction up to one more page. Zero stays zero.',
    focus: 'a partial page',
  },
  {
    id: 'median',
    url: archive[1].url,
    language: 'Python',
    title: 'Find the middle timing',
    task: 'A single slow trial can skew the average. Return the median of three integer timings in any order, including ties. Use min and max without sorting.',
    params: ['a', 'b', 'c'],
    starter: 'total = a + b + c\nreturn total / 3',
    tests: [
      { input: [1, 2, 90], expected: 2 },
      { input: [7, 2, 4], expected: 4 },
      { input: [8, 8, 3], expected: 8 },
      { input: [0, 0, 0], expected: 0 },
    ],
    hints: [
      'Which measurement would stay in the middle if the slowest run doubled?',
      'The median depends on order, not the size of the largest outlier.',
      'Identify one smallest and one largest observation. A tie still counts as two observations.',
      'Start with the sum. Remove one copy of each extreme.',
    ],
    solution: 'return a + b + c - min(a, b, c) - max(a, b, c)',
    why: 'Each measurement contributes once. Removing one minimum and one maximum leaves exactly the middle value, including when two or three are equal.',
    focus: 'a duplicate timing',
  },
  {
    id: 'diagnostics',
    url: archive[2].url,
    language: 'TypeScript',
    title: 'Measure diagnostic churn',
    task: 'Two compilers can report the same number of errors on different lines. Given counts before, after and shared, return how many diagnostics were added or removed in total. Inputs are valid counts of distinct diagnostics.',
    params: ['before', 'after', 'shared'],
    starter: 'const change = after - before;\nreturn change;',
    tests: [
      { input: [3, 3, 1], expected: 4 },
      { input: [5, 2, 2], expected: 3 },
      { input: [0, 4, 0], expected: 4 },
      { input: [4, 4, 4], expected: 0 },
    ],
    hints: [
      'Can two equal counts describe different errors?',
      'A shared diagnostic belongs to both lists. It is neither a removal nor an addition.',
      'Count the errors unique to the earlier compiler separately from the errors unique to the later one.',
      'Remove the overlap from each count before combining the two remaining groups.',
    ],
    solution:
      'const removed = before - shared;\nconst added = after - shared;\nreturn removed + added;',
    why: 'Each shared diagnostic contributes once to both original counts. Subtracting it from each side leaves the two disjoint groups that changed.',
    focus: 'a replacement with no net change',
  },
]
export const challengeFor = (s: Story) => lessons.find((c) => c.url === s.url)
export const ext = (c: Challenge) =>
  ({ Python: 'py', TypeScript: 'ts', JavaScript: 'js' })[c.language]
export function signature(c: Challenge) {
  const py = c.language === 'Python',
    ts = c.language === 'TypeScript'
  const args = c.params.map((k) => k + (ts ? ': number' : '')).join(', ')
  return py
    ? 'def ' + c.id + '(' + args + '):'
    : 'function ' + c.id + '(' + args + ')' + (ts ? ': number' : '') + ' {'
}
export function program(c: Challenge, code: string) {
  const py = c.language === 'Python'
  const lines = [
    (py ? '# ' : '// ') + c.url,
    signature(c),
    ...code.split('\n').map((line) => (py ? '    ' : '  ') + line),
    py ? '' : '}',
    '',
  ]
  for (const t of c.tests) {
    const call = c.id + '(' + t.input.join(', ') + ')'
    lines.push(
      py
        ? 'assert ' + call + ' == ' + t.expected
        : 'if (' + call + ' !== ' + t.expected + ') throw Error("Check ' + call + '");',
    )
  }
  return lines.join('\n') + '\n'
}
export function scaffold(s: Story) {
  const p = s.project!
  return [
    '"""Local project checklist. Replace each pending check with evidence from your implementation."""',
    'import unittest',
    '',
    'SOURCE = ' + JSON.stringify(s.url),
    'GOAL = ' + JSON.stringify(p.done),
    '',
    'class Milestones(unittest.TestCase):',
    ...p.steps.map(
      (step, i) =>
        '    def test_step_' +
        (i + 1) +
        '(self):\n        self.fail(' +
        JSON.stringify(step) +
        ')\n',
    ),
    'if __name__ == "__main__":',
    '    unittest.main()',
    '',
  ].join('\n')
}
export function canAdvance(level: number, tried: boolean, solution = false) {
  return level < 5 && (level === 0 || tried) && (level !== 4 || solution)
}
// Only reviewed math expressions using public parameter names can be shared.
export function shareable(c: Challenge, code: string) {
  if (!code.trim() || code.length > 320) return false
  const allowed = new Set([
    ...c.params,
    'return',
    'const',
    'let',
    'Math',
    'ceil',
    'floor',
    'max',
    'min',
    'abs',
    'total',
    'pages',
    'change',
    'added',
    'removed',
    '0',
    '1',
    '2',
    '3',
  ])
  return (
    (code.match(/\w+|[^\s]/g) || []).every((t) => allowed.has(t) || /^[+*/%.,;()=-]$/.test(t)) &&
    !/\/\/|\/\*|--|:/.test(code)
  )
}
export function tutorTask(
  c: Challenge,
  level: number,
  skill: string,
  failed: number[],
  code?: string,
): Task {
  if (
    level < 1 ||
    level > 4 ||
    !Number.isInteger(level) ||
    (code !== undefined && !shareable(c, code))
  )
    throw Error('Context unavailable')
  return {
    instruction:
      'Choose the most useful coaching angle and teaching style at this hint level. Compare inputs for edge cases. Prefer tracing a failing example if the learner is stuck. Never provide a solution.',
    data: {
      exercise: c.task,
      skill: ['Beginner', 'Intermediate', 'Advanced'].includes(skill) ? skill : 'Beginner',
      level,
      failedCases: failed.map((i) => c.tests[i]),
      ...(code ? { code } : {}),
    },
    choices: {
      focus: ['first failing case', 'boundary case', 'invariant'],
      method: ['trace', 'contrast'],
    },
  }
}
export function coaching(
  c: Challenge,
  choice: Record<string, string>,
  failed: number[],
  level: number,
) {
  const i = choice.focus === 'boundary case' ? c.tests.length - 1 : (failed[0] ?? 0)
  const t = c.tests[i]
  const example = 'For (' + t.input.join(', ') + '), the target is ' + t.expected + '. '
  const prompt =
    choice.focus === 'invariant' ? 'What should remain true for ' + c.focus + '? ' : example
  return (
    prompt +
    (choice.method === 'trace'
      ? 'What does each intermediate value represent?'
      : 'Which input could you change without changing the result?') +
    ' ' +
    c.hints[level - 1]
  )
}
