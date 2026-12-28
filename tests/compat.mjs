import { chromium, firefox, webkit } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('validation', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4187, strictPort: true } })
const runs = []
try {
  for (const [name, engine] of Object.entries({ chrome: chromium, msedge: chromium, firefox, webkit })) {
    let b
    try {
      b = await engine.launch({ headless: true, ...(engine === chromium ? { channel: name } : {}) })
      for (const width of [1440, 390]) {
        const p = await b.newPage({ viewport: { width, height: 900 }, colorScheme: 'light' })
        p.setDefaultTimeout(6500)
        const errors = []
        p.on('pageerror', (e) => errors.push(e.message))
        const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
        const result = { name, width, version: b.version(), scans: [], errors }
        runs.push(result)
        async function check(view) {
          await p.waitForTimeout(200)
          if (!(await p.evaluate(() => !!window.axe)))
            await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
          const audit = await p.evaluate(async () => {
            const a = await window.axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag21a', 'wcag22aa'] },
            })
            return {
              overflow: document.documentElement.scrollWidth - innerWidth,
              violations: a.violations.map((v) => [v.id, v.nodes[0].target]),
              manual: a.incomplete.map((v) => v.id),
            }
          })
          result.scans.push({ view, ...audit })
        }
        await p.goto('http://127.0.0.1:4187/#Discover')
        await p.locator('.feature').waitFor()
        await p.keyboard.press('Tab')
        assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Skip to content')
        await p.keyboard.press('Enter')
        assert.equal(await p.evaluate(() => document.activeElement.tagName), 'MAIN')
        await check('briefing')
        if (name==='chrome' && process.env.EYES_REVIEW) await p.screenshot({path:'../evidence/eyes-'+width+'.png'})
        await click('Explore project')
        await p.getByText('Done when').waitFor()
        await p.locator('.reading .save').click()
        await check('project')
        await click('Library (1)')
        await p.locator('.projectrow').waitFor()
        await click('Switch theme')
        await click('Discover')
        await click('Latest')
        await p.getByLabel('Filter publisher').selectOption('Go')
        await check('latest-dark')
        await p.route('**/edition.json', (r) => r.fulfill({ status: 503, body: 'unavailable' }))
        await p.reload()
        await p.locator('body.dark .feature').waitFor()
        await click('Library (1)')
        await p.locator('.projectrow').waitFor()
        await check('saved-fallback')
        result.passed = !errors.length && result.scans.every((s) => !s.overflow && !s.violations.length)
        console.log(name, width, result.passed)
        await p.close()
      }
    } catch (e) {
      console.log(name, e.message.slice(0, 400))
      process.exitCode = 1
    } finally {
      await b?.close()
    }
  }
  assert.ok(runs.length === 8 && runs.every((r) => r.passed))
} finally {
  writeFileSync('validation/compat.json', JSON.stringify(runs, null, 2))
  await server.close()
}
