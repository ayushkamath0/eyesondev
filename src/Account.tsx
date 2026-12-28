import { useEffect, useState, useRef } from 'react'
import { combine, connect, login, provider, type Session, type Snapshot, type Row } from './sync'
const config = provider(import.meta.env.VITE_STUDY_ORIGIN, import.meta.env.VITE_STUDY_KEY)
const available = config && location.protocol !== 'file:'
let callback = config && available ? connect(config).catch(() => null) : undefined
export function useAccount(snapshot: Snapshot, install: (data: Snapshot) => void) {
  const [session, set] = useState<Session>()
  const [base, remember] = useState<Row>()
  const [pending, hold] = useState(false)
  const [message, tell] = useState('')
  const [confirm, ask] = useState(false)
  const [conflict, offer] = useState<Row>()
  const [epoch, change] = useState(0)
  const signed = !!base
  const dirty = base && JSON.stringify(snapshot) !== JSON.stringify(base.data)
  const alive = useRef(true)
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot
  const guest = useRef<Snapshot | null>(null)
  useEffect(() => {
    callback?.then((s) => {
      callback = undefined
      if (s) {
        set(s)
        tell('Choose whether to bring guest progress into your account.')
      } else if (s === null) tell('Could not complete sign-in. Guest progress is unchanged.')
    })
  }, [])
  function exit(msg: string) {
    alive.current = false
    if (guest.current) install(guest.current)
    set(undefined)
    remember(undefined)
    offer(undefined)
    ask(false)
    hold(false)
    tell(msg)
    location.hash = 'Learn'
    change((e) => e + 1)
  }
  useEffect(() => {
    if (!session) return
    const warning = setTimeout(
      () => tell('Session ending soon. Sync before it expires.'),
      Math.max(0, session.lifetime - 300000),
    )
    const t = setTimeout(() => {
      exit('Session expired. Sign in again to load synced work.')
    }, session.lifetime)
    return () => {
      clearTimeout(warning)
      clearTimeout(t)
    }
  }, [session])
  useEffect(() => {
    if (!dirty) return
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  function apply(row: Row, data = row.data) {
    remember(row)
    install(data)
    offer(undefined)
    change((e) => e + 1)
    location.hash = 'Learn'
  }
  async function run(fn: () => Promise<void>) {
    hold(true)
    tell('')
    try {
      await fn()
    } catch {
      if (alive.current)
        tell('Request failed. Check your connection or session. No local changes discarded.')
    } finally {
      if (alive.current) hold(false)
    }
  }
  async function open(merge: boolean) {
    if (!session) return
    const row = await session.read()
    if (!alive.current) return
    guest.current = snapshotRef.current
    const next = merge
      ? row.revision
        ? combine(row.data, guest.current)
        : guest.current
      : row.data
    apply(row, next)
  }
  async function sync() {
    if (!session || !base) return
    const latest = await session.read()
    if (!alive.current) return
    if (latest.revision !== base.revision) {
      if (dirty || JSON.stringify(snapshotRef.current) !== JSON.stringify(base.data)) {
        offer(latest)
        tell(
          'Another device saved changes. No overwrite. Combine both copies or keep working here.',
        )
        return
      }
      apply(latest)
      tell('Latest progress loaded.')
      return
    }
    if (!dirty && base.revision) {
      tell('Up to date.')
      return
    }
    const saved = await session.write(snapshot, base.revision)
    if (alive.current) {
      remember({ ...saved, data: snapshot })
      tell('Progress synced.')
    }
  }
  const controls = session ? (
    <>
      <button
        disabled={pending}
        onClick={() => {
          if (!dirty || window.confirm('Sign out and discard unsynced changes?'))
            void run(async () => {
              try {
                await session.logout()
                exit('Signed out. Guest progress restored.')
              } catch {
                exit('Local session cleared. Remote sign-out could not be confirmed.')
              }
            })
        }}
      >
        Sign out
      </button>
      <button disabled={pending} onClick={() => ask(!confirm)}>
        {confirm ? 'Cancel deletion' : 'Delete account'}
      </button>
      {confirm && (
        <>
          <strong>
            This permanently deletes this learning account and synced work. Guest data remains.
          </strong>
          <button
            disabled={pending}
            onClick={() =>
              run(async () => {
                await session.erase()
                exit('Account deleted. Guest data remains on this device.')
              })
            }
          >
            Confirm permanent deletion
          </button>
        </>
      )}
    </>
  ) : null
  const bar = session ? (
    <section className="sync-bar" aria-label="Account">
      <strong>{session.name}</strong>
      {!base ? (
        <>
          <span>
            Merge includes preferences, saved items, draft text and attempt history. Account
            preferences and conflicting drafts take priority. Guest originals stay on this device.
          </span>
          <button disabled={pending} onClick={() => run(() => open(false))}>
            Open account only
          </button>
          <button disabled={pending} onClick={() => run(() => open(true))}>
            Merge guest progress
          </button>
        </>
      ) : (
        <>
          <span>
            {dirty ? 'Unsynced changes' : 'Account session'} · Sync before closing. One hour
            maximum.
          </span>
          <button disabled={pending} onClick={() => run(sync)}>
            Sync now
          </button>
          {conflict && (
            <>
              <span>
                Account drafts and settings win conflicts. Download a private copy before combining.
              </span>
              <button
                onClick={() => {
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(snapshot)], { type: 'application/json' }),
                  )
                  a.download = 'unsynced-study.json'
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                }}
              >
                Download my changes
              </button>
              <button onClick={() => apply(conflict, combine(conflict.data, snapshot))}>
                Combine with account
              </button>
            </>
          )}
        </>
      )}
      {controls}
      <span role="status">{message}</span>
    </section>
  ) : message ? (
    <p role="status">{message}</p>
  ) : null
  const panel = (
    <section>
      <h2>{session ? 'Cross-device sync' : 'Study as a guest'}</h2>
      <p>
        {session
          ? 'Sync manually before switching devices. Signing out or reloading clears the account session. Sandbox code and AI keys never sync.'
          : 'Guest work stays in this browser. Optional sync covers the original survey, saved projects, workshop text and numeric checks. Interview records and studio options stay local to a guest or account session. Leave secrets out of drafts.'}
      </p>
      {!session &&
        (available && config ? (
          <button className="link" onClick={() => run(() => login(config))}>
            Sign in with GitHub via Supabase ↗
          </button>
        ) : (
          <p>
            Account sync is not configured here. Every path works offline in the portable edition.
          </p>
        ))}
    </section>
  )
  return { signed, bar, panel, epoch }
}
