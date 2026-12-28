import {mkdirSync} from 'node:fs'
mkdirSync('validation',{recursive:true})
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
const server = await preview({ preview: { host: '127.0.0.1', port: 4179, strictPort: true } })
const base = 'http://127.0.0.1:4179'
const report = { trials: [], checks: [], errors: [], sizes: {} }
for (const f of [...readdirSync('dist/assets').map((f) => 'assets/' + f), 'edition.json']) {
  const bytes = readFileSync('dist/' + f)
  report.sizes[f] = { bytes: bytes.length, gzip: gzipSync(bytes).length }
}
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking'],
  })
  report.browser = browser.version()
  async function page(width) {
    const p = await browser.newPage({
      viewport: { width, height: width < 600 ? 844 : 980 },
      colorScheme: 'light',
    })
    p.on('pageerror', (e) => report.errors.push(String(e)))
    await p.addInitScript(() => {
      window.paints = []
      new PerformanceObserver((list) =>
        window.paints.push(...list.getEntries().map((e) => e.startTime)),
      ).observe({ type: 'largest-contentful-paint', buffered: true })
    })
    return p
  }
  for (const width of [1440, 390]) {
    for (let i = 0; i < 5; i++) {
      let p = await page(width)
      await p.goto(base+'#Discover')
      await p.locator('.feature').waitFor({ timeout: 5000 })
      await p.waitForTimeout(500)
      report.trials.push({
        width,
        ...(await p.evaluate(() => ({
          fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
          lcp: window.paints.at(-1),
          loaded: performance.getEntriesByType('navigation')[0].loadEventEnd,
          transferred: performance
            .getEntriesByType('resource')
            .reduce(
              (n, r) => n + r.transferSize,
              performance.getEntriesByType('navigation')[0].transferSize,
            ),
        }))),
      })
      await p.close()
    }
    const p = await page(width)
    p.setDefaultTimeout(4000)
    const click = async (name) => p.getByRole('button', { name, exact: true }).first().click()
    const check = async (name, shot = false) => {
      await p.waitForTimeout(130)
      await p.evaluate(() => window.scrollTo(0, 0))
      if (shot)
        await p.screenshot({
          path: 'validation/' + name + '-' + width + '.png',
          fullPage: name === 'project',
        })
      if (!(await p.evaluate(() => !!window.axe)))
        await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      const data = await p.evaluate(async () => {
        const result = await window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        })
        return {
          version: window.axe.version,
          overflow: document.documentElement.scrollWidth - innerWidth,
          passes: result.passes.length,
          review: result.incomplete.map((x) => x.id),
          violations: result.violations.map((v) => [
            v.id,
            v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
          ]),
        }
      })
      report.checks.push({ width, name, ...data })
      if (data.violations.length || data.overflow)
        console.log(name, width, data.overflow, JSON.stringify(data.violations).slice(0, 450))
    }
    await p.goto(base+'#Discover')
    await p.locator('.feature').waitFor()
    await check('briefing', true)
    await p.locator('.lead .save').click()
    await click('Explore project')
    await p.getByText('Done when').waitFor()
    await check('project', true)
    await p.locator('.reading .save').click()
    await p.reload()
    await click('Library (2)')
    await check('saved')
    assert.equal(await p.locator('article').count(), 2)
    await click('Discover')
    await click('Why this?')
    await p.locator('.note summary').click()
    await check('why')
    await click('Discover')
    await click('Latest')
    await p.getByLabel('Filter publisher').selectOption('Kubernetes')
    await p.getByRole('button', { name: /Show more/ }).click()
    assert.equal(await p.locator('.story').count(), 20)
    const headlines = await p.locator('.story h2 button').allTextContents()
    const expected = JSON.parse(readFileSync('dist/edition.json'))
      .articles.filter((a) => a.source === 'Kubernetes')
      .sort(
        (a, b) => Date.parse(b.published) - Date.parse(a.published) || a.url.localeCompare(b.url, 'en'),
      )
      .slice(0, 20)
      .map((a) => a.headline || a.title)
    assert.deepEqual(headlines, expected)
    await check('latest')
    await click('Settings')
    await check('interests')
    for (const topic of ['Rust', 'APIs', 'Testing', 'Backend', 'Go'])
      await p.locator('.topic').filter({ hasText: new RegExp('^. ' + topic + '$') }).click()
    await p.locator('#level').selectOption('Beginner')
    await click('Update briefing')
    await p.locator('.lead .label').filter({ hasText: 'Go Blog' }).waitFor()
    await click('Switch theme')
    await p.reload()
    await p.locator('body.dark .lead .label').filter({ hasText: 'Go Blog' }).waitFor()
    await check('dark', true)
    await click('Build')
    await check('projects')
    await click('Sources & credits')
    await check('sources')
    await click('Library (2)')
    await p.locator('.story .save').click()
    await p.locator('.projectrow .save').click()
    await p.locator('.empty').waitFor()
    await p.close()
  }
  const offline = await page(320)
  await offline.context().setOffline(true)
  await offline.goto(pathToFileURL('EyesOnDev.html').href+'#Discover')
  await offline.locator('.lead').waitFor({ timeout: 4000 })
  await offline.keyboard.press('Tab')
  assert.equal(await offline.evaluate(() => document.activeElement.textContent), 'Skip to content')
  await offline.keyboard.press('Enter')
  assert.equal(await offline.evaluate(() => document.activeElement.tagName), 'MAIN')
  assert.equal(await offline.evaluate(() => document.documentElement.scrollWidth), 320)
  report.offline = true
  assert.equal(report.checks.length, 18)
  assert.deepEqual(report.errors, [])
  assert.ok(report.checks.every((c) => !c.overflow && !c.violations.length))
  console.log('Browser flows passed')
} finally {
  writeFileSync('validation/browser.json', JSON.stringify(report, null, 2))
  await browser?.close()
  await server.close()
}
