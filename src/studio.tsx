import { type Frequency, pathNames } from './frequency'
import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import { concepts, levels, kinds } from './curriculum'
import { journeys } from './lessons'
import { plan, minutes, duration, type Progress, type Attempt } from './progress'
import type { Draft } from './drafts'
import { Iris } from './Iris'
import { Trail } from './Trail'
import { Experiment } from './Experiment'
import { Icon } from './icons'
type Visit = {
  concept: number
  stage: string
  length: number
  limit: number
  ids: string[]
  closed: boolean
}
type Studio = {
  assistedPrompts?: string[]
  frequency?: Frequency
  intent?: string
  role?: string
  sql?: boolean
  time?: number
  motion: boolean
  sound: boolean
  goal: number
  remind: boolean
  visit?: Visit
  finished: Record<string, number>
  solutions: Record<string, string>
}
const base: Studio = {
  motion: true,
  sound: false,
  goal: 0,
  remind: false,
  finished: {},
  solutions: {},
}
const key = 'eyes.studio.v1'
function load(signed: boolean): Studio {
  if (!signed)
    try {
      const data = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        data &&
        data.finished &&
        data.solutions &&
        (!data.assistedPrompts || Array.isArray(data.assistedPrompts)) &&
        (!data.frequency ||
          (Number.isInteger(data.frequency.step) &&
            data.frequency.step >= 0 &&
            data.frequency.step <= 8 &&
            Number.isInteger(data.frequency.count ?? 0) &&
            (data.frequency.count ?? 0) >= 0 &&
            (data.frequency.step !== 8 || Number.isFinite(data.frequency.due)))) &&
        (!data.visit || (concepts[data.visit.concept] && Array.isArray(data.visit.ids)))
      )
        return { ...base, ...data }
    } catch {}
  return base
}
type Update = (s: Partial<Studio>) => void
const Context = createContext<{ data: Studio; set: Update; signed: boolean }>({
  data: base,
  set: () => {},
  signed: false,
})
export const useStudio = () => useContext(Context)
export function StudioProvider({ children, signed }: { children: ReactNode; signed: boolean }) {
  const [data, change] = useState(() => load(signed))
  const [error, warn] = useState(false)
  useEffect(() => {
    document.body.classList.toggle('still', !data.motion)
    if (!signed)
      try {
        localStorage.setItem(key, JSON.stringify(data))
        warn(false)
      } catch {
        warn(true)
      }
  }, [data, signed])
  return (
    <Context.Provider
      value={{ data, set: (update) => change((prev) => ({ ...prev, ...update })), signed }}
    >
      {error && (
        <p role="status">
          Studio settings and session notes are temporary. Download any code you need.
        </p>
      )}
      {children}
    </Context.Provider>
  )
}
export function StudioOptions() {
  const { data, set, signed } = useStudio()
  return (
    <section className="studio-settings">
      <h2>Studio settings</h2>
      <label>
        Weekly goal{' '}
        <select value={data.goal} onChange={(e) => set({ goal: +e.target.value })}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
            <option key={n} value={n}>
              {n === 0 ? 'No goal' : n + ' practice ' + (n === 1 ? 'day' : 'days')}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={data.motion}
          onChange={(e) => set({ motion: e.target.checked })}
        />
        Animate progress and celebrations
      </label>
      <label>
        <input
          type="checkbox"
          checked={data.sound}
          onChange={(e) => set({ sound: e.target.checked })}
        />
        Play a soft chime on milestones
      </label>
      <label>
        <input
          type="checkbox"
          checked={data.remind}
          onChange={(e) => set({ remind: e.target.checked })}
        />
        Show a quiet review reminder inside the reader
      </label>
      <small>
        System reduced motion always wins.{' '}
        {signed
          ? 'Studio options last for this account session.'
          : 'These settings stay on this device.'}
      </small>
    </section>
  )
}
export function Reminder({ p }: { p: Progress }) {
  const { data } = useStudio()
  const [hidden, hide] = useState(false)
  if (hidden || !data.remind || !plan(p, Date.now()).due.length) return null
  return (
    <p className="sync-bar">
      <a href="#Learn">A familiar concept is ready to revisit when you are.</a>
      <button onClick={() => hide(true)}>Dismiss</button>
    </p>
  )
}
const dateKey = (at: number) => new Date(at).toDateString()
function Calendar({ p }: { p: Progress }) {
  const { data } = useStudio()
  const today = new Date(),
    start = today.getDate() - ((today.getDay() + 6) % 7)
  const week = Array.from(
    { length: 7 },
    (_, i) => new Date(today.getFullYear(), today.getMonth(), start + i),
  )
  const active = new Set([
    ...p.log.map((a) => dateKey(a.at)),
    ...Object.values(data.finished).map(dateKey),
  ])
  const days = week.filter((d) => active.has(d.toDateString())).length
  return (
    <div className="calendar">
      <div className="split">
        <h3>This week</h3>
        <a href="#Interests">{data.goal ? days + ' of ' + data.goal + ' days' : 'Set a goal'} ↗</a>
      </div>
      <ol>
        {week.map((d) => {
          const done = active.has(d.toDateString()),
            current = d.toDateString() === today.toDateString()
          return (
            <li
              key={d.toDateString()}
              aria-current={current ? 'date' : undefined}
              className={done ? 'active' : ''}
              aria-label={d.toDateString() + (done ? ', practiced' : '')}
            >
              <span>{d.toLocaleDateString('en', { weekday: 'short' }).slice(0, 1)}</span>
              <b>{done ? '✓' : d.getDate()}</b>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
export const visitLink = (v: Visit) => '#Study|' + v.concept + '|' + v.stage
const outcomes = ['Two quick checks', 'Four focused checks', 'Up to seven checks and a build']
const headlines = [
  'Split a time budget between workers.',
  'Count pages without skipping items.',
  'Measure the spread of run times.',
  'Find the median of three timings.',
  'Find what’s missing from a list.',
  'Track changes between two lists.',
]
const prompts = [
  'How much time does each worker get if the seconds don’t divide evenly?',
  'Make sure the last few results land on a page of their own.',
  'See how one unusually slow run changes the range.',
  'Which timing tells you the most when one run is unusually slow?',
  'Compare two builds to find the errors that went away.',
  'Could two builds have the same error count but different bugs?',
]
export function Daily({ p, work }: { p: Progress; work: Draft[] }) {
  const { data, set } = useStudio()
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])
  const { next, stats, due } = plan(p, now),
    v = data.visit
  const active =
    v &&
    !v.closed &&
    (v.stage === 'review'
      ? stats[v.concept].passed > 0
      : stats[v.concept].passed === Number(v.stage))
      ? v
      : undefined
  const f = data.frequency
  const inQueue = !!f?.due && now >= f.due
  const waiting = !!f?.due && !inQueue
  const career =
    !active &&
    !due.length &&
    (inQueue ||
      (!waiting &&
        (data.intent === 'Interviews' ||
          (!!f && !data.intent) ||
          (!data.intent && p.survey?.experience === 'Working developer'))))
  const destination =
    active || due.length || career
      ? ''
      : data.intent === 'Current'
        ? 'Discover'
        : data.intent === 'Portfolio' || (waiting && (!data.intent || data.intent === 'Interviews'))
          ? 'Projects'
          : ''
  const freshGuest = !career && !destination && !p.survey && !p.log.length && !active && !p.skipped
  const c = active ? concepts[active.concept] : next
  const s = stats[c.id]
  const review = active ? active.stage === 'review' : due[0]?.id === c.id
  const done = !review && s.passed === 4
  const length = active?.length ?? duration(data.time ?? p.survey?.time)
  const timeIndex = minutes.indexOf(length)
  const draft = work.find(
    (d) =>
      !data.finished[d.story.url] ||
      data.finished[d.story.url] < (d.revisedAt ?? 0) ||
      d.reviewed === false,
  )
  const subject = draft?.story ?? journeys[c.track]
  const project = '#Workshop|' + encodeURIComponent(subject.url) + '|Briefing'
  const fresh = {
    concept: c.id,
    stage: review ? 'review' : String(s.passed),
    ids: [],
    limit: [2, 4, 7][timeIndex],
    length,
    closed: false,
  }
  const current = active ?? fresh
  const launch = () => {
    if (career) {
      location.hash = 'Interview'
      return
    }
    if (destination) {
      location.hash = destination === 'Projects' && draft ? project : destination
      return
    }
    if (freshGuest) {
      location.hash = 'Setup'
      return
    }
    if (done) {
      location.hash = project
      return
    }
    set({ visit: current })
    location.hash = visitLink(current)
  }
  const cta = freshGuest
    ? 'Choose your path'
    : done
      ? 'Open workshop'
      : active
        ? 'Resume session'
        : review
          ? 'Start review'
          : 'Start session'
  const task = freshGuest
    ? 'Turn tech news into skills you can show.'
    : done
      ? 'Shape your own project.'
      : headlines[c.id]
  const note = review
    ? 'One recall and feedback'
    : s.next === 5
      ? 'One independent build'
      : outcomes[timeIndex]
  return (
    <>
      <div className="day-grid focus-home">
        <div className="date-line">
          <span>Today</span>
          <time>
            {new Date(now).toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </time>
        </div>
        <section className="ritual">
          <div className="ritual-copy">
            {career || destination ? (
              <div className="studio-eyebrow">
                {career
                  ? 'Interview practice · Frequency maps'
                  : destination === 'Discover'
                    ? 'Official sources'
                    : 'Project workshop'}
              </div>
            ) : freshGuest ? (
              <div className="studio-eyebrow">Guest session · No key required</div>
            ) : (
              <div className="studio-eyebrow">
                <Icon name="code" size={19} />{' '}
                {review
                  ? 'Review'
                  : done
                    ? 'Your project'
                    : active
                      ? 'Pick up here'
                      : 'Today’s practice'}{' '}
                <span className="concept-label">
                  {' '}
                  {c.language} · {c.name}
                </span>
              </div>
            )}
            <h1>
              {career
                ? pathNames[f?.step ?? 0]
                : destination === 'Discover'
                  ? 'Catch up with your stack.'
                  : destination
                    ? 'Build something you can explain.'
                    : task}
            </h1>
            <p>
              {career
                ? inQueue
                  ? 'Revisit the strategy without notes to check what stuck.'
                  : (data.role ?? 'Software') +
                    ' interviews · Identify one-off failures in a stream of repeated events.'
                : destination
                  ? (waiting
                      ? 'Recall scheduled for ' + new Date(f!.due!).toLocaleDateString() + '. '
                      : '') +
                    (destination === 'Discover'
                      ? 'Compare announcements from the publishers you follow.'
                      : 'Turn one announcement into a small, testable deliverable.')
                  : freshGuest
                    ? 'Pick a real announcement, practice the idea behind it, then build a project you can explain.'
                    : done
                      ? 'Build a project around a problem you care about.'
                      : prompts[c.id]}
            </p>
            <div className="session-row">
              <div>
                {!destination && !done && !freshGuest && (
                  <div className="session-settings">
                    {!active ? (
                      <div role="group" className="durations" aria-label="Study session length">
                        {minutes.map((n) => (
                          <button
                            type="button"
                            key={n}
                            aria-pressed={length === n}
                            onClick={() => set({ time: n })}
                          >
                            {n} min
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span>
                        {length} min · {active.ids.length} checks so far
                      </span>
                    )}
                    <small role="status">
                      {career
                        ? length === 5
                          ? 'One focused step'
                          : 'Pause at any step · Coding may take longer'
                        : note}
                    </small>
                  </div>
                )}
                <button className="action" onClick={launch}>
                  {career
                    ? inQueue
                      ? 'Start review'
                      : f
                        ? 'Continue practice'
                        : 'Start placement'
                    : destination === 'Discover'
                      ? 'Browse news'
                      : destination
                        ? draft
                          ? 'Resume project'
                          : 'Choose a project'
                        : cta}{' '}
                  <span aria-hidden="true">→</span>
                </button>
                {freshGuest && (
                  <a className="link" href="#Learn">
                    Skip setup
                  </a>
                )}
                {active && (
                  <a
                    className="pause"
                    href="#Summary"
                    onClick={() => set({ visit: { ...active, closed: true } })}
                  >
                    Done for today
                  </a>
                )}
                {v?.closed && v.ids.length > 0 && (
                  <a className="pause" href="#Summary">
                    Last recap
                  </a>
                )}
              </div>
            </div>
          </div>
          <div className="scenery">
            <Trail
              mood={
                active
                  ? 'encouraging'
                  : length === 5
                    ? 'encouraging'
                    : length === 20
                      ? 'thoughtful'
                      : 'curious'
              }
            />
            {!destination && !career && !freshGuest && !done && (
              <Experiment key={c.id} id={c.id} launch={launch} cta={cta} />
            )}
          </div>
        </section>
        <aside className="desk-side">
          <details className="week">
            <summary>Weekly progress</summary>
            <Calendar p={p} />
          </details>
          <a
            href={
              inQueue ? '#Interview' : due.length ? '#Study|' + due[0].id + '|review' : '#Learn'
            }
          >
            <span className="desk-symbol">
              <Glyph name="review" />
            </span>
            <div>
              <strong>
                {due.length + Number(inQueue)}{' '}
                {due.length + Number(inQueue) === 1 ? 'review' : 'reviews'} due
              </strong>
              <small>
                {inQueue ? 'Frequency maps' : due.length ? due[0].name : 'All clear for today'}
              </small>
            </div>
            <span className="outward" aria-hidden="true">
              ↗
            </span>
          </a>
          <a href={project}>
            <span className="desk-symbol">
              <Glyph name="project" />
            </span>
            <div>
              <strong>
                {draft
                  ? [
                      'Find inspiration',
                      'Define your idea',
                      'Set the scope',
                      'Edit the brief',
                      'Build & verify',
                    ][draft.step]
                  : 'Start a project'}
              </strong>
              <small>{draft?.values.name || subject.project!.name}</small>
            </div>
            <span className="outward" aria-hidden="true">
              ↗
            </span>
          </a>
        </aside>
      </div>
    </>
  )
}
function Glyph({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      width="22"
      height="22"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'review' ? (
        <path d="M4 10a8 8 0 1 1 .5 6M4 5v5h5m3-3v5l3 2" />
      ) : (
        <path d="M3 7V5h7l2 2h9v12H3ZM3 10h18" />
      )}
    </svg>
  )
}
export function finishCheck(
  v: Visit | undefined,
  id: number,
  stage: string,
  a: Attempt,
  passed: boolean,
) {
  if (!v || v.closed || v.concept !== id || v.stage !== stage) return v
  const ids = [...v.ids, a.id]
  return { ...v, ids, closed: passed || ids.length >= v.limit }
}
export function Summary({ p }: { p: Progress }) {
  const { data } = useStudio(),
    v = data.visit
  const log = p.log.filter((a) => v?.ids.includes(a.id))
  const { stats, next, due } = plan(p, Date.now())
  if (!v || !v.closed || !log.length)
    return (
      <section className="wrapup">
        <Iris className="companion" mood="sleepy" />
        <h1>Take a breather</h1>
        <p>Start a session from your briefing when you’re ready.</p>
        <a className="action" href="#Briefing">
          Back to briefing
        </a>
      </section>
    )
  const earned = stats
    .flatMap((t) => t.builds.concat(t.recalls))
    .filter((a) => v.ids.includes(a.id))
  const seen = [...new Set(log.map((a) => concepts[a.concept].name))]
  const target = [...log]
    .reverse()
    .find(
      (a) =>
        !a.correct &&
        !log.some(
          (b) =>
            b.concept === a.concept && b.kind === a.kind && b.correct && !b.assisted && b.at > a.at,
        ),
    )
  const back = target ? concepts[target.concept] : next
  return (
    <section className="wrapup">
      <Iris className="companion" mood={earned.length ? 'proud' : 'encouraging'} />
      <div className="studio-eyebrow">Session complete</div>
      <h1>That’s a good place to pause.</h1>
      <p>
        You practiced <b>{seen.join(' and ')}</b> across {log.length}{' '}
        {log.length === 1 ? 'check' : 'checks'}.{' '}
        {log.filter((a) => a.correct && !a.assisted).length} correct independently ·{' '}
        {log.filter((a) => a.assisted).length} assisted.
      </p>
      {earned.map((a) => (
        <p key={a.id}>
          <strong>✦ {concepts[a.concept].name}</strong> ·{' '}
          {a.mode === 'review' ? 'Recalled after a break' : levels[a.level] + ' demonstrated'}
        </p>
      ))}
      <p>
        {target
          ? 'Revisit ' + kinds[target.kind].toLowerCase() + ' next time. ' + back.hint
          : due.length
            ? 'Next review · ' + back.name
            : stats[back.id].passed === 4
              ? 'All paths complete. Your next review is on the calendar.'
              : 'Next time · ' + back.name + '. ' + back.goal}
      </p>
      <div className="path-links">
        <a className="action" href="#Briefing">
          Done for today
        </a>
        <a href="#Saved">My library</a>
      </div>
    </section>
  )
}
