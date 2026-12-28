import { useEffect, useState, useRef } from 'react'
import { Iris } from './Iris'
import { useStudio } from './studio'
import { fresh, probe, progression, starter, tasks, pathNames, detect } from './frequency'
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
  const index = i === 5 ? 0 : f.pairing ? 2 : 1
  const task = i === 5 || i === 7 ? tasks[index] : undefined
  const [seed] = useState(() => Math.floor(Math.random() * 30))
  const [responses, respond] = useState<string[]>([])
  const [help, openHelp] = useState(false)
  const downloaded = f.downloaded
  const guided = f.guided || (i === 5 && (!f.placed || f.scaffolded))
  const { stream, questions } = probe((seed + (f.count ?? 0) * 7) % 30, i === 8)
  const constructed = i === 0 || i === 8 || i === 6
  const inputs =
    i === 6
      ? [
          { label: 'How many full-list count calls on A, B, A, B?', value: '4' },
          { label: 'Worst case time for n items', value: 'O(N²)' },
          { label: 'Expected time with one counting pass and one lookup pass', value: 'O(N)' },
          { label: 'Extra space for that map with k distinct IDs', value: 'O(K)' },
          { label: 'Which ID should be returned for Z, B, B, A?', value: 'Z' },
        ]
      : questions
  const waiting = i === 8 && !!f.due && f.due > now
  const prompts: Record<number, string> = {
    0: 'Read the stream in arrival order. Work without notes to skip the walkthrough.',
    2: 'Trace A, B, A, C, B. Which ID occurs exactly once?',
    4: 'Fill the gap to count every key, including repeats.',
    6: 'This passes small tests. Why does it slow down on repeated IDs?',
    8: 'Reconstruct the result without notes.',
  }
  const options: Record<number, string[]> = {
    2: ['A', 'B', 'C'],
    4: ['counts.get(key, 0) + 1', 'counts[key] + 1', '1'],
  }
  const correct = i === 2 ? 2 : 0
  const done = (assisted = false) => {
    const next = progression(
      i === 0 ? { ...f, placed: !assisted && !f.miss } : f,
      Date.now(),
      assisted,
    )
    set({ frequency: next, intent: 'Interviews' })
    tell('')
    pick([])
    type('')
    reveal(0)
    openHelp(false)

    respond([])
    rate(false)
    requestAnimationFrame(() => heading.current?.focus())
  }
  const check = () => {
    const normalize = (v: string) => v.toUpperCase().replace(/\s/g, '').replace('^2', '²')
    const wrong = inputs.findIndex((q, k) => normalize(responses[k] ?? '') !== q.value)
    const ok = constructed
      ? wrong === -1
      : i === 3
        ? order.join('') === '1320'
        : +answer === correct
    if (!ok) {
      set({ frequency: { ...f, miss: true } })
      tell(
        (confidence ? 'You were confident. Check the counterexample. ' : '') +
          [
            'Let’s trace the totals together. Watch what changes when an ID returns.',
            '',
            'Cross out both copies of A and B.',
            'Initialize before counting. Scan in arrival order only after every count is known. Undo the last line or rebuild your order.',
            'What value does a missing key have before its first occurrence?',
            '',
            [
              'Does the loop stop if every ID repeats?',
              'Each count reads the entire input. Multiply by the number of calls.',
              'Are the two passes nested or consecutive?',
              'How many keys must be stored?',
              'Sorting changes the order. Check the original stream.',
            ][wrong],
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
    'See why order matters.',
    'Now trace a different stream.',
    'Rebuild the algorithm from its parts.',
    'The order works. Complete the update.',
    'Your next test is a Python implementation.',
    'The local result is self-reported. Check the reasoning.',
    f.pairing
      ? 'New context. Decide what state to keep before you code.'
      : 'Try a different problem without looking back.',
    '',
  ][i]
  return (
    <article className={'interview' + (!waiting && (constructed || task) ? ' bench' : '')}>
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
      <div className="bench-body">
        <div className="question-page">
          <div className="prompt">
            <Iris
              className="companion"
              mood={waiting ? 'proud' : note ? 'encouraging' : task ? 'thoughtful' : 'curious'}
            />
            <h1 ref={heading} tabIndex={-1}>
              {waiting
                ? 'Session complete'
                : i === 7
                  ? f.pairing
                    ? 'Reconcile orders'
                    : 'Pair build logs'
                  : pathNames[i]}
            </h1>
          </div>
          {!waiting && (
            <>
              {' '}
              <p role="status">
                {i === 5 && !guided
                  ? 'Try this without help. Opening a hint records guided practice.'
                  : i === 5
                    ? 'The walkthrough, help or an earlier placement applies. This counts as guided practice.'
                    : explain}
              </p>
              {task ? (
                <>
                  <p>{task.goal}</p>
                  <pre>
                    {task.name}({task.sample}) → {task.expected}
                  </pre>
                  <p>
                    Work locally with Python 3. Replace the stub and run both commands. Additional
                    checks are included in the file and inspectable. No code is uploaded.
                  </p>
                </>
              ) : (
                i !== 1 && (
                  <>
                    {' '}
                    <h2>{i === 3 ? 'Select the lines in execution order.' : prompts[i]}</h2>
                    {i === 4 && (
                      <pre>
                        counts = {'{}'}
                        {'\n'}for key in items:{'\n'} counts[key] = ___
                      </pre>
                    )}
                    {constructed && (
                      <>
                        {i === 6 ? (
                          <pre>
                            {
                              'for key in items:\n    if items.count(key) == 1:\n        return key\nreturn None'
                            }
                          </pre>
                        ) : (
                          <pre className="event-line" aria-label="Event stream">
                            {stream.join(', ')}
                          </pre>
                        )}
                        {i === 6 && (
                          <p>
                            Use Big O notation. Type ^ for exponents. Assume constant-size IDs and
                            expected constant-time map operations.
                          </p>
                        )}
                      </>
                    )}
                  </>
                )
              )}
            </>
          )}
        </div>
        <div className="answer-page">
          {waiting ? (
            <>
              <p>
                Browser questions · {f.reasoningRetry ? 'reasoning needed a retry' : 'completed'}.
                Python passes are self-reported, never verified here.
              </p>
              <p>
                First unique ·{' '}
                {f.first === 'reported' ? 'independent pass (self-report)' : 'guided practice'}
                <br />
                {f.pairing && (
                  <>
                    Build logs ·{' '}
                    {f.pairing === 'reported'
                      ? 'independent pass (self-report)'
                      : 'guided practice'}
                    <br />
                  </>
                )}
                {f.pairing ? 'Order reconciliation' : 'Build logs'} ·{' '}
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
              {i === 1 ? (
                <>
                  <Stream />
                  <button className="action" onClick={() => done()}>
                    Try a trace →
                  </button>
                </>
              ) : task ? (
                <>
                  <button
                    className="link"
                    onClick={() => {
                      download(starter(index), task.name + '.py')
                      set({ frequency: { ...f, downloaded: true } })
                    }}
                  >
                    Download Python + tests ↓
                  </button>
                  <pre>
                    python {task.name}.py{'\n'}python {task.name}.py --check
                  </pre>
                  <button
                    className="link"
                    aria-expanded={help}
                    onClick={() => {
                      if (!help) set({ frequency: { ...f, guided: true } })
                      openHelp(!help)
                    }}
                  >
                    Get help · counts as guided practice
                  </button>
                  {help && (
                    <div className="hint-sheet">
                      {task.hints
                        .slice(0, 1 + hint)
                        .map((s, k) => (k === 4 ? <pre key={k}>{s}</pre> : <p key={k}>{s}</p>))}
                      {hint < 4 && (
                        <button className="link" onClick={() => reveal(hint + 1)}>
                          {hint === 3 ? 'Show complete solution' : 'Next hint'}
                        </button>
                      )}
                      {i === 5 && <Stream />}
                    </div>
                  )}
                  <p>
                    After both local runs pass, report your result. The browser cannot verify Python
                    execution.{!downloaded && ' Download the file to start or resume.'}
                  </p>
                  <button className="action" disabled={!downloaded} onClick={() => done(!!guided)}>
                    {guided ? 'Passed with guidance' : 'Passed independently'}
                  </button>
                  {!guided && downloaded && (
                    <button className="link" onClick={() => done(true)}>
                      I used outside help
                    </button>
                  )}
                </>
              ) : (
                <>
                  {constructed ? (
                    <>
                      {inputs.map(({ label }, k) => (
                        <label key={label} className="trace-field">
                          {label}
                          <input
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={24}
                            value={responses[k] ?? ''}
                            onChange={(e) => {
                              const next = [...responses]
                              next[k] = e.target.value
                              respond(next)
                              tell('')
                            }}
                          />
                        </label>
                      ))}
                    </>
                  ) : i === 3 ? (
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
                      disabled={
                        constructed
                          ? inputs.some((_, k) => !responses[k]?.trim())
                          : i === 3
                            ? order.length !== 4
                            : answer === ''
                      }
                      onClick={check}
                    >
                      Check answer →
                    </button>
                  )}
                  {i === 0 && !f.miss && (
                    <button
                      className="link"
                      onClick={() => {
                        done(true)
                        tell('')
                        type('')
                      }}
                    >
                      Start with the worked example
                    </button>
                  )}
                  {i === 6 && (
                    <details>
                      <summary>Reasoning notes</summary>
                      <p>
                        Explain the invariant aloud before checking. Consider a memory limit that
                        rules out storing every distinct ID.
                      </p>
                    </details>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  )
}
