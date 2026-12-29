import { Interview } from './Interview'
import { publishers, names, categories, publisherLabel } from './publishers.ts'
import { loadEdition, validStory } from './edition.ts'
import { Discover } from './Assist'
import { loadCache, withIdeas } from './discovery'
import './learn.css'
import { Workshop } from './Workshop'
import { drafts, storage, type Draft } from './drafts'
import { Lab } from './Lab'
import { challengeFor, journeys, lessons, scaffold } from './lessons'
import { download } from './drafts'
import baseline from '../snapshot.json'
import { useState, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Art, Icon } from './icons'
import { Iris, IrisMark } from './Iris'
import { Experiment } from './Experiment'
import { Peek } from './Peek'
import {
  briefingOrder,
  editorialWeight,
  defaults,
  rank,
  explain,
  type Preferences,
  type Project,
  type Story,
  type Edition,
} from './rank.ts'
import notice from '../public/rust-license.txt?raw'
import './style.css'
import './study.css'
import './cozy.css'
import { Library } from './Wins'
import { StudioProvider, StudioOptions, Daily, Summary, Reminder } from './studio'
import { Learning } from './Study'
import { useAccount } from './Account'
import './studio.css'
import './focus.css'
import './notebook.css'
import { loadProgress, preference, progressKey } from './progress'

const nav = { Briefing: 'Today', Learn: 'Learn', Projects: 'Build', Discover: 'Discover' }
const pages = [...Object.keys(nav), 'Saved', 'Sources']
const titleFor = (key: string) =>
  nav[key as keyof typeof nav] ?? (key === 'Saved' ? 'Library' : key)
const cc = 'https://creativecommons.org/licenses/by/4.0/'
const label = (s: Story) => s.headline || s.title
const day = (date: string) =>
  new Date(date).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
const checked = (date: string | null) =>
  date
    ? new Date(date).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    : 'Awaiting first refresh'
const arrow = <Icon name="right" />
type Saved = { story: Story; project: boolean }
type Reader = { prefs: Preferences; dark: boolean; saved: Saved[] }
function load(): Reader {
  try {
    const stored = JSON.parse(localStorage.getItem('eyes.reader.v1') || 'null')
    if (stored?.prefs?.topics instanceof Array && Array.isArray(stored.saved))
      return {
        ...stored,
        saved: stored.saved.filter(
          (v: Saved) => validStory(v?.story) && (!v.project || v.story.project),
        ),
      }
  } catch {}
  return { prefs: defaults, dark: matchMedia('(prefers-color-scheme: dark)').matches, saved: [] }
}
function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <Icon name="external" size={15} />
    </a>
  )
}
function Meta({ p }: { p: Project }) {
  return (
    <div className="by">
      <span>
        <Icon name="level" size={16} />
        {p.level}
      </span>
      <span>
        <Icon name="clock" size={16} />
        {p.time}
      </span>
    </div>
  )
}
function Profile({ prefs, apply }: { prefs: Preferences; apply: (v: Preferences) => void }) {
  const [choice, setChoice] = useState(prefs)
  return (
    <div className="pref">
      {[
        categories,
        names,
        ['Backend', 'APIs', 'Data', 'Testing', 'Tooling', 'Infrastructure', 'Platform'],
      ].map((list, i) => (
        <section key={i}>
          <h2>{['Categories', 'Publishers', 'Domains & skills'][i]}</h2>
          <div className="chips">
            {list.map((t) => {
              const on = choice.topics.includes(t)
              return (
                <button
                  className="topic"
                  key={t}
                  aria-pressed={on}
                  onClick={() =>
                    setChoice({
                      ...choice,
                      topics: on ? choice.topics.filter((x) => x !== t) : [...choice.topics, t],
                    })
                  }
                >
                  {on ? '✓ ' : '+ '}
                  {t}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <h2>
        <label htmlFor="level">Project difficulty</label>
      </h2>
      <select
        id="level"
        value={choice.level}
        onChange={(e) => setChoice({ ...choice, level: e.target.value })}
      >
        {['Beginner', 'Intermediate', 'Advanced'].map((l) => (
          <option key={l}>{l}</option>
        ))}
      </select>
      <br />
      <button
        className="link"
        onClick={() => setChoice({ ...defaults, topics: [...defaults.topics] })}
      >
        Reset reading preferences to defaults
      </button>
      <button className="action" onClick={() => apply(choice)}>
        Update briefing {arrow}
      </button>
    </div>
  )
}
function App({ edition, bundled = false }: { edition: Edition; bundled?: boolean }) {
  const { sources } = edition
  const [cache, setCache] = useState(loadCache)
  const articles = withIdeas(edition.articles, cache)
  const [reader, update] = useState(load),
    { dark, saved } = reader
  const [progress, saveProgress] = useState(loadProgress)
  const prefs = preference(reader.prefs, progress.survey)
  const [storageError, warn] = useState(false)
  const [mode, feed] = useState('For you')
  const [latest, setLatest] = useState(false),
    [filter, setFilter] = useState('All publishers'),
    [category, setCategory] = useState('All categories'),
    [count, setCount] = useState(10)
  const [work, setWork] = useState(drafts)
  const account = useAccount({ reader, work, progress }, (data) => {
    update(data.reader)
    setWork(data.work)
    saveProgress(data.progress)
  })
  function saveDraft(d: Draft) {
    const next = [d, ...work.filter((v) => v.story.url !== d.story.url)]
    setWork(next)
    if (account.signed) return true
    try {
      localStorage.setItem(storage, JSON.stringify(next))
      return true
    } catch {
      return false
    }
  }
  const [route, setRoute] = useState(location.hash)
  const [now] = useState(Date.now)
  const [path, slug, origin] = route.slice(1).split('|')
  const [library, show] = useState('All')
  const [search, query] = useState('')
  const page = path || 'Briefing',
    back = pages.includes(origin) ? origin : 'Briefing'
  const find = (s: Story) => encodeURIComponent(s.url) === slug
  const draft = work.find((d) => find(d.story))
  const current = articles.find(find)
  const archived =
    (page === 'Project' || page === 'Workshop') && !current?.project
      ? (saved.find((v) => v.project && v.story.project && find(v.story))?.story ?? draft?.story)
      : undefined
  const practice = journeys.find(find)
  const selected =
    archived ??
    (practice && !current?.project ? practice : undefined) ??
    (page === 'Project'
      ? current?.project
        ? current
        : undefined
      : (current ?? saved.find((v) => find(v.story))?.story))
  const go = (to: string, a?: Story) => {
    const hash =
      '#' +
      to +
      (a ? '|' + encodeURIComponent(a.url) + '|' + (pages.includes(page) ? page : back) : '')
    if (hash === location.hash) window.scrollTo(0, 0)
    else location.hash = hash
  }
  useEffect(() => {
    const change = () => setRoute(location.hash)
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useLayoutEffect(() => {
    document.body.classList.toggle('dark', dark)
    if (account.signed) return
    try {
      localStorage.setItem('eyes.reader.v1', JSON.stringify(reader))
      localStorage.setItem(progressKey, JSON.stringify(progress))
      warn(false)
    } catch {
      warn(true)
    }
  }, [reader, progress, account.signed])
  const mounted = useRef(false)
  useLayoutEffect(() => {
    document.title = document.querySelector('h1')?.textContent + ' · EyesOnDev'
    if (!mounted.current) {
      mounted.current = true
      return
    }
    document.querySelector('main')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [route])
  const ordered = rank(articles, prefs, now)
  const projects = ordered.filter((a) => a.project)
  const lead = projects[0]
  const successes = sources
    .map((s) => s.success)
    .filter((s): s is string => !!s)
    .sort()
  const last = successes.at(-1) || null
  const partial =
    sources.length < names.length || sources.some((s) => s.failed || !s.success || !s.checked)
  const stale = sources.some((s) => s.success && now - Date.parse(s.success) > 86400000)
  const heading = (name: string, sub?: string) => (
    <div className="split pagehead">
      <div>
        <h1>{name}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {(page==='Sources' || bundled || partial || stale) && (
        <div className="edition">
          <span className="mono">
            {bundled
              ? 'Bundled snapshot'
              : partial
                ? 'Partial sources'
                : stale
                  ? 'Refresh delayed'
                  : 'Developer edition'}
          </span>
          <button onClick={() => go('Sources')}>Last success · {checked(last)}</button>
        </div>
      )}
      {page === 'Briefing' && (
        <button className="link" onClick={() => go('Interests')}>
          {prefs.topics.length} interests · {prefs.level} <Icon name="settings" size={16} />
        </button>
      )}
    </div>
  )
  function bookmark(a: Story, project = false) {
    const item = saved.find((v) => v.story.url === a.url && v.project === project)
    return (
      <button
        className="save"
        aria-pressed={!!item}
        aria-label={(item ? 'Unsave ' : 'Save ') + (project ? a.project!.name : label(a))}
        onClick={() =>
          update({
            ...reader,
            saved: item ? saved.filter((v) => v !== item) : [{ story: a, project }, ...saved],
          })
        }
      >
        <Icon name="bookmark" size={19} filled={!!item} />
      </button>
    )
  }
  function why(a: Story) {
    const x = explain(a, prefs, now)
    return (
      <div className="note">
        <b>Why this story?</b>
        <br />
        {x.matches.length ? 'Matches ' + x.matches.join(', ') + '. ' : 'No direct interest match. '}
        {x.level ? 'The project matches your preferred difficulty. ' : ''}Published{' '}
        {day(a.published)}.{' '}
        <details>
          <summary>How stories are selected</summary>Recommendations balance interests, project
          difficulty, freshness and publisher variety. Choose Latest in Discover for publication
          order.
        </details>
      </div>
    )
  }
  function credit(a: Story) {
    return (
      <div className="source">
        <div className="author">
          {publisherLabel(a.source)} · {day(a.published)}
        </div>
        <h3>
          <Out href={a.url}>{a.title}</Out>
        </h3>
        <p>{a.author}</p>
        <div className="small">
          {a.summary ? 'EyesOnDev paraphrase' : 'Original headline'} ·{' '}
          <Out href={publishers[a.source].terms}>
            {publishers[a.source].license ?? 'Publisher'} terms
          </Out>
        </div>
      </div>
    )
  }
  function follow(a: Story) {
    const on = reader.prefs.topics.includes(a.source)
    return (
      <button
        className="link follow-source"
        aria-pressed={on}
        onClick={() =>
          update({
            ...reader,
            prefs: {
              ...reader.prefs,
              topics: on
                ? reader.prefs.topics.filter((x) => x !== a.source)
                : [...reader.prefs.topics, a.source],
            },
          })
        }
      >
        {on ? '✓ Following' : '+ Follow'} {publisherLabel(a.source)}
      </button>
    )
  }
  function row(a: Story) {
    const i = names.indexOf(a.source) % 3
    return (
      <article className="story" key={a.url}>
        <span className={'avatar a' + i} aria-hidden="true">
          {publishers[a.source].mark}
        </span>
        <div>
          <div className="author">
            <b>{publisherLabel(a.source)}</b> · {day(a.published)}
            {a.project ? ' · Project idea' : ''}
          </div>
          <h2>
            <button onClick={() => go('Article', a)}>{label(a)}</button>
          </h2>
          {follow(a)}
          {a.summary ? (
            <p className="desc">{a.summary}</p>
          ) : (
            <div className="desc">
              <Out href={a.url}>Read original</Out>
            </div>
          )}
        </div>
        <button className="link" onClick={() => go('Why', a)}>
          Why this? <Icon name="info" size={15} />
        </button>
        {bookmark(a)}
      </article>
    )
  }
  function project(a: Story) {
    const p = a.project!
    const draft = work.find((d) => d.story.url === a.url)
    return (
      <article className="projectrow" key={'p' + a.url}>
        <div>
          <div className="label">
            {a.generated ? 'AI suggestion · ' : ''}
            {publisherLabel(a.source)} · {day(a.published)}
          </div>
          <h2>
            <button onClick={() => go('Project', a)}>
              {p.name} {arrow}
            </button>
          </h2>
          <p>{p.pitch}</p>
          <Meta p={p} />
        </div>
        <div className="project-skills">
          <span className="label">
            {draft
              ? draft.reviewed === false
                ? 'Scope review needed'
                : 'Workshop · ' + (draft.step + 1) + ' / 5'
              : 'Skills'}
          </span>
          <p>{p.skills}</p>
        </div>
        {bookmark(a, true)}
      </article>
    )
  }
  function feature(picks: Story[]) {
    return (
      <section className="picks">
        <div className="split pick-heading">
          <h2>
            <Icon name="discover" size={28} /> Recommended for you
          </h2>
          <span className="small">
            {picks.length} {picks.length === 1 ? 'story' : 'stories'}
          </span>
        </div>
        <div className="feature discoveries">
          {picks.map((a, i) => {
            const age = Math.max(0, Math.floor((now - Date.parse(a.published)) / 86400000))
            return (
              <article className={i ? 'pick' : 'lead pick'} key={a.url}>
                <div className="split">
                  <div className="label">
                    <span className={'sigil tone' + i}>{publishers[a.source].mark}</span>
                    <div>
                      {publisherLabel(a.source)}
                      <small>
                        {age === 0 ? 'Past 24 hours' : age < 7 ? age + 'd ago' : day(a.published)}
                      </small>
                    </div>
                  </div>
                  {bookmark(a)}
                </div>
                <h3>
                  <button onClick={() => go('Article', a)}>{label(a)}</button>
                </h3>
                {i === 0 && a.summary && <p>{a.summary}</p>}
                <Peek story={a} title={label(a)} />
                <div className="pick-foot">
                  <button className="link" onClick={() => go(a.project ? 'Project' : 'Article', a)}>
                    {a.project ? 'Explore project' : 'Read brief'} {arrow}
                  </button>
                  <button className="link" onClick={() => go('Why', a)}>
                    Why this?
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    )
  }
  function briefing() {
    function selectCategory(value: string) {
      setCategory(value)
      setFilter('All publishers')
      setCount(10)
    }
    const featured =
      !search.trim() &&
      lead &&
      mode === 'For you' &&
      !latest &&
      filter === 'All publishers' &&
      category === 'All categories'
    const list = briefingOrder(
      articles.filter(
        (a) =>
          (!search.trim() ||
            (label(a) + ' ' + a.source + ' ' + a.title)
              .toLowerCase()
              .includes(search.trim().toLowerCase())) &&
          (!featured || a !== lead) &&
          (mode !== 'Following' || reader.prefs.topics.includes(a.source)) &&
          (mode !== 'Saved' || saved.some((v) => v.story.url === a.url)) &&
          (filter === 'All publishers' || a.source === filter) &&
          (category === 'All categories' || publishers[a.source].category === category),
      ),
      prefs,
      now,
      latest,
      featured ? lead : undefined,
    )
    const picks = featured && lead ? [lead] : []
    if (featured) {
      const recent = list.filter((a) => now - Date.parse(a.published) <= 30 * 86400000)
      for (const story of [...recent, ...list]) {
        if (!picks.some((a) => a.source === story.source)) picks.push(story)
        if (picks.length === 3) break
      }
    }
    const remaining = list.filter((a) => !picks.includes(a))
    return (
      <>
        <div className="day-line split">
          <span className="today">
            <Icon name="calendar" />{' '}
            <span className="long-date">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </span>
            <span className="short-date">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </span>
          <a className="customize" href="#Setup">
            <Icon name="settings" size={16} />
            <span>{progress.survey ? 'Edit learning preferences' : 'Personalize your desk'}</span>
          </a>
          <button onClick={() => go('Sources')}>
            {bundled ? (
              'Bundled snapshot'
            ) : partial ? (
              'Partial sources'
            ) : stale ? (
              'Refresh delayed'
            ) : (
              <span className="refresh-label">Last success </span>
            )}
            <span className="refresh-time">
              <span aria-hidden="true"> · </span>
              <Icon name="clock" size={15} /> {checked(last)}
            </span>
          </button>
        </div>
        <div className="find">
          <h1>Discover</h1>
          <label htmlFor="discovery-search">Search headlines and publishers</label>
          <input
            id="discovery-search"
            type="search"
            aria-label="Search headlines and publishers"
            placeholder="Search headlines or publishers"
            value={search}
            onChange={(e) => {
              query(e.target.value)
              setCount(10)
            }}
          />
        </div>
        <div className="rail">
          {['For you', 'Following', 'Latest', 'Saved'].map((l) => (
            <button
              key={l}
              className={'tab ' + (mode === l ? 'selected' : '')}
              aria-pressed={mode === l}
              aria-label={l === 'Saved' ? 'Saved stories' : l}
              onClick={() => {
                feed(l)
                setLatest(l === 'Latest')
                setCount(10)
              }}
            >
              {l}
            </button>
          ))}
          <button
            className="link quick-filter"
            aria-pressed={category === 'AI & ML'}
            onClick={() => selectCategory(category === 'AI & ML' ? 'All categories' : 'AI & ML')}
          >
            {category === 'AI & ML' ? 'Clear AI filter' : 'AI & ML'}
          </button>
          <select
            aria-label="Filter category"
            value={category}
            onChange={(e) => selectCategory(e.target.value)}
          >
            {['All categories', ...categories].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Filter publisher"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setCount(10)
            }}
          >
            {[
              'All publishers',
              ...names.filter(
                (n) => category === 'All categories' || publishers[n].category === category,
              ),
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        {!!picks.length && feature(picks)}
        <section>
          <div className="section split">
            <h2>
              {latest
                ? 'Latest articles'
                : mode === 'Following'
                  ? 'Following'
                  : mode === 'Saved'
                    ? 'Saved stories'
                    : 'More to read'}
            </h2>
          </div>
          <div className="feed">{remaining.slice(0, count).map(row)}</div>
          {!remaining.length && (
            <p className="empty">
              <Iris mood="thoughtful" className="companion" />
              {search.trim() ? (
                <button className="link" onClick={() => query('')}>
                  No matching stories. Clear search
                </button>
              ) : mode === 'Following' ? (
                <a href="#Interests">Choose publishers to follow in Settings.</a>
              ) : mode === 'Saved' ? (
                <a href="#Saved">See your library for saved snapshots from earlier editions.</a>
              ) : (
                'No more articles in this selection.'
              )}
            </p>
          )}
          {count < remaining.length && (
            <button className="pill more" onClick={() => setCount(count + 10)}>
              Show more · {remaining.length - count} remaining
            </button>
          )}
        </section>
      </>
    )
  }
  function detail(a: Story) {
    const p = a.project,
      build = page === 'Project' && !!p
    return (
      <>
        <button className="back link" onClick={() => go(back)}>
          <Icon name="left" />
          Back to {titleFor(back).toLowerCase()}
        </button>
        {archived && (
          <p className="status">
            Saved snapshot {account.signed ? 'from your account' : 'from this browser'} · {a.source}{' '}
            · Original article published {day(a.published)}. This project is absent from the current
            edition.
          </p>
        )}
        <div className="columns">
          <section className="reading">
            <div className="split">
              <div className="label">
                {build ? 'Project plan' : publisherLabel(a.source)} / {day(a.published)}
              </div>
              {bookmark(a, build)}
            </div>
            <h1>{build ? p.name : label(a)}</h1>
            <p className="intro">{build ? p.pitch : a.summary}</p>
            {follow(a)}
            {practice ? (
              <div>
                <a className="study-link" href={'#Study|' + journeys.indexOf(practice) * 2 + '|0'}>
                  Explore prerequisites · {challengeFor(practice)?.language} →
                </a>
                <Experiment id={journeys.indexOf(practice) * 2 + 1} compact />
              </div>
            ) : (
              <p className="small">No guided curriculum for this story yet.</p>
            )}
            {build ? (
              <>
                <button className="action" onClick={() => go('Workshop', a)}>
                  {work.some((d) => d.story.url === a.url) ? 'Resume workshop' : 'Make it yours'} →
                </button>
                <h2>Why now</h2>
                <p>{p.reason}</p>
                <details>
                  <summary>Is this project a good fit?</summary>
                  <p>
                    {[
                      'Backend engineering · Show that your client handles a changing API. Start with HTTP requests and list traversal.',
                      'Performance engineering · Separate a regression from noisy timings. Start with Python functions and basic statistics.',
                      'Developer tooling · Explain which diagnostics changed between builds. Start with TypeScript arrays and sets.',
                    ][practice ? journeys.indexOf(practice) : -1] ??
                      (a.tags.includes('Testing')
                        ? 'Quality engineering · Turn a documented change into a reproducible regression test.'
                        : 'Software engineering · Explain how a technical change affects a working example.')}
                  </p>
                  <p>
                    Before starting, run a small example with {p.stack}. If that is unfamiliar,
                    practice on a single fixture first.
                  </p>
                  <p>
                    Skill check · Can you demonstrate {p.skills}? Use the first milestone to
                    identify what needs practice.
                  </p>
                  <p>
                    Allow {p.time} for the suggested scope with tools installed. Budget separately
                    for unfamiliar setup and extensions.
                  </p>
                </details>
                <h2>Implementation steps</h2>
                <ol>
                  {p.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <h2>Done when</h2>
                <p>{p.done}</p>
                <h2>Source evidence</h2>
                {credit(a)}
              </>
            ) : (
              <>
                {page === 'Why' && why(a)}
                {a.impact ? (
                  <>
                    <h2>What changes for you</h2>
                    <p>{a.impact}</p>
                  </>
                ) : (
                  <p>Read the original announcement from {publisherLabel(a.source)}.</p>
                )}
                {page !== 'Why' && why(a)}
                {credit(a)}
              </>
            )}
          </section>
          <aside>
            {p && practice && <Art index={journeys.indexOf(practice)} />}
            <div className="block">
              {build ? (
                <>
                  <h2>Build notes</h2>
                  {challengeFor(a) ? (
                    <button className="link" onClick={() => go('Lab', a)}>
                      Practice in sandbox →
                    </button>
                  ) : (
                    <>
                      <p className="small">
                        This project needs local tools. The starter includes a Python checklist with
                        pending milestones.
                      </p>
                      <button
                        className="link"
                        onClick={() => download(scaffold(a), 'project-starter.py')}
                      >
                        Download local starter ↓
                      </button>
                    </>
                  )}
                  <Meta p={p} />
                  <dl>
                    <dt>Suggested stack</dt>
                    <dd>{p.stack}</dd>
                    <dt>Skills</dt>
                    <dd>{p.skills}</dd>
                  </dl>
                  <p className="small">
                    Time and difficulty are estimates.{' '}
                    {a.generated
                      ? 'An AI selection using EyesOnDev templates.'
                      : 'An independent EyesOnDev plan drafted with AI assistance.'}
                  </p>
                  <br />
                  <button className="link" onClick={() => go('Article', a)}>
                    Read the brief {arrow}
                  </button>
                </>
              ) : p ? (
                <>
                  <div className="label">
                    <Icon name="code" />
                    Project idea
                  </div>
                  <h2>{p.name}</h2>
                  <p>{p.pitch}</p>
                  <button className="action" onClick={() => go('Project', a)}>
                    Explore project {arrow}
                  </button>
                </>
              ) : (
                <>
                  <h2>From the source</h2>
                  <p>
                    This entry links directly to the publisher. Project plans appear when we can tie
                    a build to a specific change.
                  </p>
                  <br />
                  <Out href={a.url}>Open article</Out>
                </>
              )}
            </div>
          </aside>
        </div>
      </>
    )
  }
  function resume() {
    return (
      work.length > 0 && (
        <section className="drafts">
          <h2>Workshop drafts</h2>
          {work.map((d) => (
            <div key={d.story.url}>
              <button className="link" onClick={() => go('Workshop', d.story)}>
                Resume · {d.values.name || d.story.project!.name} →
              </button>
            </div>
          ))}
        </section>
      )
    )
  }
  function contents() {
    switch (page) {
      case 'Interview':
        return <Interview />
      case 'Summary':
        return <Summary p={progress} />
      case 'Setup':
      case 'Method':
      case 'Learn':
      case 'Study':
        return (
          <Learning
            key={route}
            page={page}
            slug={slug}
            stage={origin}
            progress={progress}
            save={saveProgress}
            work={work}
            open={(dest, i) => go(dest, journeys[i])}
            account={null}
          />
        )
      case 'Lab': {
        const c = lessons.find((l) => encodeURIComponent(l.url) === slug)
        return c && selected ? (
          <Lab
            privateSession={account.signed}
            key={c.id}
            c={c}
            skill={prefs.level}
            back={() => go('Workshop', selected)}
          />
        ) : (
          heading('Exercise unavailable', 'Choose a practice journey in Build.')
        )
      }
      case 'Workshop':
        if ((draft?.story ?? selected)?.project) {
          const source = (draft?.story ?? selected)!
          return (
            <Workshop
              signed={account.signed}
              key={source.url}
              story={source}
              draft={draft}
              practice={challengeFor(source) ? () => go('Lab', source) : undefined}
              save={saveDraft}
              back={() => go('Project', source)}
            />
          )
        }
        return heading('Project unavailable', 'Choose a project to start a workshop.')
      case 'Briefing':
        return <Daily p={progress} work={work} />
      case 'Discover':
        return briefing()
      case 'Interests':
        return (
          <>
            {heading(
              'Settings',
              'Choose what to follow. Your selections and learning preferences affect story and project order.',
            )}
            <a className="study-link" href="#Setup">
              Edit learning preferences →
            </a>
            {account.panel}
            <details className="privacy">
              <summary>Privacy &amp; storage</summary>Guest saves stay in this browser. Clearing
              site data removes them. No email is sent. Optional AI uses an explicit one-use key in
              the workshop or tutor. Practice works without it.
            </details>
            <div className="preferences">
              <StudioOptions />
              <Profile
                prefs={reader.prefs}
                apply={(v) => {
                  update({ ...reader, prefs: v })
                  feed('For you')
                  query('')
                  setLatest(false)
                  setFilter('All publishers')
                  setCategory('All categories')
                  setCount(10)
                  go('Discover')
                }}
              />
            </div>
          </>
        )
      case 'Projects':
        return (
          <>
            {heading('Build', 'Shape an announcement into a project you can test.')}
            {resume()}
            <section className="journeys">
              <h2>Guided projects</h2>
              <a className="study-link" href="#Learn">
                Check prerequisites →
              </a>
              <p>Read the source, practice in the sandbox and write your own brief.</p>
              {journeys.map((j, i) => (
                <button className="journey" key={j.url} onClick={() => go('Article', j)}>
                  <Art index={[0, 1, 2][i]} />
                  <span className="label">{lessons[i].language}</span>
                  <strong>{lessons[i].title}</strong>
                  <span>{j.source} →</span>
                </button>
              ))}
            </section>
            <h2 className="brief-heading">Project briefs</h2>
            <Discover articles={articles} changed={setCache} />
            {projects.length ? (
              projects.map(project)
            ) : (
              <p className="empty">No matched project plans in this edition.</p>
            )}
          </>
        )
      case 'Saved':
        return (
          <>
            {heading(
              'Library',
              account.signed
                ? 'Sync to keep your saved articles and projects.'
                : 'Your articles and projects stay in this browser.',
            )}
            <div className="shelves">
              {['All', 'Bookmarks', 'Drafts', 'Practice & code'].map((x) => (
                <button key={x} aria-pressed={library === x} onClick={() => show(x)}>
                  {x}
                </button>
              ))}
            </div>
            {(library === 'All' || library === 'Practice & code') && (
              <Library p={progress} work={work} />
            )}
            {(library === 'All' || library === 'Drafts') && resume()}
            {library === 'Drafts' && !work.length && (
              <p>
                No drafts yet. <a href="#Projects">Start a build</a>
              </p>
            )}
            {library === 'Drafts' || library === 'Practice & code' ? null : saved.length ? (
              saved.map((v) => {
                const a =
                  articles.find((s) => s.url === v.story.url && (!v.project || s.project)) ||
                  v.story
                return v.project ? project(a) : row(a)
              })
            ) : (
              <div className="empty">
                <Iris mood="curious" className="companion" />
                <div>
                  <h3>Make this shelf yours</h3>
                  <p>Bookmark a story or project to find it here.</p>
                  <a href="#Discover">Browse discoveries →</a>
                </div>
              </div>
            )}
          </>
        )
      case 'Sources':
        return (
          <>
            {heading(
              'Sources & credits',
              'Each refresh checks the official feeds. If a source fails, its previous articles remain available.',
            )}
            <div className="columns">
              <section>
                {sources.map((s) => (
                  <article
                    className="source"
                    key={s.name}
                    data-health={s.failed || !s.success ? 'waiting' : 'ok'}
                  >
                    <h2>{publisherLabel(s.name)}</h2>
                    <p>
                      {publishers[s.name].category} ·{' '}
                      {articles.filter((a) => a.source === s.name).length} articles ·{' '}
                      {s.failed
                        ? 'Last check failed'
                        : !s.success
                          ? 'Awaiting first check'
                          : 'Last check succeeded'}
                    </p>
                    <p>Last successful refresh · {checked(s.success)}</p>
                    <div className="by">
                      <Out href={s.feed}>Official feed</Out>
                      <Out href={publishers[s.name].terms}>Source terms</Out>
                    </div>
                  </article>
                ))}
              </section>
              <aside className="block">
                <h2>About this edition</h2>
                <p>
                  Original headlines link to their publishers. EyesOnDev writes separate summaries
                  and AI-assisted project plans for selected announcements. No publisher endorsement
                  is implied.
                </p>
                <br />
                <p>
                  Go and Kubernetes blog material is credited under <Out href={cc}>CC BY 4.0</Out>.
                  Rust Blog material uses the MIT license. Other publishers retain their own terms.
                </p>
                <details>
                  <summary>Rust Blog MIT notice</summary>
                  <p className="small">{notice}</p>
                </details>
              </aside>
            </div>
          </>
        )
      default:
        return selected ? (
          detail(selected)
        ) : (
          <>
            <Iris mood="confused" className="companion" />
            {heading('Story unavailable')}
            <button className="link" onClick={() => go('Briefing')}>
              Return to briefing
            </button>
          </>
        )
    }
  }
  return (
    <>
      <button className="skip" onClick={() => document.querySelector('main')?.focus()}>
        Skip to content
      </button>
      <header>
        <div className="wrap split mast">
          <button className="brand" onClick={() => go('Briefing')}>
            <IrisMark />
            EyesOnDev
          </button>
          <nav aria-label="Main" className="nav">
            {Object.keys(nav).map((n) => (
              <button
                key={n}
                aria-current={
                  page === n ||
                  (n === 'Discover' && ['Article', 'Why', 'Sources'].includes(page)) ||
                  (n === 'Learn' &&
                    ['Setup', 'Study', 'Method', 'Summary', 'Interview'].includes(page)) ||
                  (n === 'Projects' && ['Project', 'Workshop', 'Lab'].includes(page))
                    ? 'page'
                    : undefined
                }
                onClick={() => go(n)}
              >
                <Icon
                  name={
                    n === 'Briefing'
                      ? 'calendar'
                      : n === 'Projects'
                        ? 'code'
                        : n === 'Learn'
                          ? 'book'
                          : 'discover'
                  }
                  size={17}
                />
                {titleFor(n)}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              className="link shelf"
              aria-current={page === 'Saved' ? 'page' : undefined}
              onClick={() => go('Saved')}
            >
              <Icon name="bookmark" size={16} />
              Library{saved.length ? ' (' + saved.length + ')' : ''}
            </button>
            <button
              className="save"
              aria-label="Switch theme"
              aria-pressed={dark}
              onClick={() => update({ ...reader, dark: !dark })}
            >
              <Icon name={dark ? 'sun' : 'moon'} size={19} />
            </button>
            <button
              className="pill"
              aria-label="Settings"
              aria-current={page === 'Interests' ? 'page' : undefined}
              onClick={() => go('Interests')}
            >
              <Icon name="settings" size={16} />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>
      <main className="wrap" tabIndex={-1}>
        {account.bar}
        {bundled && (
          <p role="status" className="status">
            <Iris mood="confused" className="companion" />{' '}
            <span>Bundled snapshot · The requested edition could not be loaded or validated.</span>{' '}
            <button className="link" onClick={() => location.reload()}>
              Retry refresh
            </button>
          </p>
        )}
        {partial && (
          <p role="status" className="status">
            Partial sources · Some publishers are missing or showing earlier articles.
          </p>
        )}
        {storageError && (
          <p className="status" role="status">
            Browser storage unavailable. Changes will last only in this tab.
          </p>
        )}
        {stale && page !== 'Sources' && (
          <button className="link status" onClick={() => go('Sources')}>
            Stale data · Some feeds are overdue. Check source dates {arrow}
          </button>
        )}
        <StudioProvider key={account.epoch} signed={account.signed}>
          {page !== 'Learn' && page !== 'Study' && page !== 'Summary' && page !== 'Briefing' && (
            <Reminder p={progress} />
          )}
          <div key={route} className="reader-body" data-view={page}>
            {contents()}
          </div>
        </StudioProvider>
      </main>
      <footer>
        <div className="wrap split">
          <span>
            EyesOnDev · {articles.length} articles from{' '}
            {new Set(articles.map((a) => a.source)).size} official feeds
          </span>
          <button className="link" aria-label="Sources & credits" onClick={() => go('Sources')}>
            Sources & credits {arrow}
          </button>
        </div>
      </footer>
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
async function start() {
  // The HTML already has a status message. Mount Iris only for a perceptible wait.
  const loading = window.setTimeout(() => {
    root.render(
      <div className="loading wrap" role="status">
        <Iris mood="thoughtful" className="companion" />
        Loading your briefing…
      </div>,
    )
  }, 180)
  try {
    const edition = await loadEdition((window as Window & { edition?: Edition }).edition)
    root.render(<App edition={edition} />)
  } catch {
    root.render(<App bundled edition={baseline} />)
  } finally {
    window.clearTimeout(loading)
  }
}
start()
