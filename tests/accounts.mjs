// Entire OAuth and REST boundary intercepted in disposable browser contexts.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const origin = 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co'
const local = 'http://127.0.0.1:4217/'
mkdirSync('.local', { recursive: true })
const outDir = mkdtempSync('.local/account-test-')
await build({
  build: { outDir },
  define: {
    'import.meta.env.VITE_STUDY_ORIGIN': JSON.stringify(origin),
    'import.meta.env.VITE_STUDY_KEY': JSON.stringify('sb_publishable_fixture_only_preview'),
  },
})
const server = await preview({
  build: { outDir },
  preview: { host: '127.0.0.1', port: 4217, strictPort: true },
})
const b = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const rows = new Map()
let deleted = false,
  logout = false
async function device(user) {
  const p = await b.newPage()
  p.setDefaultTimeout(30000)
  let challenge
  await p.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname
    if (url.origin + '/' === local) return route.continue()
    if (url.origin !== origin) return route.abort()
    const headers = {
      'Access-Control-Allow-Origin': new URL(local).origin,
      'Access-Control-Allow-Headers': 'authorization,apikey,content-type,prefer',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    }
    const send = (json) => route.fulfill({ headers, json })
    if (req.method() === 'OPTIONS') return send({})
    if (path.endsWith('/authorize')) {
      challenge = url.searchParams.get('code_challenge')
      assert.equal(url.searchParams.get('provider'), 'github')
      return route.fulfill({ status: 302, headers: { location: local + '?code=fixture' } })
    }
    if (path.endsWith('/token')) {
      assert.equal(
        createHash('sha256').update(req.postDataJSON().code_verifier).digest('base64url'),
        challenge,
      )
      return send({ access_token: 'session-' + user, expires_in: 3600, user: { id: user } })
    }
    assert.equal(req.headers().authorization, 'Bearer session-' + user)
    if (path.endsWith('/user')) return send({ id: user })
    if (path.endsWith('/logout')) {
      logout = true
      return send({})
    }
    if (path.endsWith('/erase_study_account')) {
      deleted = true
      rows.delete(user)
      return send({})
    }
    assert.ok(path.endsWith('/study_profiles'))
    const old = rows.get(user)
    if (req.method() === 'GET') return send(old ? [old] : [])
    const body = req.postDataJSON()
    assert.ok(!JSON.stringify(body).includes('session-' + user))
    if (old) assert.equal(url.searchParams.get('revision'), 'eq.' + old.revision)
    rows.set(user, body)
    return send([body])
  })
  const click = (name) => p.getByRole('button', { name }).first().click()
  await p.goto(local + '#Learn')
  await p.locator('.desk').waitFor()
  return {
    p,
    click,
    async open(merge = false) {
      await click(/Sign in with/)
      await click(merge ? /Merge guest/ : /Open account/)
      await p.getByText(/Sync before closing/).waitFor()
      assert.equal(
        await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]).includes('session-')),
        false,
      )
    },
  }
}
try {
  const a = await device('one')
  await a.click(/Skip for now/)
  await a.open(true)
  await a.click(/Sync now/)
  await a.p.getByText(/Progress synced/).waitFor()
  assert.equal(rows.get('one').data.progress.skipped, true)
  const other = await device('two')
  await other.open()
  assert.equal(await other.p.getByText('Skip for now').count(), 1)
  const second = await device('one')
  await second.open()
  assert.equal(await second.p.getByText('Skip for now').count(), 0)
  for (const d of [a, second]) {
    await d.p.goto(local + '#Setup')
    await d.p
      .locator('.survey select')
      .first()
      .selectOption(d === a ? '2' : '1')
    await d.click(/Save preferences/)
  }
  await a.click(/Sync now/)
  await a.p.getByText(/Progress synced/).waitFor()
  await second.click(/Sync now/)
  await second.p.getByText(/Another device/).waitFor()
  assert.equal(rows.get('one').data.progress.survey.track, 2)
  await second.click(/Combine with account/)
  await second.p.getByText('Removed items', { exact: true }).first().waitFor()
  await second.click(/Sign out/)
  await second.p.getByText(/Guest progress restored/).waitFor()
  assert.ok(logout)
  assert.equal(await second.p.getByText('Skip for now').count(), 1)
  await a.click(/Delete account/)
  await a.click(/Confirm permanent/)
  await a.p.getByText(/Account deleted/).waitFor()
  assert.ok(deleted && !rows.has('one'))
  console.log(
    'Intercepted PKCE, explicit merge, isolated guest restore, two users, two devices, stale sync, sign-out and deletion passed',
  )
} finally {
  await b.close()
  server.httpServer.close()
}
