// A separate, unscored example for each concept. The grading engine never reads this state.
export const experiments = [
  {
    prompt: 'Three workers share 18 seconds equally. How long does each get?',
    choices: [3, 6, 9],
    start: 3,
    min: 2,
    max: 6,
    variable: 'Workers',
    unit: 's',
    explain: 'The budget stays fixed. Add a worker and every share gets shorter.',
  },
  {
    prompt: 'A feed has 13 results, with 6 per page. How many pages do you need?',
    choices: [2, 3, 6],
    start: 13,
    min: 6,
    max: 18,
    variable: 'Results',
    unit: 'pages',
    explain: 'A single leftover result needs a page of its own. Compare 12 results with 13.',
  },
  {
    prompt: 'Three runs take 8, 14 and 23 ms. What’s the range?',
    choices: [9, 14, 15],
    start: 23,
    min: 1,
    max: 30,
    variable: 'Third run (ms)',
    unit: 'ms',
    explain:
      'Subtract the shortest run from the longest. Move the third run between the other two.',
  },
  {
    prompt: 'Three runs take 8, 14 and 23 ms. What’s the median?',
    choices: [8, 14, 15],
    start: 23,
    min: 1,
    max: 30,
    variable: 'Third run (ms)',
    unit: 'ms',
    explain: 'The middle value by rank wins. See what happens when the third run drops below 14.',
  },
  {
    prompt: 'A build had 5 errors. The next build still has 3 of those. How many disappeared?',
    choices: [2, 3, 5],
    start: 3,
    min: 0,
    max: 5,
    variable: 'Shared errors',
    unit: 'removed',
    explain: 'Subtract the shared errors from the first build. New errors have no effect here.',
  },
  {
    prompt:
      'Two builds each report 5 errors. Only 3 are shared. How many were added or removed in total?',
    choices: [0, 2, 4],
    start: 3,
    min: 0,
    max: 5,
    variable: 'Shared errors',
    unit: 'changes',
    explain: 'Each unshared error appears on only one side. Equal counts can hide replacements.',
  },
]
export function model(id: number, n: number) {
  const times = [8, 14, n].sort((a, b) => a - b)
  switch (id) {
    case 0:
      return { value: 18 / n, formula: `18 ÷ ${n}` }
    case 1:
      return { value: Math.ceil(n / 6), formula: `Round up ${n} ÷ 6` }
    case 2:
      return { value: times[2] - times[0], formula: `${times[2]} − ${times[0]}` }
    case 3:
      return { value: times[1], formula: `Middle of ${times.join(', ')}` }
    case 4:
      return { value: 5 - n, formula: `5 − ${n}` }
    case 5:
      return { value: 2 * (5 - n), formula: `${5 - n} out + ${5 - n} in` }
    default:
      throw Error('Unknown concept')
  }
}
