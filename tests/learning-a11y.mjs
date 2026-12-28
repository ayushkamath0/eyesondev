import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('validation', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4196, strictPort: true } })
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const report = []
try {
  for (const [width, colorScheme] of [
    [1440, 'light'],
    [390, 'light'],
    [320, 'dark'],
    [768, 'dark'],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 950 },
      colorScheme,
      reducedMotion: 'reduce',
    })
    // Match the bundled edition so the 45-day discovery window is deterministic.
    await p.clock.setFixedTime(new Date('2026-12-28T00:00:00Z'))
    p.setDefaultTimeout(6000)
    await p.goto('http://127.0.0.1:4196/#Projects')
    await p.locator('.journey').first().waitFor()
    await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    async function check(page) {
      await p.waitForTimeout(100)
      const data = await p.evaluate(async () => {
        const scan = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          violations: scan.violations.map((v) => [
            v.id,
            v.nodes[0].target,
            v.nodes[0].failureSummary,
          ]),
          review: scan.incomplete.map((v) => v.id),
        }
      })
      if (data.overflow || data.violations.length)
        console.log(width, page, data.overflow, JSON.stringify(data.violations).slice(0, 350))
      report.push({ width, page, ...data })
    }
    await check('projects')
    if (width === 1440 || width === 390)
      await p.screenshot({ path: 'validation/discovery-' + width + '.png' })
    await p.locator('.assist summary').click()
    await p.getByLabel('Enable AI').check()
    await check('discovery')
    await p.locator('.journey').first().focus()
    await p.keyboard.press('Enter')
    await p.getByText('Explore project').first().click()
    await p
      .getByText(/^Make it yours/)
      .first()
      .click()
    await p.getByText('Start my draft').click()
    await check('workshop')
    await p.getByText(/Open sandbox/).click()
    await p.locator('#code').focus()
    await p.keyboard.press('Tab')
    assert.match(await p.evaluate(() => document.activeElement.textContent), /Run tests/)
    await p.keyboard.press('Enter')
    await p.getByText(/2 \/ 4 passed/).waitFor()
    await p.locator('.tutor summary').click()
    await p.getByText('Ask a guiding question').click()
    await p.getByLabel('Enable optional AI').check()
    await check('lab-tutor')
    await p.close()
  }
  assert.ok(report.every((r) => !r.overflow && !r.violations.length))
  console.log(report.length, 'checks passed')
} finally {
  writeFileSync('validation/learning-a11y.json', JSON.stringify(report, null, 2))
  await browser.close()
  await server.close()
}
