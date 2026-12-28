import { Iris } from './Iris'
import { useState, useRef, useEffect } from 'react'
import {
  lessons,
  canAdvance,
  coaching,
  ext,
  program,
  shareable,
  signature,
  tutorTask,
  type Challenge,
} from './lessons.ts'
import { execute, type Run } from './sandbox.ts'
import { AiRequest } from './Assist.tsx'
import { download } from './drafts.ts'

function Tutor({
  c,
  code,
  result,
  skill,
  revision,
  tried,
}: {
  revision: number
  tried: boolean
  c: Challenge
  code: string
  result?: Run
  skill: string
}) {
  const [level, set] = useState(0),
    [ai, enable] = useState(false),
    [consent, share] = useState(-1)
  const [feedback, show] = useState<{ message: string; level: number; revision: number }>()
  const failed =
    result?.results?.flatMap((r, i) => (r.answer === c.tests[i].expected ? [] : [i])) ?? []
  const safe = shareable(c, code)
  const approved = consent === revision && safe
  const solution = level === 4
  return (
    <details className="tutor block">
      <summary>Practice tutor · {level ? level + ' / 5' : 'Hints'}</summary>
      <p className="small">
        Local guidance · {skill}.{' '}
        {skill === 'Beginner'
          ? 'Trace one example by hand first.'
          : skill === 'Advanced'
            ? 'Try a boundary case before you continue.'
            : 'Explain each intermediate value before moving on.'}
      </p>
      {level > 0 && (
        <div aria-live="polite">
          <strong>
            {
              ['', 'Guiding question', 'Concept', 'Debugging hint', 'Pseudocode', 'Walkthrough'][
                level
              ]
            }
          </strong>
          {level < 5 ? (
            <p>{c.hints[level - 1]}</p>
          ) : (
            <>
              <pre>{c.solution}</pre>
              <p>{c.why}</p>
            </>
          )}
        </div>
      )}
      {level < 5 && (
        <button
          className="action"
          disabled={!canAdvance(level, tried, solution)}
          onClick={() => {
            set(level + 1)
            share(-1)
          }}
        >
          {solution
            ? 'Show full solution and explanation'
            : level === 0
              ? 'Ask a guiding question'
              : 'Next hint'}
        </button>
      )}
      {level > 0 && !tried && <p>Try an edit and run the tests before the next hint.</p>}
      {level > 0 && level < 5 && (
        <>
          <label>
            <input
              type="checkbox"
              checked={ai}
              onChange={(e) => {
                show(undefined)
                enable(e.target.checked)
                share(-1)
              }}
            />{' '}
            Enable optional AI coaching · Experimental BYOK
          </label>
          {ai && (
            <>
              <p>AI chooses a coaching angle for this hint. Tests and solutions stay fixed.</p>
              {safe ? (
                <>
                  <pre>{code}</pre>
                  <label>
                    <input
                      type="checkbox"
                      checked={approved}
                      onChange={(e) => share(e.target.checked ? revision : -1)}
                    />{' '}
                    I reviewed this code and approve sending it with this request. It contains no
                    private data.
                  </label>
                </>
              ) : (
                <p>
                  This code is outside the sharing allowlist. Coaching can use exercise context
                  only.
                </p>
              )}
              <AiRequest
                key={JSON.stringify([level, approved, code, failed])}
                task={tutorTask(c, level, skill, failed, approved ? code : undefined)}
                label="Request coaching"
                description={
                  'Send the public task, hint level, skill level and failed fixture inputs and targets' +
                  (approved ? ' plus the reviewed code.' : ' only. No code will be sent.')
                }
                submit={(v) => coaching(c, v, failed, level)}
                finished={(message) => {
                  show({ message, level, revision })
                  share(-1)
                }}
              />
              <p role="status">
                {feedback?.revision === revision && feedback.level === level
                  ? feedback.message
                  : ''}
              </p>
            </>
          )}
        </>
      )}
    </details>
  )
}
function initial(c: Challenge) {
  try {
    return localStorage.getItem('eyes.code.' + c.id)?.slice(0, 2048) ?? c.starter
  } catch {
    return c.starter
  }
}
export function Lab({
  c,
  skill,
  back,
  privateSession,
}: {
  c: Challenge
  skill: string
  back: () => void
  privateSession: boolean
}) {
  const [code, setCode] = useState(() => (privateSession ? c.starter : initial(c))),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Run>()
  const [attempted, attempt] = useState(false)
  const [revision, advance] = useState(0)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  function change(next: string) {
    setCode(next)
    setResult(undefined)
    setStatus('Unsaved changes')
    advance((n) => n + 1)
  }
  async function run() {
    const control = new AbortController()
    active.current = control
    setBusy(true)
    setResult(undefined)
    try {
      const response = await execute(c, code, control.signal)
      if (!control.signal.aborted) {
        setResult(response)
        attempt(true)
      }
    } catch {
      setResult({ error: 'Execution unavailable. Download the starter.' })
    } finally {
      setBusy(false)
    }
  }
  function save() {
    if (privateSession) {
      download(program(c, code), c.id + '.' + ext(c))
      setStatus('Code downloaded privately. Code never syncs.')
      return
    }
    try {
      localStorage.setItem('eyes.code.' + c.id, code)
      setStatus('Saved on this device')
    } catch {
      setStatus('Storage unavailable. Download your code.')
    }
  }
  const passed = result?.results?.filter((r, i) => r.answer === c.tests[i].expected).length
  return (
    <div className="lab">
      <button className="link back" onClick={back}>
        ← Workshop
      </button>
      <div className="label">Practice · {c.language} · Numeric subset</div>
      <h1>{c.title}</h1>
      <div className="lab-grid">
        <section>
          <h2>Challenge</h2>
          <p>{c.task}</p>
          <a className="link" href={c.url} target="_blank" rel="noreferrer">
            Source announcement ↗
          </a>
          <details open={!window.matchMedia('(max-width: 780px)').matches}>
            <summary>Milestones</summary>
            <ol>
              <li>Run the starter and read the first mismatch.</li>
              <li>Change the function body and inspect the result.</li>
              <li>
                Pass all {c.tests.length} checks and explain {c.focus}.
              </li>
            </ol>
          </details>
          <details>
            <summary>Supported syntax and limits</summary>
            <p>
              This isolated browser interpreter runs only the numeric body of the function shown.
              {c.language === 'TypeScript' &&
                ' The signature is typed. The editor does no type checking.'}{' '}
              Use one statement per line with{' '}
              {c.language === 'Python'
                ? 'assignments, print, min, max, abs, // and indented while loops'
                : 'let or const, console.log, Math.min, Math.max, Math.abs, Math.ceil, Math.floor and braced while loops'}
              . Finish with a numeric return value.
            </p>
            <p>
              No imports, strings, arrays, nested loops, file access or network. Each run allows
              2,048 characters, 48 nonempty lines and 20,000 steps across all tests. A watchdog
              stops the worker after 800 ms. Download the starter for a full local runtime.
            </p>
          </details>
          <button
            className="link"
            onClick={() => download(program(c, c.starter), c.id + '-starter.' + ext(c))}
          >
            Download starter with tests ↓
          </button>
        </section>
        <section className="desk">
          <div className="console">
            <div className="split">
              <label htmlFor="code">Function body</label>
              <span>{c.language}</span>
            </div>
            <pre>{signature(c)}</pre>
            <textarea
              id="code"
              disabled={busy}
              maxLength={2048}
              rows={6}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              value={code}
              onChange={(e) => change(e.target.value)}
            />
            {c.language !== 'Python' && <pre>{'}'}</pre>}
            <div className="tools">
              <button className="action" disabled={busy || !code.trim()} onClick={run}>
                {busy ? 'Running…' : 'Run tests ▶'}
              </button>
              <button disabled={busy} onClick={save}>
                Save code
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  change(c.starter)
                  attempt(false)
                }}
              >
                Reset editor
              </button>
              <button onClick={() => download(program(c, code), c.id + '.' + ext(c))}>
                Download ↓
              </button>
            </div>
          </div>
          <div className="split results">
            <Iris
              className="companion"
              mood={
                busy
                  ? 'thoughtful'
                  : result?.error
                    ? 'confused'
                    : passed === c.tests.length
                      ? 'proud'
                      : passed === undefined
                        ? 'curious'
                        : 'encouraging'
              }
            />
            <h2>Test output</h2>
            <span role="status">{status}</span>
          </div>
          <div role="status" className="label" data-error={!!result?.error}>
            {result?.error ||
              (passed === undefined ? 'Ready to run' : passed + ' / ' + c.tests.length + ' passed')}
          </div>
          {passed === c.tests.length && (
            <p className="bridge">
              Guided tests passed.{' '}
              <a href={'#Study|' + 2 * lessons.findIndex((l) => l.id === c.id) + '|0'}>
                Try an independent check
              </a>{' '}
              or <button onClick={back}>shape your project</button>.
            </p>
          )}
          <ul className="checks">
            {c.tests.map(({ input, expected }, i) => {
              const row = result?.results?.[i]
              return (
                <li key={i}>
                  <code>
                    {c.id}({input.join(', ')})
                  </code>
                  <span>Expect {expected}</span>
                  <b data-result={row ? (row.answer === expected ? 'pass' : 'fail') : undefined}>
                    {row
                      ? row.answer === expected
                        ? 'Pass'
                        : 'Got ' + Number(row.answer.toPrecision(6))
                      : 'Pending'}
                  </b>
                  {!!row?.output.length && <code>Output · {row.output.join(', ')}</code>}
                </li>
              )
            })}
          </ul>
          <Tutor
            key={c.id}
            c={c}
            revision={revision}
            tried={attempted}
            code={code}
            result={result}
            skill={skill}
          />
        </section>
      </div>
    </div>
  )
}
