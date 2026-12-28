import { useState } from 'react'
import { Iris } from './Iris'
import './wins.css'
import { useStudio } from './studio'
import { build, plan, type Progress, type Attempt } from './progress'
import { concepts, levels, kinds } from './curriculum'
import { lessons, program, ext, journeys } from './lessons'
import { download, markdown, type Draft } from './drafts'

export function chime() {
  // One short percussive bell, no recording or audio asset.
  try {
    const ctx = new AudioContext(),
      tone = ctx.createOscillator(),
      volume = ctx.createGain()
    tone.frequency.value = 740
    volume.gain.setValueAtTime(0.0001, ctx.currentTime)
    volume.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.012)
    volume.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.44)
    tone.connect(volume).connect(ctx.destination)
    tone.onended = () => void ctx.close()
    tone.start()
    tone.stop(ctx.currentTime + 0.45)
  } catch {}
}
function awards(p: Progress) {
  const { stats } = plan(p, Date.now())
  const byTime = (a: Attempt, b: Attempt) => a.at - b.at
  const builds = stats.flatMap((s) => s.builds).sort(byTime)
  const recalls = stats.flatMap((s) => s.recalls).sort(byTime)
  return [...builds, ...recalls].sort(byTime).map((a) => {
    const c = concepts[a.concept]
    const hard = stats[a.concept].history.some(
      (x) => x.at <= a.at && x.level === a.level && !x.correct && x.mode === 'check',
    )
    const title =
      a.mode === 'review'
        ? a === recalls[0]
          ? 'First delayed recall'
          : 'Back from memory'
        : a === builds[0]
          ? 'First independent solution'
          : a.level === 3
            ? 'New ground covered'
            : hard
              ? 'A tricky idea clicked'
              : 'Independent build'
    const body =
      a.mode === 'review'
        ? 'You recalled ' + c.name.toLowerCase() + ' after a break, without a hint.'
        : c.name +
          ' · ' +
          levels[a.level] +
          '. You wrote a ' +
          c.language +
          ' solution that passed all seven cases on your own.'
    return { a, title, body }
  })
}
function Confetti() {
  return (
    <span className="confetti" aria-hidden="true">
      {[...Array(14)].map((_, i) => (
        <i key={i} />
      ))}
    </span>
  )
}
export function Response({ p, a }: { p: Progress; a: Attempt }) {
  const prize = awards(p).find((b) => b.a.id === a.id)
  return (
    <div className={'reaction ' + (prize ? 'celebrate' : a.correct ? 'right' : 'think')}>
      {prize && <Confetti />}
      <Iris className="companion" mood={prize ? 'proud' : a.correct ? 'excited' : 'encouraging'} />
      <div>
        {prize ? (
          <>
            <b>{prize.title}</b>
            <p>{prize.body}</p>
          </>
        ) : (
          <b>
            {a.correct
              ? a.assisted
                ? 'Practice paid off'
                : '✓ You’ve got it'
              : 'Let’s trace it together'}
          </b>
        )}
      </div>
    </div>
  )
}
function saveName(a: Attempt) {
  return concepts[a.concept].name + ' · ' + levels[a.level]
}
export function CodeCopy({ a, code }: { a: Attempt; code: string }) {
  const { data, set, signed } = useStudio()
  const c = build(a.concept, a.level, a.variant)
  return (
    <div className="copy-actions">
      {!signed && (
        <button
          type="button"
          className="link"
          aria-pressed={!!data.solutions[a.id]}
          onClick={() => {
            const copies = { ...data.solutions }
            if (copies[a.id]) delete copies[a.id]
            else copies[a.id] = code
            set({ solutions: copies })
          }}
        >
          {data.solutions[a.id] ? 'Remove local copy' : 'Keep code in my library'}
        </button>
      )}
      <button
        type="button"
        className="link"
        onClick={() =>
          download(program(c, code), c.id + '-' + a.concept + '-' + a.level + '.' + ext(c))
        }
      >
        Download code & tests ↓
      </button>
    </div>
  )
}
export function FinishProject({ draft }: { draft: Draft }) {
  const { data, set, signed } = useStudio()
  const url = draft.story.url
  const [ready, mark] = useState(false)
  const done = !!data.finished[url] && data.finished[url] >= (draft.revisedAt ?? 0)
  return (
    <section className="finish-project">
      {done ? (
        <>
          <div className="reaction celebrate">
            <Confetti />
            <Iris mood="proud" className="companion" />
            <div>
              <b>
                {draft.reviewed === false
                  ? 'Previous scope marked complete'
                  : 'Build marked complete'}
              </b>
              <p>{draft.values.name} · You marked the build complete.</p>
            </div>
          </div>
          <button
            className="link"
            onClick={() => {
              const copy = { ...data.finished }
              delete copy[url]
              set({ finished: copy })
              mark(false)
            }}
          >
            Reopen project
          </button>
        </>
      ) : (
        <>
          <h2>When your build is ready</h2>
          <label>
            <input type="checkbox" checked={ready} onChange={(e) => mark(e.target.checked)} /> I
            built my version and checked it against my success criteria.
          </label>
          <button
            className="action"
            disabled={!ready || draft.reviewed === false}
            onClick={() => {
              if (data.sound) chime()
              set({ finished: { ...data.finished, [url]: Date.now() } })
            }}
          >
            Mark project complete
          </button>
        </>
      )}
      <p className="small">
        Self-reported · {signed ? 'Recorded for this session only.' : 'Recorded on this device.'}
      </p>
    </section>
  )
}
export function Milestones({ passed, active }: { passed: number; active: boolean }) {
  return (
    <div role="img" aria-label={passed + ' of four levels demonstrated'} className="steps-line">
      {levels.map((l, i) => (
        <span key={l} className={i < passed ? 'done' : active && i === passed ? 'now' : ''}>
          {i < passed ? '✓' : i + 1}
        </span>
      ))}
    </div>
  )
}
export function Library({ p, work }: { p: Progress; work: Draft[] }) {
  const { data, signed } = useStudio()
  const badges = awards(p)
  const built = badges.filter((b) => b.a.kind === 5)
  const recalls = badges.length - built.length
  const projects = work.filter(
    (d) =>
      data.finished[d.story.url] &&
      data.finished[d.story.url] >= (d.revisedAt ?? 0) &&
      d.reviewed !== false,
  )
  const days = new Set(p.log.map((a) => new Date(a.at).toDateString()))
  const labs = signed
    ? []
    : lessons.flatMap((c, i) => {
        try {
          const code = localStorage.getItem('eyes.code.' + c.id)
          return code ? [{ c, i, code }] : []
        } catch {
          return []
        }
      })
  return (
    <div className="library">
      <h2>Practice journal</h2>
      <p>
        {days.size
          ? days.size +
            ' practice ' +
            (days.size === 1 ? 'day' : 'days') +
            ' · ' +
            built.length +
            ' independent builds · ' +
            recalls +
            ' delayed recalls'
          : 'Your independent builds and return visits will appear here.'}
      </p>
      {!!(badges.length + projects.length) && (
        <>
          <div className="earned">
            <Iris mood="proud" className="companion" />
            <h3>Earned milestones</h3>
          </div>
          <div className="trophies">
            {projects.map((d) => (
              <div key={d.story.url}>
                <b>✦ Completed project</b>
                <span>{d.values.name} · Self-reported</span>
              </div>
            ))}
            {badges
              .slice()
              .reverse()
              .map(({ a, title }) => (
                <div key={a.id}>
                  <b>✦ {title}</b>
                  <span>{saveName(a)}</span>
                  <small>{new Date(a.at).toLocaleDateString()}</small>
                </div>
              ))}
          </div>
        </>
      )}
      {!!(built.length + labs.length) && <h3>Code shelf</h3>}
      {built.map(({ a }) => (
        <details key={a.id}>
          <summary>{saveName(a)} · 7/7 cases</summary>
          {data.solutions[a.id] ? (
            <>
              <pre>{data.solutions[a.id]}</pre>
              <CodeCopy a={a} code={data.solutions[a.id]} />
            </>
          ) : (
            <p>
              No local code copy.{' '}
              <a href={'#Study|' + a.concept + '|' + a.level}>Revisit exercise</a>
            </p>
          )}
        </details>
      ))}
      {labs.map(({ c, code, i }) => (
        <details key={i}>
          <summary>Guided practice · {c.title}</summary>
          <pre>{code}</pre>
          <a href={'#Lab|' + encodeURIComponent(journeys[i].url) + '|Saved'}>Reopen editor →</a>
        </details>
      ))}
      {!!work.length && (
        <>
          <h3>Project artifacts</h3>
          {work.map((d) => (
            <div className="artifact" key={d.story.url}>
              <span>
                {d.values.name || d.story.title} ·{' '}
                {d.reviewed === false
                  ? 'Review scope'
                  : data.finished[d.story.url] && data.finished[d.story.url] >= (d.revisedAt ?? 0)
                    ? 'Complete'
                    : d.step === 4
                      ? 'Brief ready'
                      : 'Draft'}
              </span>
              <button className="link" onClick={() => download(markdown(d), 'project-brief.md')}>
                Export Markdown ↓
              </button>
            </div>
          ))}
        </>
      )}
      {!!p.log.length && (
        <details>
          <summary>Practice history · {p.log.length} attempts</summary>
          <ol>
            {p.log
              .slice()
              .reverse()
              .map((a) => (
                <li key={a.id}>
                  {new Date(a.at).toLocaleDateString()} · {saveName(a)} · {kinds[a.kind]} ·{' '}
                  {a.mode === 'explore' ? 'Explored' : a.assisted ? 'Assisted' : 'Independent'} ·{' '}
                  {a.correct ? 'Correct' : 'Try again'}
                </li>
              ))}
          </ol>
        </details>
      )}
    </div>
  )
}
