import { lessons } from './lessons.ts'
const js = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/'
export const levels = ['Beginner', 'Developing', 'Intermediate', 'Advanced']
export const aims = [
  'Recognize the operation and explain its purpose.',
  'Apply the rule to a partly worked case.',
  'Trace a defect and implement a fix independently.',
  'Choose and defend a strategy in a new setting.',
]
export const concepts = [
  {
    name: 'Equal shares',
    track: 0,
    doc: js + 'Operators/Division#examples',
    read: 'MDN · Division examples',
    goal: 'Predict a quotient, including a fractional share.',
    example: 'Split 9 seconds between two tasks. Each gets 9 / 2 = 4.5 seconds.',
    hint: 'Which number is the total? Keep the fractional part when the resource is divisible.',
    why: 'Division gives each group the same share. Multiplying the share by the group count recovers the total.',
    decision: [
      'Divide the total by the group count to preserve equal shares',
      'Round up each share even if the shares exceed the budget',
      'Divide the group count by the budget',
    ],
    contexts: [
      'seconds across jobs',
      'credits across services',
      'GB across backups',
      'kWh across charging stations',
    ],
  },
  {
    name: 'Partial pages',
    track: 0,
    doc: js + 'Global_Objects/Math/ceil#examples',
    read: 'MDN · Using Math.ceil',
    goal: 'Cover every item with the fewest fixed-capacity batches.',
    example: 'A 14-seat shuttle moves 30 people in 3 trips. Two trips leave two people behind.',
    hint: 'Try filling one batch at a time. Does anything remain after the last full batch?',
    why: 'Ceiling rounds a positive fraction up, leaving exact multiples and zero unchanged.',
    decision: [
      'Round the quotient up only when capacity falls short',
      'Always schedule one extra batch for safety',
      'Ignore anything smaller than a full batch',
    ],
    contexts: [
      'versions into pages',
      'files into uploads',
      'rows into database writes',
      'samples into freezer trays',
    ],
  },
  {
    name: 'Range and extremes',
    track: 1,
    doc: 'https://docs.python.org/3/library/functions.html#min',
    read: 'Python · min and the nearby max entry',
    goal: 'Locate the largest and smallest measurement and calculate their distance.',
    example:
      'The readings 11, 5, 11 have spread 11 − 5 = 6. Repeating the largest value leaves the range unchanged.',
    hint: 'Mark the two ends of the sorted readings. Count the distance between them.',
    why: 'The range is the largest reading minus the smallest, regardless of their input positions.',
    decision: [
      'Subtract the minimum from the maximum to measure the full span',
      'Use the last minus the first because input order implies size',
      'Sum all readings to measure their separation',
    ],
    contexts: ['run times', 'upload delays', 'build durations', 'sensor readings'],
  },
  {
    name: 'Median of three',
    track: 1,
    doc: 'https://docs.python.org/3/library/statistics.html#statistics.median',
    read: 'Python · statistics.median',
    goal: 'Find the middle timing even when two readings tie or one is extreme.',
    example: 'For 12, 75, 8 the ordered values are 8, 12, 75. The median stays 12 if 75 doubles.',
    hint: 'Order three cards. Keep duplicates. Which card has one neighbor on each side?',
    why: 'The median of three is the second value by rank. One very large value can pull the mean away from that position.',
    decision: [
      'Use the middle rank so one extreme reading has limited influence',
      'Use the mean because an outlier has no effect on the sum',
      'Deduplicate readings before finding the middle',
    ],
    contexts: ['trial times', 'queue waits', 'response latencies', 'delivery times'],
  },
  {
    name: 'Removed items',
    track: 2,
    doc: js + 'Operators/Subtraction#examples',
    read: 'MDN · Subtraction examples',
    goal: 'Separate items unique to the earlier collection from the shared ones.',
    example:
      'Of 20 original tests, 16 remain. Four tests disappeared, even if new tests were added.',
    hint: 'Start with the older set. Cross off only the entries that still appear.',
    why: 'Every earlier item either remains or was removed. Subtract the overlap once from the earlier count.',
    decision: [
      'Count earlier items outside the overlap to isolate removals',
      'Subtract the new count even if some items are additions',
      'Count the entire earlier list including retained items',
    ],
    contexts: ['diagnostics', 'dependencies', 'API routes', 'protected habitats'],
  },
  {
    name: 'Symmetric difference',
    track: 2,
    doc: js + 'Global_Objects/Set/symmetricDifference#examples',
    read: 'MDN · Set symmetric difference examples',
    goal: 'Count distinct additions and removals, even with equal totals.',
    example: 'Moving from {oak, elm} to {elm, ash} changes two trees. Elm belongs to both sets.',
    hint: 'Draw two overlapping circles. Count each outer region separately.',
    why: 'Each shared identity occurs in both input counts. Excluding the overlap on each side leaves the changes.',
    decision: [
      'Count both exclusive regions so replacements are visible',
      'Use the absolute net change to detect every replacement',
      'Count each shared identity as one change',
    ],
    contexts: ['diagnostics', 'test IDs', 'schema fields', 'protected habitats'],
  },
].map((c, id) => ({
  ...c,
  id,
  prerequisite: id % 2 ? id - 1 : null,
  language: lessons[c.track].language,
}))
export type Concept = (typeof concepts)[number]
export const kinds = [
  'Recall',
  'Trace',
  'Debug',
  'Reason backwards',
  'Design decision',
  'Independent build',
]
export type Item = { prompt: string; answer: number; options?: string[]; explanation: string }
export function question(id: number, level: number, kind: number, variant: number): Item {
  const c = concepts[id],
    n = variant + level * 7 + kind * 3,
    a = 3 + n,
    b = 2 + (n % 5),
    x = c.contexts[level]
  const ask = (prompt: string, answer: number, explanation: string): Item => ({
    prompt,
    answer,
    explanation,
  })
  if (kind === 4) {
    const alternatives = [
      [
        'The output must recombine to the original budget. What check catches a rounding bug?',
        'Multiply one share by the group count and compare with the original total',
        'Ensure each share is an integer',
        'Compare the share to the number of groups',
      ],
      [
        'An extra empty request costs money. Which boundary test catches a client that always adds one page?',
        'Use a positive exact multiple of capacity, where an extra page is wasted',
        'Use only batches with one leftover item',
        'Only test with capacity larger than a positive total',
      ],
      [
        'A sensor adds the same offset to every observation. What happens to the range?',
        'It stays fixed because both endpoints move equally',
        'It grows by twice the offset',
        'It shifts by the offset just like the maximum',
      ],
      [
        'A colleague discards duplicates before computing the median. Which case exposes the error?',
        'Two tied low readings and a larger one, since the low rank must count twice',
        'Three distinct readings in increasing order',
        'Three identical values, since removing two changes their value',
      ],
      [
        'A migrated item is renamed. How can the removal count avoid treating a rename as a deletion?',
        'Match stable IDs before counting retained items',
        'Compare total list lengths only',
        'Use the new display name as identity',
      ],
      [
        'The two lists have repeated events for a single ID. Which preparation makes the change count meaningful?',
        'Deduplicate each list by stable ID before counting overlaps',
        'Count every occurrence in both lists',
        'Drop all IDs that appear more than once, including those unique to one side',
      ],
    ][id]
    const transfer = [
      [
        'Solar stations have different capacities but must receive equal energy. What must be checked first?',
        'Check the equal share against the smallest capacity so every station can accept it',
        'Divide by the largest capacity regardless of station count',
        'Round up each share until every station is full',
      ],
      [
        'A freezer tray now needs a control slot. How should you estimate the number of trays?',
        'Reserve one space per tray before rounding the required tray count up',
        'Reserve one space for the entire shipment',
        'Round down first and add a tray regardless of the remainder',
      ],
      [
        'Sensors use different units. How should you compare their spans?',
        'Convert to the same unit before comparing distances',
        'Compare raw spans directly even if scales differ',
        'Subtract the smallest reading from both spans',
      ],
      [
        'Delivery estimates must include rare delays as well as typical times. What should the report show?',
        'Pair the median with a separate delay measure because a rare extreme can leave the median unchanged',
        'Use only the median because it always identifies the longest delay',
        'Remove all slow readings before reporting risk',
      ],
      [
        'A habitat is restored under a new label. Which evidence supports a retained classification?',
        'A matching stable parcel ID in both surveys',
        'Equal counts in the two surveys',
        'The parcel name appears only in the later survey',
      ],
      [
        'Restoration costs differ between lost and newly protected sites. How do you estimate the budget?',
        'Weight the two exclusive regions separately, since additions and removals have different prices',
        'Multiply the net count change by the larger price',
        'Apply both prices to the intersection',
      ],
    ][id]
    const [prompt, right, wrong, other] = [
      [`For ${x}, which design meets the goal? ${c.goal}`, ...c.decision],
      alternatives,
      transfer,
    ][([0, 1, 0, 2][level] + variant) % 3]
    const order = (level + id + variant) % 3
    const options = [right, wrong, other]
    const choices = options.map((_, i) => options[(i + order) % 3])
    return { ...ask(prompt, (3 - order) % 3, right + '. ' + c.why), options: choices }
  }
  const gap = 7 + n,
    total = a * b + b / 2,
    partial = a * b + 1,
    high = a + gap + b,
    mid = a + b
  const trace = [
    [
      `${total} ${x.split(' across ')[0]} shared evenly across ${b} groups. How much per group?`,
      total / b,
      `${total} / ${b} = ${total / b}.`,
    ],
    [
      `Pack ${partial} ${x}, capacity ${b} per batch. How many batches?`,
      a + 1,
      `${a} batches hold ${a * b}. One more holds the remaining item.`,
    ],
    [
      `For ${x} [${mid}, ${high}, ${a}], what is the range?`,
      high - a,
      `${high} − ${a} = ${high - a}.`,
    ],
    [
      `Find the median of these ${x}: ${mid}, ${a}, ${high}.`,
      mid,
      `In order: ${a}, ${mid}, ${high}.`,
    ],
    [
      `Of ${high} earlier ${x}, ${a} remain. How many disappeared?`,
      high - a,
      `${high} − ${a} = ${high - a}.`,
    ],
    [
      `Two lists of distinct ${x} have sizes ${high} and ${mid}, with ${a} shared. How many additions plus removals?`,
      high + mid - 2 * a,
      `${high - a} removed and ${mid - a} added.`,
    ],
  ] as const
  const code = [
    [
      `const budget = ${a * b + 1}; return (budget - 1) / ${b};`,
      a,
      'Remove the reserve before dividing.',
    ],
    [`return Math.ceil(${a * b} / ${b});`, a, 'An exact multiple needs no spare batch.'],
    [
      `return max(${a}, ${a}, ${mid}) - min(${a}, ${a}, ${mid})`,
      b,
      'A tie at the minimum does not change the span.',
    ],
    [
      `return ${a}+${a}+${high} - min(${a},${a},${high}) - max(${a},${a},${high})`,
      a,
      'Only one copy of the tied minimum is removed.',
    ],
    [`const old = ${a + b}; return old - ${b};`, a, 'Remove the retained count once.'],
    [
      `const kept = ${a}; return (${mid} - kept) + (${mid} - kept);`,
      2 * b,
      'Two equally sized exclusive regions both count.',
    ],
  ] as const
  const debug = [
    [
      `A scheduler rounds down ${total} / ${b} before allocating equal shares. How much of the total is left unused?`,
      b / 2,
      'Multiply the discarded half by the number of groups.',
    ],
    [
      `A batcher uses floor for ${a * b + b - 1} items at capacity ${b}. How many items are missed?`,
      b - 1,
      'Only the remainder is missed.',
    ],
    [
      `For [${a}, ${high}, ${mid}], last minus first reports ${b}. By how much does it underestimate the range?`,
      gap,
      'The largest value exceeds the last by ' + gap + '.',
    ],
    [
      `A report uses the second input for [${a}, ${high}, ${mid}]. How far above the median is it?`,
      gap,
      'The second input is the maximum. The middle rank is ' + gap + ' lower.',
    ],
    [
      `Old and new both contain ${mid} items, ${a} kept. A net-count check reports no removals. How many did it miss?`,
      b,
      'Net size hides replacements.',
    ],
    [
      `A counter uses old + new − shared. Shared is ${a}. How much does it overcount total changes?`,
      a,
      'It still counts each shared ID once.',
    ],
  ] as const
  const inverse = [
    [
      `Each of ${b} workers used ${a}.5 seconds. What was the total budget?`,
      total,
      'Multiply the share by the worker count.',
    ],
    [
      `At capacity ${b}, what is the smallest item count needing ${a + 1} batches?`,
      partial,
      'Fill all earlier batches and add one.',
    ],
    [
      `The range is ${b} and the minimum is ${a}. Find the maximum.`,
      mid,
      'Add the span to the lower endpoint.',
    ],
    [
      `Three values have sum ${a + mid + high}, minimum ${a} and maximum ${high}. What is their median?`,
      mid,
      'Remove each endpoint once.',
    ],
    [
      `${a} original items remain and ${b} were removed. How many original items were there?`,
      mid,
      'Retained and removed groups partition the original list.',
    ],
    [
      `There were ${mid} total changes and ${b} removals. How many additions?`,
      a,
      'Subtract removals from all changes.',
    ],
  ] as const
  const [prompt, answer, explanation] = [trace, code, debug, inverse][kind][id]
  return ask((kind === 1 ? 'Predict the return value.\n' : '') + prompt, answer, explanation)
}
