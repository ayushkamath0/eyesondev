import { Iris } from './Iris'
import { useRef, useState } from 'react'
import {
  artifacts,
  editDraft,
  reviewPlan,
  toggleArtifact,
  download,
  fields,
  markdown,
  startDraft,
  type Draft,
  type Field,
} from './drafts.ts'
import type { Story } from './rank.ts'
import { Art } from './icons'
import { FinishProject } from './Wins'

const stages = ['Inspiration', 'Your idea', 'Scope', 'Project brief', 'Attribution']
const prompts: Field[][] = [
  [],
  ['problem', 'audience', 'angle'],
  ['scope', 'constraint', 'tech', 'difference'],
  ['name', 'milestones', 'goals', 'check'],
  [],
]
const questions = [
  'What sparked the idea?',
  'Who needs this?',
  'Draw the boundary.',
  'Shape your MVP.',
  'Trace the inspiration.',
]
const examples: Partial<Record<Field, string>> = {
  problem: 'A task that takes too long or a mistake you keep seeing…',
  audience: 'Name one person or group and their situation.',
  angle: 'Try moving the idea into your club, coursework or daily routine.',
  scope: 'One input, one action and one useful result.',
  constraint: 'For example, a weekend, public data only, no external services.',
  difference: 'Change the workflow, audience or way you measure success.',
}
export function Workshop({
  signed,
  story,
  draft,
  save,
  back,
  practice,
}: {
  practice?: () => void
  signed: boolean
  story: Story
  draft?: Draft
  save: (d: Draft) => boolean
  back: () => void
}) {
  const [d, set] = useState(() => draft ?? startDraft(story))
  const [status, report] = useState(
    draft ? (signed ? 'Account draft' : 'Resumed on this device') : 'No draft yet',
  )
  const [error, warn] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const { step, values, story: s } = d,
    p = s.project!
  function persist(next: Draft) {
    set(next)
    report(
      save(next)
        ? signed
          ? 'Draft in session. Sync before leaving.'
          : 'Draft saved on this device'
        : 'Storage unavailable. Export before leaving.',
    )
  }
  function move(next: number) {
    const missing = next > step && prompts[step].find((k) => !values[k].trim())
    if (missing) {
      warn('Add your answer before continuing.')
      document.getElementById(missing)?.focus()
      return
    }
    warn('')
    persist({ ...d, step: next })
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  return (
    <div className="workshop">
      <button className="back link" onClick={back}>
        ← Project plan
      </button>
      <div className="split">
        <span className="label">Make it yours · 0{step + 1} / 05</span>
        <span className="small" role="status">
          {status}
        </span>
      </div>
      <ol className="steps">
        {stages.map((v, i) => (
          <li key={v} aria-current={i === step ? 'step' : undefined}>
            {v}
          </li>
        ))}
      </ol>
      <div className="columns">
        <section className="reading">
          <h1 tabIndex={-1} ref={heading}>
            {questions[step]}
          </h1>
          {step === 0 && (
            <>
              <p className="intro">{s.summary || s.title}</p>
              <h2>{p.name}</h2>
              <p>{p.pitch}</p>
              <h2>Technical relevance</h2>
              <p>{s.impact || p.reason}</p>
              <h2>Practice</h2>
              <p>{p.skills}</p>
            </>
          )}
          {step === 1 && (
            <p>
              Use your own experience.{' '}
              {signed ? 'Sync includes this text.' : 'Guest answers stay in this browser.'} Leave
              out personal details and secrets.
            </p>
          )}
          {step === 2 && (
            <p>
              For {values.audience}, you want to solve this problem: {values.problem}
            </p>
          )}
          {step === 3 && (
            <>
              <p className="intro">{values.scope}</p>
              <p>
                For {values.audience} · {values.tech}
              </p>
              <p>{values.difference}</p>
              <p className="small">
                These suggestions come from the original project. Replace any milestone outside your
                scope and write a check for your own use case. Use one milestone per line.
              </p>
            </>
          )}
          {prompts[step].map((key) => (
            <label key={key} className="answer">
              {fields[key]}
              <textarea
                id={key}
                required
                maxLength={2000}
                rows={key === 'milestones' ? 7 : key === 'name' ? 2 : 3}
                value={values[key]}
                placeholder={key === 'tech' ? p.stack : examples[key]}
                onChange={(e) => {
                  warn('')
                  persist(editDraft(d, key, e.target.value))
                }}
              />
            </label>
          ))}
          {(step === 3 || step === 4) && (
            <section className="plan-review">
              <h2>{d.reviewed ? 'Scope reviewed' : 'Check milestones and success tests'}</h2>
              {d.reviewed ? (
                <p role="status">You reviewed the current plan. Artifact checks are separate.</p>
              ) : (
                <>
                  <p>
                    {d.changed?.includes('audience')
                      ? 'Audience changed. Which action must the new user finish unaided?'
                      : 'What can your user do after the last milestone?'}
                  </p>
                  <p>
                    Which step could break your constraint “{values.constraint}”? What input and
                    expected result would expose it?
                  </p>
                  {step === 3 ? (
                    <button
                      className="link"
                      disabled={!values.milestones.trim() || !values.check.trim()}
                      onClick={() => persist(reviewPlan(d))}
                    >
                      I reviewed both against this scope
                    </button>
                  ) : (
                    <button className="link" onClick={() => move(3)}>
                      Review plan and prior evidence
                    </button>
                  )}
                </>
              )}
            </section>
          )}
          {step === 4 && (
            <>
              <h2>{values.name}</h2>
              <p>{values.scope}</p>
              <h2>Decisions you entered</h2>
              {prompts[1].concat(prompts[2]).map((k) => (
                <p className="choice" key={k}>
                  <strong>{fields[k]}</strong>
                  <br />
                  {values[k]}
                </p>
              ))}
              <h2>Plan from the editable template</h2>
              {prompts[3].slice(1).map((k) => (
                <p key={k} className="choice">
                  <strong>{fields[k]}</strong>
                  <br />
                  {values[k]}
                </p>
              ))}
              <h2>{s.generated ? 'AI suggestion' : 'EyesOnDev suggestion'}</h2>
              <p>
                {p.name} · {p.pitch}
              </p>
              <p className="small">
                The export includes the source link and original suggestion separately. No ownership
                claim is made.
              </p>
              <details className="build-evidence">
                <summary>Build evidence · {d.evidence?.length ?? 0} reported</summary>
                <p>
                  Unchecked items are planned. A check records your report only. No repository or
                  test has been independently verified.
                </p>
                {!!d.previousEvidence?.length && (
                  <p>
                    Reported for a previous scope · {d.previousEvidence.join(', ')}. Recheck before
                    counting these here.
                  </p>
                )}
                {artifacts.map((item) => (
                  <label key={item}>
                    <input
                      type="checkbox"
                      checked={!!d.evidence?.includes(item)}
                      onChange={() => persist(toggleArtifact(d, item))}
                    />
                    {item}
                  </label>
                ))}
              </details>
              <FinishProject draft={d} />
            </>
          )}
          {practice && (
            <div className="practice">
              <span className="label">Hands-on exercise</span>{' '}
              <button className="action" onClick={practice}>
                Open sandbox →
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="learn-actions">
            {step > 0 && (
              <button className="link" onClick={() => move(step - 1)}>
                Previous
              </button>
            )}
            {step < 4 ? (
              <button className="action" onClick={() => move(step + 1)}>
                {step === 0 ? 'Start my draft' : stages[step + 1]} →
              </button>
            ) : (
              <button className="action" onClick={() => download(markdown(d), 'project-brief.md')}>
                Export Markdown ↓
              </button>
            )}
          </div>
        </section>
        <aside>
          <div className="draft-scene">
            <Art index={p.art} />
            <Iris
              key={step}
              mood={
                error
                  ? 'confused'
                  : step === 4
                    ? 'excited'
                    : step === 2
                      ? 'thoughtful'
                      : step === 0
                        ? 'curious'
                        : 'encouraging'
              }
            />
          </div>
          <div className="block">
            <span className="label">Source inspiration · {s.source}</span>
            <h2>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title} ↗
              </a>
            </h2>
            <p>
              {p.level} · {p.time}
            </p>
            <p>{p.stack}</p>
            {step > 0 && (
              <details>
                <summary>Original suggestion</summary>
                <p>{p.pitch}</p>
                <p>{p.done}</p>
              </details>
            )}
            <button className="link" onClick={() => persist(d)}>
              Save draft
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
