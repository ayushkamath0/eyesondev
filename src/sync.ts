import { restore, type Draft } from './drafts.ts'
import { validStory } from './edition.ts'
import type { Story, Preferences } from './rank.ts'
import { validateProgress, type Progress, empty } from './progress.ts'
export type Reader = {
  prefs: Preferences
  dark: boolean
  saved: { story: Story; project: boolean }[]
}
export type Snapshot = { reader: Reader; work: Draft[]; progress: Progress }
export type Row = { data: Snapshot; revision: number }
export type Provider = { origin: string; key: string }
export function provider(origin?: string, key?: string): Provider | undefined {
  if (
    origin &&
    /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin) &&
    key &&
    /^sb_publishable_[\w-]{12,150}$/.test(key)
  )
    return { origin, key }
}
export function validate(data: Snapshot) {
  const { reader: r, work, progress } = data
  if (
    !r ||
    typeof r.dark !== 'boolean' ||
    !['Beginner', 'Intermediate', 'Advanced'].includes(r.prefs?.level) ||
    !Array.isArray(r.prefs.topics) ||
    !r.prefs.topics.every((x) => typeof x === 'string') ||
    !Array.isArray(r.saved) ||
    !r.saved.every(
      (v) =>
        validStory(v?.story) && typeof v.project === 'boolean' && (!v.project || v.story.project),
    ) ||
    !Array.isArray(work) ||
    restore(JSON.stringify(work)).length !== work.length ||
    !validateProgress(progress)
  )
    throw Error('Unrecognized progress. No changes applied.')
  return data
}
const distinct = <T>(list: T[], id: (t: T) => string) => {
  const seen = new Set<string>()
  return list.filter((t) => {
    const key = id(t)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
export function combine(account: Snapshot, guest: Snapshot): Snapshot {
  const { reader, work, progress } = account
  return {
    reader: {
      ...reader,
      prefs: {
        ...reader.prefs,
        topics: [...new Set([...reader.prefs.topics, ...guest.reader.prefs.topics])],
      },
      saved: distinct(
        [...reader.saved, ...guest.reader.saved],
        (v) => v.story.url + '|' + v.project,
      ),
    },
    work: distinct([...work, ...guest.work], (d) => d.story.url),
    progress: {
      ...progress,
      survey: progress.survey ?? guest.progress.survey,
      log: distinct([...progress.log, ...guest.progress.log], (a) => a.id).sort(
        (a, b) => a.at - b.at,
      ),
    },
  }
}
export function fresh(): Snapshot {
  return {
    reader: { prefs: { level: 'Intermediate', topics: [] }, saved: [], dark: false },
    work: [],
    progress: empty(),
  }
}
const pending = 'eyes.oauth.pkce'
function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
export async function login(config: Provider) {
  const verifier = encode(crypto.getRandomValues(new Uint8Array(40)))
  const challenge = encode(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
  )
  sessionStorage.setItem(pending, JSON.stringify({ verifier, at: Date.now() }))
  const query = new URLSearchParams({
    provider: 'github',
    redirect_to: location.origin + '/',
    code_challenge: challenge,
    code_challenge_method: 's256',
  })
  location.assign(config.origin + '/auth/v1/authorize?' + query)
}
export async function connect(config: Provider) {
  const url = new URL(location.href)
  const code = url.searchParams.get('code')
  if (!code && !url.searchParams.has('error') && !/^#(access_token|error)=/.test(url.hash)) return
  history.replaceState(null, '', '/#Learn')
  const attempt = sessionStorage.getItem(pending)
  sessionStorage.removeItem(pending)
  const { verifier, at } = JSON.parse(attempt || '{}')
  if (!code || !verifier || !(Date.now() - at < 600000)) throw Error('Restart sign-in.')
  let token = ''
  async function request(path: string, method = 'GET', body?: object) {
    const response = await fetch(config.origin + path, {
      method,
      headers: {
        apikey: config.key,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(path.includes('study_profiles') && body ? { Prefer: 'return=representation' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw Error('Account request failed.')
    return response
  }
  const auth = await (
    await request('/auth/v1/token?grant_type=pkce', 'POST', {
      auth_code: code,
      code_verifier: verifier,
    })
  ).json()
  if (typeof auth.access_token !== 'string' || !auth.access_token || !(auth.expires_in > 0))
    throw Error('No session')
  token = auth.access_token
  const user = await (await request('/auth/v1/user')).json()
  if (!user.id || user.id !== auth.user?.id) throw Error('Identity mismatch')
  const path = '/rest/v1/study_profiles?select=data,revision'
  const parse = (row: Row) => {
    if (!Number.isSafeInteger(row?.revision) || row.revision < 1)
      throw Error('Another device updated this account.')
    return { revision: row.revision, data: validate(row.data) }
  }
  return {
    name: String(user.user_metadata?.user_name || user.id),
    lifetime: Math.min(auth.expires_in, 3600) * 1000,
    async read(): Promise<Row> {
      const rows = await (await request(path)).json()
      if (!Array.isArray(rows) || rows.length > 1) throw Error('Invalid profile')
      return rows.length ? parse(rows[0]) : { revision: 0, data: fresh() }
    },
    async write(data: Snapshot, rev: number) {
      const rows = await (
        await request(path + (rev ? '&revision=eq.' + rev : ''), rev ? 'PATCH' : 'POST', {
          revision: rev + 1,
          data: validate(data),
        })
      ).json()
      return parse(rows[0])
    },
    async erase() {
      await request('/rest/v1/rpc/erase_study_account', 'POST', {})
      token = ''
    },
    async logout() {
      try {
        await request('/auth/v1/logout?scope=local', 'POST')
      } finally {
        token = ''
      }
    },
  }
}
export type Session = NonNullable<Awaited<ReturnType<typeof connect>>>
