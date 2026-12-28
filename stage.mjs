import { createHash } from 'node:crypto'
import { validEdition } from './src/edition.ts'
import { names } from './src/publishers.ts'
// Create a clean Vercel Build Output API folder using only public assets.
import {
  readFileSync,
  mkdirSync,
  mkdtempSync,
  copyFileSync,
  writeFileSync,
  readdirSync,
  lstatSync,
} from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

mkdirSync('.local', { recursive: true })
const folder = mkdtempSync('.local/stage-')
const output = join(folder, '.vercel', 'output')
const root = join(output, 'static')
mkdirSync(join(root, 'assets'), { recursive: true })
const bootstrap = readFileSync(new URL('./src/frame.js', import.meta.url), 'utf8').replace(
  /\r\n/g,
  '\n',
)
const hash = createHash('sha256').update(bootstrap).digest('base64')
const study = process.env.VITE_STUDY_ORIGIN
if (study) assert.match(study, /^https:\/\/[a-z0-9]{20}\.supabase\.co$/)
const security = {
  'Content-Security-Policy': `default-src 'self'; script-src 'self' 'sha256-${hash}'; frame-src 'self'; worker-src blob:; font-src 'self' data:; img-src 'self' data:; connect-src 'self' https://api.groq.com${study ? ' ' + study : ''}; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}
writeFileSync(
  join(output, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '/(.*)', headers: security, continue: true },
        {
          src: '/edition.json',
          headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
          continue: true,
        },
        { handle: 'filesystem' },
      ],
    },
    null,
    2,
  ),
)
const html = readFileSync('dist/index.html', 'utf8')
const files = ['edition.json', 'index.html', 'rust-license.txt', 'notices.txt']
for (const asset of readdirSync('dist/assets')) {
  assert.match(asset, /^index-[a-zA-Z0-9_-]+\.(css|js)$/)
  assert.ok(html.includes('/assets/' + asset))
  files.push('assets/' + asset)
}
const edition = JSON.parse(readFileSync('dist/edition.json', 'utf8'))
assert.ok(validEdition(edition))
assert.equal(edition.sources.length, names.length)
assert.ok(Buffer.byteLength(JSON.stringify(edition)) < 512000)
// A first-run outage has no articles to carry forward. Keep its status visible.
for (const state of edition.sources) {
  const hasRows = edition.articles.some((a) => a.source === state.name)
  assert.ok(state.failed || (state.checked && state.success && hasRows))
  assert.ok(!hasRows || state.success)
}
for (const file of files) {
  const src = join('dist', file)
  assert.ok(lstatSync(src).isFile())
  assert.doesNotMatch(
    readFileSync(src, 'utf8'),
    /postgres(ql)?:\/\/|DATABASE_URL|VERCEL_TOKEN|-----BEGIN PRIVATE KEY-----|github_pat_|ghp_[A-Za-z0-9]{30}|[A-Z]:[\\/]+Users[\\/]|[\w.+-]+@[\w.-]+\.[a-z]{2,}/,
  )
  copyFileSync(src, join(root, file))
}
console.log(folder)
