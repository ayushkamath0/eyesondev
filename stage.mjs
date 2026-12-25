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
const security = {
  'Content-Security-Policy':
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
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
assert.ok(edition.sources.length === 3 && edition.articles.length > 0 && edition.articles.length <= 180)
const hosts = { Rust: 'blog.rust-lang.org', Go: 'go.dev', Kubernetes: 'kubernetes.io' }
assert.ok(edition.articles.some((a) => a.project))
assert.ok(Buffer.byteLength(JSON.stringify(edition)) < 512000)
for (const [name, host] of Object.entries(hosts)) {
  const state = edition.sources.find((s) => s.name === name)
  assert.ok(state?.success && new URL(state.feed).origin === 'https://' + host)
  assert.ok(edition.articles.some((a) => a.source === name))
}
for (const item of edition.articles) {
  const url = new URL(item.url)
  assert.equal(url.origin, 'https://' + hosts[item.source])
  assert.ok(!url.username && !url.password)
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
