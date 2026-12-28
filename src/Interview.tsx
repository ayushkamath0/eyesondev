import { useEffect, useState, useRef } from 'react'
import { Iris } from './Iris'
import { useStudio } from './studio'
import { fresh, progression, starter, tasks, pathNames, detect } from './frequency'
import { download } from './drafts'

export function Tags({ apply }: { apply: (tags: string[]) => void }) {
  const [msg, tell] = useState(''),
    paste = useRef<HTMLTextAreaElement>(null)
  const request = useRef(0)
  function extract(text: string) {
    if (
      !text.trim() ||
      text.length > 32000 ||
      /[\x00-\x08]/.test(text) ||
      text.startsWith('%PDF')
    ) {
      tell('Use plain text up to 32,000 characters. For a PDF, paste a short skills excerpt.')
      return
    }
    const tags = detect(text)
    apply(tags)
    tell(
      tags.length
        ? 'Possible matches added above. Check or remove them before saving.'
        : 'No exact matches. Select skills manually.',
    )
  }
  return (
    <details>
      <summary>Suggest skills from a goal or résumé</summary>
      <p>
        Optional. This browser matches keywords only. Use plain text, without contact details. We
        discard the input after matching. Only selected tags are saved. No AI or upload.
      </p>
      <label>
        Goal or skills excerpt
        <textarea
          ref={paste}
          autoComplete="off"
          maxLength={32000}
          placeholder="Backend interviews with Python and SQL"
        />
      </label>
      <button
        className="link"
        type="button"
        onClick={() => {
          request.current++
          const el = paste.current!
          extract(el.value)
          el.value = ''
        }}
      >
        Find skills
      </button>
      <label className="file-field">
        Text résumé · .txt, up to 32 KB
        <input
          type="file"
          accept=".txt,text/plain"
          onChange={async (e) => {
            const file = e.target.files?.[0],
              id = ++request.current
            e.target.value = ''
            if (!file) return
            if (
              !/\.txt$/i.test(file.name) ||
              file.size > 32000 ||
              (file.type && file.type !== 'text/plain')
            )
              return tell('Choose a plain .txt file under 32 KB or paste an excerpt.')
            try {
              const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
              if (id === request.current) extract(raw)
            } catch {
              tell('Unable to read plain UTF-8 text. Paste skills instead.')
            }
          }}
        />
      </label>
      <p role="status">{msg}</p>
    </details>
  )
}

const blocks = [
  'Return the first ID with total 1, or None',
  'Create an empty map',
  'Read the original IDs in order again',
  'Add one to each ID’s running count',
]
function Stream() {
  const [n, set] = useState(2),
    events = ['api', 'db', 'api', 'ui', 'db']
  return (
    <>
      <p>
        Repeated alerts can hide a one-off incident. Select a point in the log. Notice when the
        first candidate stops being unique.
      </p>
      <div className="stream">
        {events.map((x, i) => (
          <button
            key={i}
            aria-label={'Read through event ' + (i + 1) + ' ' + x}
            aria-pressed={i < n}
            onClick={() => set(i + 1)}
          >
            {x}
          </button>
        ))}
      </div>
      <output>
        After {n} events ·{' '}
        {['api', 'db', 'ui']
          .map((x) => x + ' ' + events.slice(0, n).filter((k) => x === k).length)
          .join(' · ')}
      </output>
      <p>
        After all five, only ui occurs once. Count first, then scan in arrival order. Returning
        early during counting would miss later duplicates.
      </p>
    </>
  )
}

export function Interview() {
  const { data, set } = useStudio(),
    f = data.frequency ?? fresh,
    i = f.step
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const [note, tell] = useState(''),
    [answer, type] = useState(''),
    [order, pick] = useState<number[]>([]),
    [hint, reveal] = useState(0)
  const [confidence, rate] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const task = i === 5 ? tasks[0] : i === 7 ? tasks[1] : undefined
  const waiting = i === 8 && !!f.due && f.due > now
  const recall = (f.count ?? 0) % 3
  const prompts = [
    'A service records login IDs in order. Which approach finds the earliest ID that occurs only once in the whole log?',
    '',
    'Trace A, B, A, C, B. Which ID occurs exactly once?',
    '',
    'Fill the gap to count every key, including repeats.',
    '',
    'Why can this solve first-unique in expected linear time?',
    '',
    [
      'From memory, which value is the first singleton in x, z, z, y, x, w?',
      'How many disjoint same-label pairs can be made from p, q, p, p, q, p?',
      'Which strategy preserves first occurrence order when removing duplicates?',
    ][recall],
  ]
  const options: Record<number, string[]> = {
    0: [
      'Return the first ID you see',
      'Count all IDs, then scan the input for a total of one',
      'Sort the IDs and return the first singleton',
    ],
    2: ['A', 'B', 'C'],
    4: ['counts.get(key, 0) + 1', 'counts[key] + 1', '1'],
    6: [
      'Two passes require quadratic time',
      'A set preserves every frequency in constant space',
      'Each count reflects the prefix seen. Two passes use expected O(n) time and O(k) space for k distinct IDs.',
    ],
    8: [
      ['z', 'y', 'w'],
      ['2', '4', '3'],
      [
        'Sort, then remove adjacent repeats',
        'Append only previously unseen IDs while scanning',
        'Remove every repeated ID',
      ],
    ][recall],
  }
  const correct = [1, 0, 2, 0, 0, 0, 2, 0, [1, 2, 1][recall]][i]
  const done = (assisted = false) => {
    const next = progression(f, Date.now(), assisted)
    set({ frequency: next, intent: 'Interviews' })
    tell('')
    pick([])
    type('')
    reveal(0)
    rate(false)
    requestAnimationFrame(() => heading.current?.focus())
  }
  const check = () => {
    const ok = i === 3 ? order.join('') === '1320' : +answer === correct
    if (!ok) {
      set({ frequency: { ...f, miss: true } })
      tell(
        (confidence ? 'You were confident. Check the counterexample. ' : '') +
          [
            'A later occurrence can disqualify the first ID. Sorting loses arrival order. Try the walkthrough.',
            '',
            'Cross out both copies of A and B.',
            'Initialize before counting. Scan in arrival order only after every count is known. Undo the last line or rebuild your order.',
            'What value does a missing key have before its first occurrence?',
            '',
            'A second pass adds n operations. It does not multiply the first pass.',
            '',
            'Track the total and the order separately. Try again.',
          ][i],
      )
      return
    }
    done()
  }
  const explain = [
    '',
    'You chose a strategy. See why order matters.',
    'Now trace a different stream.',
    'Rebuild the algorithm from its parts.',
    'The order works. Complete the update.',
    'Your next test is a Python implementation.',
    'The local result is self-reported. Check the reasoning.',
    'Try a different problem without looking back.',
    '',
  ][i]
  return (
    <article className="interview">
      <div className="split">
        <a href="#Learn">← Learn</a>
        <a
          href="#Briefing"
          onClick={() => set({ frequency: f, intent: waiting ? data.intent : 'Interviews' })}
        >
          {waiting ? 'Done for today' : 'Pause'}
        </a>
      </div>
      <p className="label">Interview practice · Frequency maps · {i + 1} / 9</p>
      <progress value={waiting && f.reviewed ? 9 : i} max={9} aria-label="Path position" />
      <div className="prompt">
        <Iris
          className="companion"
          mood={waiting ? 'proud' : note ? 'encouraging' : task ? 'thoughtful' : 'curious'}
        />
        <h1 ref={heading} tabIndex={-1}>
          {waiting ? 'Session complete' : pathNames[i]}
        </h1>
      </div>
      {waiting ? (
        <>
          <p>Strategy and complexity checked in the browser. Coding outcomes are your reports.</p>
          <p>
            First unique ·{' '}
            {f.first === 'reported' ? 'independent pass (self-report)' : 'guided practice'}
            <br />
            Transfer ·{' '}
            {f.transfer === 'reported' ? 'independent pass (self-report)' : 'guided practice'}
          </p>
          <p>
            {f.reviewed
              ? f.count
                ? 'Correct on first recall.'
                : 'Recall needed a retry.'
              : 'Retention is still unknown.'}{' '}
            Next recall · {new Date(f.due!).toLocaleString()}
          </p>
          <p>
            Stretch · Design a deduplicator for incident IDs that preserves arrival order. What
            would you keep in memory, and how would you test repeated IDs?
          </p>
          <a href="#Projects">Apply this to a project →</a>
        </>
      ) : (
        <>
          <p role="status">
            {i === 5 && !f.miss && !f.guided
              ? 'You can try the implementation now. Opening help records guided practice.'
              : explain}
          </p>
          {i === 1 ? (
            <>
              <Stream />
              <button className="action" onClick={() => done()}>
                Try a trace →
              </button>
            </>
          ) : task ? (
            <>
              <p>{task.goal}</p>
              <pre>
                {task.name}({task.sample}) → {task.expected}
              </pre>
              <p>
                Work locally with Python 3. Replace the stub and run both commands. Six extra checks
                are included in the file and inspectable. No code is uploaded.
              </p>
              <button
                className="link"
                onClick={() => download(starter(i === 5 ? 0 : 1), task.name + '.py')}
              >
                Download Python + tests ↓
              </button>
              <pre>
                python {task.name}.py{'\n'}python {task.name}.py --check
              </pre>
              <details
                onToggle={(e) => {
                  if (e.currentTarget.open) set({ frequency: { ...f, guided: true } })
                }}
              >
                <summary>Get help · counts as guided practice</summary>
                {task.hints
                  .slice(0, 1 + hint)
                  .map((s, k) => (k === 4 ? <pre key={k}>{s}</pre> : <p key={k}>{s}</p>))}
                {hint < 4 && (
                  <button className="link" onClick={() => reveal(hint + 1)}>
                    {hint === 3 ? 'Show complete solution' : 'Next hint'}
                  </button>
                )}
                {i === 5 && <Stream />}
              </details>
              <p>After all seven cases pass, record how you solved it.</p>
              <button className="action" onClick={() => done(!!f.guided)}>
                {f.guided ? 'Passed with guidance' : 'Passed independently'}
              </button>
              {!f.guided && (
                <button className="link" onClick={() => done(true)}>
                  I used outside help
                </button>
              )}
            </>
          ) : (
            <>
              <h2>{i === 3 ? 'Select the lines in execution order.' : prompts[i]}</h2>
              {i === 4 && (
                <pre>
                  counts = {'{}'}
                  {'\n'}for key in items:{'\n'} counts[key] = ___
                </pre>
              )}
              {i === 3 ? (
                <>
                  <ol>
                    {order.map((n) => (
                      <li key={n}>{blocks[n]}</li>
                    ))}
                  </ol>
                  {blocks.map((x, n) => (
                    <button
                      className="choice-line"
                      key={n}
                      disabled={order.includes(n)}
                      onClick={() => pick([...order, n])}
                    >
                      {x}
                    </button>
                  ))}
                  <button className="link" onClick={() => pick(order.slice(0, -1))}>
                    Undo last line
                  </button>
                </>
              ) : (
                options[i].map((s, n) => (
                  <button
                    key={s}
                    className="choice-line"
                    aria-pressed={answer === String(n)}
                    onClick={() => type(String(n))}
                  >
                    {s}
                  </button>
                ))
              )}
              <label>
                <input
                  type="checkbox"
                  checked={confidence}
                  onChange={(e) => rate(e.target.checked)}
                />{' '}
                I’m confident about this answer
              </label>
              <p role="status">{note}</p>
              {i === 0 && f.miss ? (
                <button className="action" onClick={() => done()}>
                  Walk through an example →
                </button>
              ) : (
                <button
                  className="action"
                  disabled={i === 3 ? order.length !== 4 : answer === ''}
                  onClick={check}
                >
                  Check answer →
                </button>
              )}
              {i === 0 && !f.miss && (
                <button
                  className="link"
                  onClick={() => {
                    set({ frequency: { ...f, step: 1 }, intent: 'Interviews' })
                    tell('')
                    type('')
                  }}
                >
                  Start with the model
                </button>
              )}
              {i === 6 && (
                <p>
                  Explain the invariant aloud before checking. Consider a memory limit that rules
                  out storing every distinct ID.
                </p>
              )}
            </>
          )}
        </>
      )}
    </article>
  )
}
