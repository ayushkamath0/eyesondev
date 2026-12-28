import { useState, useEffect, useRef } from 'react'
import { session, unavailable, type Task } from './provider.ts'
import { candidates, compose, planTask, storeIdea, loadCache } from './discovery.ts'
import type { Story } from './rank.ts'

export function AiRequest({
  task,
  description,
  submit,
  label,
  disabled = false,
  finished,
}: {
  task: Task
  description: string
  submit: (v: Record<string, string>) => string
  label: string
  disabled?: boolean
  finished?: (message: string) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('')
  useEffect(() => {
    const clear = () => {
      session.cancel()
      if (ref.current) ref.current.value = ''
    }
    window.addEventListener('pagehide', clear)
    return () => {
      clear()
      window.removeEventListener('pagehide', clear)
    }
  }, [])
  return (
    <form
      className="ai-request"
      autoComplete="off"
      onSubmit={async (e) => {
        e.preventDefault()
        const input = ref.current!
        const request = session.ask(input.value, task)
        input.value = ''
        setBusy(true)
        setMessage('Waiting for Groq…')
        const result = await request
        if (ref.current) {
          setBusy(false)
          const info = result ? submit(result) : unavailable
          setMessage(finished ? '' : info)
          finished?.(info)
        }
      }}
    >
      <p>{description}</p>
      <p className="small">
        Experimental BYOK · Groq · GPT-OSS 20B. One request per click with your own key. Paid accounts may incur
        charges. Inference logs may be retained for up to 30 days for reliability or abuse
        monitoring, longer if required by law.{' '}
        <a href="https://console.groq.com/docs/your-data" target="_blank" rel="noreferrer">
          Data controls
        </a>
      </p>
      <label>
        One-use Groq key
        <input
          type="password"
          autoComplete="off"
          required
          maxLength={256}
          ref={ref}
          disabled={busy || disabled}
        />
      </label>
      <button className="action" disabled={disabled || busy}>
        {label}
      </button>
      <p role="status">{message}</p>
    </form>
  )
}
export function Discover({
  articles,
  changed,
}: {
  articles: Story[]
  changed: (cache: ReturnType<typeof loadCache>) => void
}) {
  const [enabled, setEnabled] = useState(false)
  const [url, setUrl] = useState('')
  const pool = candidates(articles)
  const a = pool.find((a) => a.url === url) || pool[0]
  const [saved, setSaved] = useState('')
  return (
    <details className="assist">
      <summary>Experimental BYOK · Explore a recent announcement</summary>
      <p>Choose a headline for a small practice project. The reader works without AI.</p>
      <label>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />{' '}
        Enable AI for this view with your own key
      </label>
      {enabled &&
        (a ? (
          <>
            <label>
              Source
              <select value={a.url} onChange={(e) => setUrl(e.target.value)}>
                {pool.map((s) => (
                  <option key={s.url} value={s.url}>
                    {s.source} · {s.title}
                  </option>
                ))}
              </select>
            </label>
            <a href={a.url} target="_blank" rel="noreferrer">
              {a.title}
            </a>
            <AiRequest
              key={a.url}
              task={planTask(a)}
              label="Generate one idea"
              description="Only the publisher, topic and exercise options are sent. No article text, personal preferences, drafts or code. Your key is cleared on submit."
              submit={(value) => {
                const project = compose(a, value, articles)
                if (!project)
                  return 'That plan is invalid or already exists. Try another announcement.'
                try {
                  changed(storeIdea(loadCache(), a, value))
                  setSaved(project.name + ' added to Projects on this device.')
                  return ''
                } catch {
                  return 'Browser storage is unavailable. Your other plans are still available.'
                }
              }}
            />
          </>
        ) : (
          <p>No recent eligible announcements.</p>
        ))}
      <p role="status">{saved}</p>
    </details>
  )
}
