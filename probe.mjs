import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

export async function probe(origin, root = '.vercel/output/static') {
  const files = readdirSync(root, { recursive: true }).filter((f) => f !== 'assets')
  for (const file of files) {
    const path = file === 'index.html' ? '/' : '/' + file.replaceAll('\\', '/')
    if (process.env.VERCEL_CLI && process.env.VERCEL_TOKEN) {
      const result = spawnSync(
        process.env.VERCEL_CLI,
        [
          'curl',
          path,
          '--deployment',
          origin.toString(),
          '--yes',
          '--token',
          process.env.VERCEL_TOKEN,
          '--',
          '--fail',
          '--silent',
          '--show-error',
          '--max-time',
          '12',
        ],
        { timeout: 25000, maxBuffer: 1024 * 1024 },
      )
      assert.equal(result.status, 0, path + ' protected request failed')
      assert.ok(result.stdout.equals(readFileSync(join(root, file))), path + ' mismatched release')
      continue
    }
    const r = await fetch(new URL(path, origin), {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    assert.equal(r.status, 200, path)
    const data = Buffer.from(await r.arrayBuffer())
    assert.ok(data.equals(readFileSync(join(root, file))), path + ' mismatched release')
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = new URL(process.argv[2])
  assert.ok(url.protocol === 'https:' && url.hostname.endsWith('.vercel.app'))
  await probe(url)
}
