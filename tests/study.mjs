import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { question, concepts } from '../src/curriculum.ts'
import { state, day } from '../src/progress.ts'
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const server = await preview({ preview: { host: '127.0.0.1', port: 4216, strictPort: true } })
const report = []
const base = 'http://127.0.0.1:4216/#'
mkdirSync('validation/adaptive', { recursive: true })
try {
  for (const w of [1440, 390, 320, 768]) {
    const p = await browser.newPage({
      viewport: { width: w, height: w === 1440 ? 960 : 844 },
      hasTouch: w <= 390,
      reducedMotion: 'reduce',
      colorScheme: w === 320 || w === 768 ? 'dark' : 'light',
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(14000)
    const click = async (name) => p.getByRole('button', { name }).first().click()
    async function check(view) {
      await p.waitForTimeout(90)
      const result = await p.evaluate(async () => {
        const a = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          violations: a.violations.map((v) => [v.id, v.nodes[0].html]),
        }
      })
      report.push({ w, view, ...result })
      await p.screenshot({ path: 'validation/adaptive/' + view + '-' + w + '.png', fullPage: true })
      if (result.overflow || result.violations.length) console.log(view, w, result)
    }
    await p.goto(base + 'Learn')
    await p.locator('.desk').waitFor()
    await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    await check('desk')
    await p.locator('a[href="#Setup"]').first().focus()
    await p.keyboard.press('Enter')
    await p.locator('.survey select').first().waitFor()
    await p.getByLabel('Experience').selectOption(w === 390 ? 'Just starting' : 'Working developer')
    await p.locator('.survey select').first().selectOption('1')
    await p.locator('.survey select').nth(1).selectOption('1')
    await check('setup')
    await click(/Save preferences/)
    await p.locator('.desk h2').getByText('Range and extremes').waitFor()
    await click(/Start diagnostic/)
    await p.locator('.check').waitFor()
    await check('lesson')
    const attempt = async (answer, own = true) => {
      const form = p.locator('form.check')
      if (typeof answer === 'string') await form.locator('textarea').first().fill(answer)
      else if (await form.locator('[type=radio]').count())
        await form.locator('[type=radio]').nth(answer).check()
      else await form.locator('input[type=number]').fill(String(answer))
      if ((await form.locator('textarea[required]').count()) && typeof answer !== 'string')
        await form
          .locator('textarea')
          .fill('The distance between the endpoints is independent of input order.')
      await form.locator('select').selectOption('2')
      if (own) await form.locator('input[type=checkbox]').check()
      await form.locator('.action').click()
      await p.locator('.feedback,form.check [role=alert]').waitFor()
      if (await p.locator('form.check [role=alert]').count())
        throw Error(await p.locator('form.check [role=alert]').innerText())
    }
    if (w === 390 || w === 1440) {
      await attempt(-1)
      await check('feedback')
      await click(/Another example/)
      await click(/Show a worked/)
      await attempt(question(2, 0, 0, 1).answer, false)
      await click(/Another example/)
      const log = () => p.evaluate(() => JSON.parse(localStorage.getItem('eyes.study.v1')).log)
      for (let i = 0; i < 5; i++) {
        const st = state(await log(), 2)
        const q = question(2, 0, st.next, st.history.filter((a) => a.kind === st.next).length)
        await attempt(q.answer)
        await click(/Continue/)
      }
      await p.locator('textarea').first().waitFor()
      await check('code')
      await attempt('return max(a,b,c) - min(a,b,c)')
      await p.getByText('Beginner demonstrated', { exact: true }).waitFor()
      assert.equal(state(await log(), 2).passed, 1)
      await p.reload()
      await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      await p.locator('.check').waitFor()
      assert.equal(state(await log(), 2).passed, 1)
      await p.goto(base + 'Study|3|0')
      for (let k = 0; k < 2; k++) {
        await attempt(question(3, 0, k, 0).answer)
        await click(/Continue/)
      }
      await p.getByText(/Earlier concept/).waitFor()
      await attempt(question(2, 0, 2, 1).answer)
      await click(/Continue/)
      await p.clock.setFixedTime(new Date(Date.now() + 2 * day))
      await p.goto(base + 'Learn')
      await p.getByText('Review queue').waitFor()
      await check('review')
      await click(/Recall this concept/)
      await attempt(-1)
      await click(/Another example/)
      await attempt(question(2, 0, 1, 1).answer)
      assert.equal(state(await log(), 2).revisit, false)
    }
    await p.goto(base + 'Method')
    await p.locator('.survey h1').waitFor()
    await check('method')
    assert.deepEqual(errors, [])
    await p.close()
    console.log('Guest and keyboard checks passed', w)
  }
  assert.ok(report.every((r) => !r.overflow && !r.violations.length))
} finally {
  writeFileSync('validation/adaptive/scans.json', JSON.stringify(report, null, 2))
  await browser.close()
  server.httpServer.close()
}
