import { Tags } from './Interview'
import { skills, pathNames } from './frequency'
import { useState, useRef, useEffect, type ReactNode } from 'react'
import { concepts, levels, aims, kinds, question, type Concept } from './curriculum'
import {
  goals,
  backgrounds,
  minutes,
  initial,
  intervals,
  plan,
  build,
  threshold,
  type Attempt,
  type Progress,
} from './progress'
import { journeys, lessons, signature } from './lessons'
import { execute } from './sandbox'
import type { Draft } from './drafts'
import { Iris } from './Iris'
import { Experiment, PlayModel } from './Experiment'
import { useStudio, finishCheck, visitLink } from './studio'
import { chime, Milestones, CodeCopy, Response } from './Wins'
import { duration } from './progress'
type Props = {
  progress: Progress
  save: (p: Progress) => void
  work: Draft[]
  open: (page: string, i: number) => void
  account: ReactNode
}
function jump(hash: string) {
  location.hash = hash
}
const route = (c: Concept, l: number | string) => 'Study|' + c.id + '|' + l
const short = (n: number) =>
  new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
function Read({ c }: { c: Concept }) {
  return (
    <a href={c.doc} target="_blank" rel="noreferrer">
      {c.read} ↗
    </a>
  )
}
function Survey({ progress, save }: Pick<Props, 'progress' | 'save'>) {
  const studio = useStudio()
  const [intent, choose] = useState(studio.data.intent ?? '')
  const [role, target] = useState(studio.data.role ?? 'General software')
  const [sql, toggle] = useState(studio.data.sql ?? false)
  const [s, set] = useState({
    ...(progress.survey ?? initial),
    time: duration(studio.data.time ?? progress.survey?.time),
  })
  return (
    <form
      className="path survey"
      onSubmit={(e) => {
        e.preventDefault()
        save({ ...progress, survey: s, skipped: false })
        studio.set({
          time: s.time,
          visit: undefined,
          intent: intent || (s.experience === 'Working developer' ? 'Interviews' : 'Coursework'),
          role,
          sql,
        })
        jump(intent === 'Current' ? 'Discover' : intent === 'Portfolio' ? 'Projects' : 'Learn')
      }}
    >
      <div className="intro-iris">
        <Iris key={s.track} mood={s.known.length ? 'excited' : 'curious'} />
        <div>
          <div className="label">Optional · About a minute</div>
          <b>Hi, I’m Iris.</b> Let’s find your starting point.
        </div>
      </div>
      <h1>Shape your practice</h1>
      <fieldset>
        <legend>What would help most?</legend>
        <div className="chips">
          {['Interviews', 'Coursework', 'Portfolio', 'New stack', 'Current'].map((key, i) => (
            <button
              type="button"
              className="topic"
              key={key}
              aria-pressed={intent === key}
              onClick={() => choose(key)}
            >
              {
                [
                  'Prepare for SWE interviews',
                  'Strengthen coursework',
                  'Build a portfolio project',
                  'Learn a new stack',
                  'Stay current',
                ][i]
              }
            </button>
          ))}
        </div>
      </fieldset>
      <strong id="role-label">Target role</strong>
      <div className="chips" role="group" aria-labelledby="role-label" id="roles">
        {['General software', 'Backend', 'Frontend', 'Data'].map((r) => (
          <button
            key={r}
            type="button"
            className="topic"
            aria-pressed={r === role}
            onClick={() => target(r)}
          >
            {r}
          </button>
        ))}
      </div>
      {intent === 'Interviews' && (
        <p>Trace in your browser. Download Python 3 for local coding tasks.</p>
      )}
      <details className="skill-options">
        <summary>Skills and optional résumé matching</summary>
        <fieldset>
          <legend>What feels familiar?</legend>
          <div className="chips">
            {skills.map((x) => (
              <button
                type="button"
                className="topic"
                key={x}
                aria-pressed={x === 'SQL' ? sql : s.known.includes(x)}
                onClick={() =>
                  x === 'SQL'
                    ? toggle(!sql)
                    : set({
                        ...s,
                        known: s.known.includes(x)
                          ? s.known.filter((y) => y !== x)
                          : [...s.known, x],
                      })
                }
              >
                {(x === 'SQL' ? sql : s.known.includes(x)) ? '✓ ' : '+ '}
                {x}
              </button>
            ))}
          </div>
        </fieldset>
        <Tags
          apply={(tags) => {
            if (tags.includes('SQL')) toggle(true)
            set((prev) => ({
              ...prev,
              known: [...new Set([...prev.known, ...tags.filter((x) => x !== 'SQL')])],
            }))
          }}
        />
      </details>
      <label>
        Preferred language for guided practice
        <select value={s.track} onChange={(e) => set({ ...s, track: +e.target.value })}>
          {lessons.map((l, i) => (
            <option key={i} value={i}>
              {l.language} · {l.title}
            </option>
          ))}
        </select>
      </label>
      <label hidden={intent === 'Interviews'}>
        Applied project interest
        <select value={s.goal} onChange={(e) => set({ ...s, goal: +e.target.value })}>
          {goals.map((g, i) => (
            <option key={i} value={i}>
              {g}
            </option>
          ))}
        </select>
      </label>
      <label>
        Experience
        <select value={s.experience} onChange={(e) => set({ ...s, experience: e.target.value })}>
          {backgrounds.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </label>
      <label>
        Study time
        <select value={s.time} onChange={(e) => set({ ...s, time: +e.target.value })}>
          {minutes.map((m) => (
            <option value={m} key={m}>
              {m} minutes
            </option>
          ))}
        </select>
      </label>
      <small>
        Preferences guide suggestions. Only demonstrated work changes your skill record.
      </small>
      <div className="learn-actions">
        <button className="action">Save preferences →</button>
        <button
          type="button"
          className="link"
          onClick={() => {
            if (!progress.survey) save({ ...progress, skipped: true })
            jump('Learn')
          }}
        >
          {progress.survey ? 'Cancel' : 'Skip survey'}
        </button>
      </div>
    </form>
  )
}
export function Dashboard(props: Props) {
  const { data } = useStudio()
  const { progress: p, work, open, account } = props
  const [now, time] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => time(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])
  const { stats, next, due } = plan(p, now),
    s = stats[next.id],
    m = duration(data.time ?? p.survey?.time)
  const done = stats.every((t) => t.passed === 4) && !due.length
  const queue = due.slice(0, Math.min(3, Math.floor(m / 4)))
  const track = next.track
  const label = (id: number) =>
    stats[id].passed === 4 ? 'Advanced demonstrated' : levels[stats[id].passed] + ' practice'
  const review = due.length > 0
  return (
    <div className="path">
      <div className="split">
        <h1>Learning desk</h1>
        <div className="path-links">
          {(p.survey || p.skipped) && (
            <a href="#Setup">{p.survey ? 'Edit preferences' : 'Personalize'}</a>
          )}
          <a href="#Method">How you learn</a>
        </div>
      </div>
      {!p.survey && !p.skipped && (
        <div className="invitation">
          <a href="#Setup">Choose your skills and study time →</a>
          <button className="link" onClick={() => props.save({ ...p, skipped: true })}>
            Skip for now
          </button>
        </div>
      )}
      {data.visit && !data.visit.closed && (
        <p>
          <a href={visitLink(data.visit)}>Resume session · {concepts[data.visit.concept].name} →</a>
        </p>
      )}
      <section className="interview-link">
        <div>
          <div className="label">Interview practice · Arrays &amp; hash maps</div>
          <h2>Find a unique event</h2>
          <p>
            {data.role ?? 'Software'} · Learn to distinguish one-off incidents from recurring
            failures in a log.
          </p>
        </div>
        <a className={data.intent === 'Interviews' ? 'action' : 'link'} href="#Interview">
          {(data.frequency?.due ?? 0) > now
            ? 'See your recap'
            : pathNames[data.frequency?.step ?? 0]}{' '}
          →
        </a>
      </section>
      <section className="desk">
        <div>
          <div className="label">
            {review
              ? 'Review due'
              : done
                ? 'Apply your skills'
                : data.intent === 'Interviews'
                  ? 'Optional foundations'
                  : 'Suggested next'}{' '}
            · {lessons[track].language}
          </div>
          <h2>{done ? 'Make it yours' : next.name}</h2>
          <p>
            {done
              ? 'Turn a source announcement into a project with a testable constraint.'
              : next.goal}
          </p>
          <button
            className={data.intent === 'Interviews' ? 'link' : 'action'}
            onClick={() =>
              done ? open('Workshop', track) : jump(route(next, review ? 'review' : s.passed))
            }
          >
            {review
              ? 'Recall this concept'
              : done
                ? 'Start a brief'
                : !s.history.length
                  ? 'Start diagnostic'
                  : 'Continue practice'}{' '}
            →
          </button>
          <p className="reason">
            {review
              ? 'Your last check scheduled this return visit.'
              : done
                ? 'All six concepts demonstrated.'
                : s.history.length
                  ? 'Pick up at ' + label(next.id) + '. Earlier milestones stay recorded.'
                  : p.survey
                    ? 'Your target is ' +
                      lessons[p.survey.track].language +
                      '. Your goal also favors ' +
                      lessons[p.survey.goal].language +
                      ' and related stories.'
                    : 'Start with a short check before working with a real announcement.'}
          </p>
        </div>
        <div className="climb">
          <div className="split">
            <b>{s.passed} of 4 levels demonstrated</b>
            {!done && <Experiment key={next.id} id={next.id} compact cta="Back to your path" />}
          </div>
          <ol aria-label="Explore levels">
            {levels.map((name, i) => (
              <li key={name}>
                <a
                  href={'#' + route(next, i)}
                  aria-label={
                    (s.passed > i ? '✓ ' : i + 1 + ' ') +
                    name +
                    (s.passed > i ? ', demonstrated' : ', explore this level')
                  }
                  aria-current={s.passed === i ? 'step' : undefined}
                  className={s.passed > i ? 'cleared' : ''}
                >
                  {Math.min(s.passed, 3) === i && (
                    <Iris mood={s.passed === 4 ? 'proud' : 'curious'} />
                  )}
                  <span>{s.passed > i ? '✓' : i + 1}</span>
                </a>
                <small>{name}</small>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <div className="path-grid">
        <section>
          <h2>Your paths</h2>
          <p>
            Explore any level. Demonstrate each foundation before its application. Other articles
            offer reading or workshop practice only.
          </p>
          {lessons.map((l, i) => (
            <article className="track" key={l.id}>
              <div className="label">
                {l.language} · {['crates.io', 'Timing data', 'Compiler updates'][i]}
              </div>
              <h3>{l.title}</h3>
              {concepts
                .filter((c) => c.track === i)
                .map((c) => {
                  const st = stats[c.id],
                    pre = c.prerequisite,
                    gap = pre !== null && (!stats[pre].passed || stats[pre].revisit)
                  return (
                    <div className="path-row" key={c.id}>
                      <a href={'#' + route(c, st.revisit ? 'review' : Math.min(3, st.passed))}>
                        {c.name} →
                      </a>
                      <Milestones passed={st.passed} active={!gap} />
                      <span>
                        {st.revisit
                          ? 'Review needed'
                          : gap
                            ? 'First · ' + concepts[pre].name
                            : label(c.id)}
                      </span>
                      {st.passed > 0 && (
                        <small>
                          {levels[st.passed - 1]} passed · Review {short(st.due)}
                        </small>
                      )}
                    </div>
                  )
                })}
              <div className="path-links">
                <button onClick={() => open('Article', i)}>Read source brief</button>
                <button onClick={() => open('Lab', i)}>Guided sandbox</button>
                <button onClick={() => open('Workshop', i)}>Make it yours</button>
              </div>
            </article>
          ))}
        </section>
        <aside>
          <section className="block">
            <div className="label">Today · {m} min</div>
            <h2>{review ? 'Review queue' : 'A focused session'}</h2>
            {queue.map((c) => (
              <p key={c.id}>
                <a href={'#' + route(c, 'review')}>
                  {c.name} · {short(stats[c.id].due)} →
                </a>
              </p>
            ))}
            {due.length > queue.length && (
              <p>{due.length - queue.length} more due. Start with the oldest.</p>
            )}
            <p>
              {m === 5
                ? review
                  ? 'Try one recall and read the feedback.'
                  : 'Try two predictions and explain one result.'
                : m === 10
                  ? 'Try four focused checks. Talk through a boundary case.'
                  : 'Review one idea, try a build and revisit your project brief.'}
            </p>
            <p>
              {stats.filter((t) => t.history.length).length} concepts practiced ·{' '}
              {p.log.filter((a) => a.assisted).length} assisted attempts
            </p>
            <details>
              <summary>Evidence & upcoming reviews</summary>
              {stats.map(
                (st, id) =>
                  st.history.length > 0 && (
                    <p key={id}>
                      {concepts[id].name} ·{' '}
                      {st.history.filter((a) => !a.assisted && a.mode !== 'explore').length}{' '}
                      independent attempts ·{' '}
                      {st.due ? 'Review ' + short(st.due) : 'First check in progress'}
                    </p>
                  ),
              )}
              {!p.log.length && <p>Complete a stage to schedule its first review.</p>}
            </details>
          </section>
          <section>
            <h2>Project milestones</h2>
            {!work.length && (
              <p>Choose Make it yours to define a problem, audience and success test.</p>
            )}
            {work.map((d) => (
              <p key={d.story.url}>
                <a href={'#Workshop|' + encodeURIComponent(d.story.url) + '|Learn'}>
                  {d.values.name || d.story.title}
                </a>
                <br />
                {['Inspiration', 'Ideation', 'Scope', 'MVP brief', 'Attribution & export'][d.step]}
              </p>
            ))}
          </section>
          {account}
        </aside>
      </div>
    </div>
  )
}
export function Method() {
  return (
    <article className="path survey">
      <a href="#Learn">← Learning desk</a>
      <h1>How EyesOnDev helps you learn</h1>
      <div className="method-diagram">
        <Iris mood="thoughtful" />
        <span>Predict</span>
        <span>Test</span>
        <span>Recall</span>
      </div>
      <h2>Recall before rereading</h2>
      <p>
        Predict a result first. Compare your confidence with the result and explain a mistake. A{' '}
        <a href="https://pubmed.ncbi.nlm.nih.gov/16507066/">study of recall with prose passages</a>{' '}
        found advantages for delayed retention. It did not evaluate this coding platform.
      </p>
      <h2>Return to a concept in a new setting</h2>
      <p>
        Alternate examples with practice, space out retrieval and ask why an approach works. The{' '}
        <a href="https://ies.ed.gov/ncee/wwc/PracticeGuide/1">IES practice guide</a> describes these
        teaching strategies and the evidence behind them. We mix in earlier concepts after a
        foundation is established.
      </p>
      <h2>Our rules, open to inspection</h2>
      <p>
        Start each concept at Beginner. A stage needs five distinct checks, at least{' '}
        {threshold * 100}% correct including the design rationale, and a passing independent code
        task. Retry a missed type on another example. Each type counts only once. Assisted practice
        and free exploration stay separate. Confidence, speed and time spent never determine
        advancement.
      </p>
      <p>
        We suggest returns after {intervals.join(', ')} days. A missed review invites repair and
        restarts the interval. A new milestone can bring the next review forward. Earlier milestones
        remain visible. These are product heuristics. Learning gains have not been measured here.
      </p>
      <p>
        Use your own reasoning. Tests check a small set of examples and cannot establish authorship.
        Notes and self-explanations are for reflection only.
      </p>
    </article>
  )
}
export function Learning(props: Props & { page: string; slug?: string; stage?: string }) {
  if (props.page === 'Method') return <Method />
  if (props.page === 'Setup') return <Survey {...props} />
  const c = concepts.find((x) => String(x.id) === props.slug)
  if (props.page !== 'Study' || !c) return <Dashboard {...props} />
  return <Lesson {...props} c={c} stage={props.stage || '0'} />
}
type Task = { c: Concept; level: number; mode: Attempt['mode']; kind: number; variant: number }
function Lesson({ c, stage, progress: p, save, open }: Props & { c: Concept; stage: string }) {
  const { stats } = plan(p, Date.now()),
    st = stats[c.id],
    pre = c.prerequisite
  const gap = pre !== null && (!stats[pre].passed || stats[pre].revisit)
  const review = stage === 'review' && !!st.passed
  const level = review ? st.passed - 1 : /^[0-3]$/.test(stage) ? Number(stage) : 0
  const explore = !review && (gap || level !== st.passed || st.revisit)
  const { data, set } = useStudio()
  const visit = data.visit?.concept === c.id && data.visit.stage === stage ? data.visit : undefined
  const [result, report] = useState<{ a: Attempt; message: string; code?: string }>()
  const [mixed, mix] = useState(false)
  const earlier = stats.flatMap((s, i) => (i !== c.id && s.passed && !s.revisit ? [i] : []))
  const prior = earlier[(level + c.id) % earlier.length] ?? -1
  const interleave = !review && !explore && !mixed && prior >= 0 && st.evidence.size === 2
  const current = interleave ? concepts[prior] : c
  const mode = interleave ? 'mix' : review ? 'review' : explore ? 'explore' : 'check'
  const target = interleave ? stats[prior].passed - 1 : level
  const past = stats[current.id].history.filter((a) => a.level === target)
  const kind =
    mode === 'check'
      ? st.next
      : (past.filter((a) => a.mode === mode).length + (mode === 'mix' ? 2 : 0)) % 5
  const variant = past.filter((a) => a.kind === kind).length
  const task = { c: current, level: target, mode, kind, variant } as Task
  const promptId = [current.id, target, kind, variant].join('/')
  const seen = data.assistedPrompts ?? []
  const help = seen.includes(promptId)
  const [seed, bump] = useState(0)
  const sent = result?.a
  const promoted = sent?.mode === 'check' && st.passed > level
  const finished = visit?.closed && sent && visit.ids.includes(sent.id)
  const move = () => {
    if (sent?.mode === 'mix') mix(true)
    report(undefined)
    bump((n) => n + 1)
  }
  return (
    <div className="path">
      <a href="#Learn">← Learning desk</a>
      {visit && !visit.closed && (
        <div className="session-meter">
          <span>
            {visit.length} min session · {visit.ids.length} of up to {visit.limit} checks
          </span>
          <a href="#Briefing">Pause</a>
          <progress aria-label="Session checks" max={visit.limit} value={visit.ids.length} />
          <a href="#Summary" onClick={() => set({ visit: { ...visit, closed: true } })}>
            Done for today
          </a>
        </div>
      )}
      <div className="path-grid lesson-focus">
        <section>
          <div className="label">
            {c.language} · {lessons[c.track].title}
          </div>
          <h1>{c.name}</h1>
          <p>
            {c.goal} {aims[level]}
          </p>
          <div className="path-links stages">
            {levels.map((l, i) => (
              <a
                key={l}
                aria-current={!review && i === level ? 'step' : undefined}
                href={'#' + route(c, i)}
              >
                {l}
                {st.passed > i ? ' ✓' : ''}
              </a>
            ))}
          </div>
          {!result && explore && (
            <p className="note">
              Exploration only.{' '}
              {gap ? (
                <a href={'#' + route(concepts[pre], stats[pre].revisit ? 'review' : 0)}>
                  Review {concepts[pre].name} first.
                </a>
              ) : st.revisit ? (
                <a href={'#' + route(c, 'review')}>Review this concept first.</a>
              ) : st.passed === 4 ? (
                'All levels demonstrated.'
              ) : (
                <a href={'#' + route(c, st.passed)}>Continue at {levels[st.passed]}.</a>
              )}
            </p>
          )}
          {result && sent ? (
            <div
              className={'check feedback ' + (sent.correct ? 'positive' : 'reflect')}
              tabIndex={-1}
              ref={(el) => {
                el?.focus()
              }}
            >
              <Response p={p} a={sent} />
              <div className="label">
                {sent.mode === 'explore'
                  ? 'Exploration'
                  : sent.assisted
                    ? 'Assisted practice'
                    : 'Independent'}{' '}
                · {sent.kind === 5 ? 'Code check' : kinds[sent.kind]}
              </div>
              <h2>
                {promoted
                  ? levels[level] + ' demonstrated'
                  : sent.correct
                    ? 'That works.'
                    : 'Try another angle'}
              </h2>
              <p>{result.message}</p>
              <details className="explain">
                <summary>Explore a different example</summary>
                <PlayModel id={sent.concept} />
              </details>
              {promoted && result.code && <CodeCopy a={sent} code={result.code} />}
              <p>
                {promoted
                  ? 'What would you test before using this in your own project?'
                  : sent.confidence === 2 && !sent.correct
                    ? 'You felt sure. Trace the boundary that changed the result.'
                    : sent.confidence === 0 && sent.correct
                      ? 'Right, despite some uncertainty. Explain which step convinced you.'
                      : sent.correct
                        ? 'Your prediction held up. What would change the result?'
                        : 'Compare your prediction with the rule. Which assumption changed?'}
              </p>
              {!sent.correct && (
                <>
                  <p>{concepts[sent.concept].hint}</p>
                  <Read c={concepts[sent.concept]} />
                  {pre !== null && sent.concept === c.id && (
                    <p>
                      <a href={'#' + route(concepts[pre], 0)}>Revisit {concepts[pre].name}</a>
                    </p>
                  )}
                </>
              )}
              {sent.assisted && (
                <p>Guidance recorded separately. Try a fresh independent check when ready.</p>
              )}
              <div className="learn-actions">
                {finished ? (
                  <a href="#Summary" className="action">
                    Session recap →
                  </a>
                ) : promoted || (sent.mode === 'review' && sent.correct && !sent.assisted) ? (
                  <>
                    <a href="#Learn" className="action">
                      Next recommendation →
                    </a>
                    <button className="link" onClick={() => open('Workshop', c.track)}>
                      Apply to my project
                    </button>
                  </>
                ) : (
                  <button className="action" onClick={move}>
                    {!sent.correct || sent.assisted ? 'Another example' : 'Continue'} →
                  </button>
                )}
              </div>
            </div>
          ) : (
            <Check
              key={[seed, current.id, level, kind, variant].join('-')}
              task={task}
              help={help}
              assist={() => set({ assistedPrompts: [...seen, promptId] })}
              submit={(a, message, code) => {
                if (help) set({ assistedPrompts: seen.filter((k) => k !== promptId) })
                const next = { ...p, log: [...p.log, a] }
                const result = plan(next, a.at).stats[a.concept]
                const win =
                  result.builds.some((b) => b.id === a.id) ||
                  result.recalls.some((b) => b.id === a.id)
                if (win && data.sound) chime()
                if (visit && !visit.closed)
                  set({
                    visit: finishCheck(
                      visit,
                      c.id,
                      stage,
                      a,
                      win || (a.mode === 'review' && a.correct && !a.assisted),
                    ),
                  })
                save(next)
                report({ a, message, code })
              }}
            />
          )}
        </section>
        <details className="extra">
          <summary>Study notes, progress &amp; source</summary>
          <section className="block">
            <Milestones passed={st.passed} active={!gap} />
            <h2>Before you build</h2>
            <p>
              {pre !== null ? (
                <a href={'#' + route(concepts[pre], 0)}>Prerequisite · {concepts[pre].name}</a>
              ) : (
                'Start with reading numbers, addition and subtraction.'
              )}
            </p>
            <Read c={c} />
            <p>
              Read the examples. Cover the output, predict it and change one input. Then try to{' '}
              {c.goal[0].toLowerCase() + c.goal.slice(1)}
            </p>
            <p>
              {st.passed ? levels[st.passed - 1] + ' demonstrated. ' : ''}
              {promoted && st.due > 0 && (
                <>
                  Next review · {short(st.due)}. Take a break or try applying this in your project.
                </>
              )}
              {!promoted && !review && st.passed < 4 && (
                <>
                  Current stage · {st.evidence.size} of 5 checks attempted independently. {st.score}{' '}
                  correct. Pass the design decision and at least four checks, then the code task.
                </>
              )}
            </p>
            {st.misses > 1 && (
              <p>
                Try a worked example in the guided sandbox. Return here for a fresh independent
                attempt.
              </p>
            )}
            <a href="#Method">How progress works</a>
          </section>
          <section>
            <h2>From the briefing</h2>
            <p>{journeys[c.track].title}</p>
            <div className="path-links">
              <button onClick={() => open('Article', c.track)}>Read brief</button>
              <button onClick={() => open('Lab', c.track)}>Practice with tutor</button>
            </div>
            <p>Guided sandbox work is practice only. Return for a separate independent task.</p>
          </section>
        </details>
      </div>
    </div>
  )
}
function Check({
  task,
  help,
  assist,
  submit,
}: {
  task: Task
  help: boolean
  assist: () => void
  submit: (a: Attempt, msg: string, code?: string) => void
}) {
  const { c, level, mode, kind, variant } = task
  const coding = kind === 5
  const q = coding ? undefined : question(c.id, level, kind, variant)
  const challenge = build(c.id, level, variant)
  const [answer, set] = useState(''),
    [confidence, rate] = useState(''),
    [external, declare] = useState(false)
  const [busy, wait] = useState(false),
    [error, warn] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (heading.current && !heading.current.closest('main')?.matches(':focus'))
      heading.current.focus()
  }, [])
  async function check() {
    let correct = false,
      message = ''
    if (coding) {
      const run = new AbortController()
      controller.current = run
      wait(true)
      const out = await execute(challenge, answer, run.signal)
      if (run.signal.aborted) return
      wait(false)
      if (!out.results) {
        warn(out.error || 'Unable to check. Try again.')
        return
      }
      const missed = challenge.tests.find(
        (t, i) =>
          !Number.isFinite(out.results?.[i]?.answer) ||
          Math.abs(t.expected - out.results![i].answer) > 1e-8,
      )
      correct = !missed
      message = missed
        ? `For (${missed.input.join(', ')}), expected ${missed.expected}. Check this boundary. ${c.why}`
        : 'All seven numeric cases passed. ' + c.why
    } else if (q) {
      correct = Number(answer) === q.answer
      message =
        (correct ? '' : 'Expected ' + (q.options?.[q.answer] ?? q.answer) + '. ') + q.explanation
    }
    submit(
      {
        id: crypto.randomUUID(),
        concept: c.id,
        level,
        at: Date.now(),
        mode,
        kind,
        variant,
        correct,
        confidence: +confidence,
        assisted: help || external,
      },
      message,
      coding ? answer : undefined,
    )
  }
  return (
    <form
      className="check"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy && answer.trim()) void check()
      }}
    >
      <div className="label">
        {mode === 'mix'
          ? 'Earlier concept · ' + c.name
          : mode === 'review'
            ? 'Review'
            : mode === 'explore'
              ? 'Explore'
              : kind === 0 && !level
                ? 'Diagnostic'
                : levels[level]}{' '}
        / {kinds[kind]}
      </div>
      <div className="prompt">
        <Iris mood={busy || help ? 'thoughtful' : answer ? 'encouraging' : 'curious'} />
        <h2 tabIndex={-1} ref={heading}>
          {q?.prompt ?? challenge.task}
        </h2>
      </div>
      {level === 1 && !coding && (
        <p>Start with the inputs. Identify what stays fixed, then predict the result.</p>
      )}
      <div className="inputs">
        {coding ? (
          <>
            <p>
              Write only the numeric function body. {c.language} subset with arithmetic,{' '}
              {c.track === 1
                ? 'min, max, abs'
                : 'Math.min, Math.max, Math.abs, Math.ceil, Math.floor'}{' '}
              and return. No imports, arrays, network or type checking.
            </p>
            <label>
              <code>{signature(challenge)}</code>
              <textarea
                maxLength={2048}
                rows={5}
                spellCheck={false}
                value={answer}
                onChange={(e) => set(e.target.value)}
                required
              />
            </label>
          </>
        ) : q?.options ? (
          <fieldset>
            <legend>Choose the reasoning that fits.</legend>
            {q.options.map((o, i) => (
              <label className="line" key={i}>
                <input
                  required
                  type="radio"
                  name="reason"
                  value={i}
                  onChange={(e) => set(e.target.value)}
                />
                {o}
              </label>
            ))}
          </fieldset>
        ) : (
          <label>
            Your answer
            <input
              type="number"
              required
              step="any"
              value={answer}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        <label>
          How sure are you?
          <select required value={confidence} onChange={(e) => rate(e.target.value)}>
            <option value="">Choose confidence</option>
            {['Unsure', 'Fairly sure', 'Very sure'].map((x, i) => (
              <option key={i} value={i}>
                {x}
              </option>
            ))}
          </select>
        </label>
      </div>
      {kind >= 2 && (
        <label>
          Why does your approach work? <small>Private reflection, ungraded</small>
          <textarea rows={2} maxLength={500} required={kind === 4} />
        </label>
      )}
      {mode !== 'explore' && !help && (
        <label className="line">
          <input type="checkbox" checked={external} onChange={(e) => declare(e.target.checked)} />I
          used outside help. Record as practice.
        </label>
      )}
      {help ? (
        <div className="note">
          <b>Assisted practice</b>
          <p>
            {level === 0
              ? c.example
              : level === 1
                ? c.example.split('. ')[0] + '. Try completing the calculation.'
                : c.hint}
          </p>
          {level === 0 && <p>{c.hint}</p>}
          <details className="explain">
            <summary>Change the inputs</summary>
            <PlayModel id={c.id} />
          </details>
        </div>
      ) : (
        <button disabled={busy} className="link" type="button" onClick={assist}>
          {level === 0
            ? 'Show a worked example'
            : level === 1
              ? 'Show a partial example'
              : 'Show a hint'}{' '}
          · assisted
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <div>
        <button className="action" disabled={busy}>
          {busy
            ? 'Running…'
            : coding
              ? 'Run code check'
              : mode === 'explore'
                ? 'Check example'
                : !external && !help
                  ? 'Check independently'
                  : 'Check as practice'}{' '}
          →
        </button>
      </div>
    </form>
  )
}
