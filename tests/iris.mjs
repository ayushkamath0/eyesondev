import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { experiments, model } from '../src/models.ts'

const dir = 'validation/iris'
mkdirSync(dir, { recursive: true })
const server = await preview({ preview: { port: 4234, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const base = 'http://127.0.0.1:4234/'
const log = []
try {
  for (const width of [1440, 390, 320]) {
    const mobile = width < 600
    const p = await browser.newPage({
      viewport: { width, height: mobile ? 810 : 960 },
      colorScheme: width === 390 ? 'dark' : 'light',
      hasTouch: mobile,
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    })
    const hit = async (loc) => (mobile ? loc.tap() : loc.click())
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.clock.setFixedTime(new Date('2026-12-28T00:00:00Z'))
    await p.goto(base)
    await p.locator('.ritual').waitFor()
    async function scan(name) {
      if (!(await p.evaluate(() => !!window.axe)))
        await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      const res = await p.evaluate(async () => {
        const a = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
        return {
          issues: a.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
          over: document.documentElement.scrollWidth - innerWidth,
          manual: a.incomplete.map((v) => v.id),
        }
      })
      log.push({ width, name, ...res })
      if (res.issues.length || res.over) console.log(name, width, res)
    }
    const read = () => p.evaluate(() => localStorage.getItem('eyes.study.v1'))
    await hit(p.locator('.nav').getByText('Learn'))
    await hit(p.getByText('Skip for now'))
    await hit(p.locator('.nav').getByText('Today'))
    await p.locator('.ritual .bubble').waitFor()
    const initial = await read()
    const bubble = p.locator('.ritual .bubble')
    const anim = () =>
      p.locator('.ritual .trail .iris').evaluate((el) => el.getAnimations({ subtree: true }).length)
    if (mobile) assert.equal(await anim(), 0)
    else {
      await p.locator('.iris.awake').first().waitFor()
      assert.ok((await anim()) > 0)
      await p.evaluate(() => {document.body.style.paddingBottom='120vh';scrollTo(0,document.body.scrollHeight)})
      await p.waitForFunction(
        () => !document.querySelector('.ritual .trail .iris').classList.contains('awake'),
      )
      await p.evaluate(() => scrollTo(0, 0))
    }
    await hit(p.getByRole('button', { name: '20 min' }))
    await p.locator('.ritual .trail .thoughtful').waitFor()
    await hit(p.getByRole('button', { name: '10 min' }))
    if (!mobile) {
      await bubble.focus()
      await p.keyboard.press('Enter')
    } else await hit(bubble)
    const modal = p.getByRole('dialog')
    await modal.waitFor()
    assert.equal(await modal.locator('input').count(), 0)
    await hit(modal.locator('.options button').first())
    await modal.locator('.iris.encouraging').waitFor()
    await scan('prediction miss')
    await hit(modal.getByText('Try again'))
    await hit(modal.locator('.options button').nth(1))
    await modal.locator('.iris.excited').waitFor()
    const slider = modal.getByRole('slider')
    await slider.focus()
    await p.keyboard.press('ArrowRight')
    assert.match(await modal.locator('output').innerText(), /4\.5 s/)
    await scan('adjusted share')
    assert.equal(await read(), initial)
    await p.keyboard.press('Escape')
    await modal.waitFor({ state: 'hidden' })
    if (!mobile) assert.ok(await bubble.evaluate((el) => el.matches(':focus')))
    await hit(p.locator('.nav').getByText('Discover'))
    await hit(p.locator('.lead .peek'))
    assert.equal(await p.locator('.lead .peek').getAttribute('aria-expanded'), 'true')
    await scan('story context')
    await hit(p.locator('.lead .save'))
    await hit(p.getByText('Library (1)'))
    await p.locator('.story').first().waitFor()
    await hit(p.locator('.nav').getByText('Learn'))
    const steps = p.locator('.climb')
    await steps.waitFor()
    const stacked = await steps.evaluate((el) => {
      const lesson = el.previousElementSibling.getBoundingClientRect()
      return el.getBoundingClientRect().top >= lesson.bottom
    })
    assert.equal(stacked, mobile)
    const advanced = steps.locator('a').last()
    await advanced.focus()
    await p.keyboard.press('Enter')
    await p.locator('form.check').waitFor()
    assert.match(await p.locator('.note').first().innerText(), /Exploration/)
    for (const [i, demo] of experiments.entries()) {
      await p.goto(base + '#Study|' + i + '|0')
      const form = p.locator('form.check')
      await form.waitFor()
      assert.equal(await form.locator('.play-model').count(), 0)
      await hit(form.getByText(/Show a worked example/))
      await hit(form.getByText('Change the inputs'))
      const input = form.getByRole('slider')
      await input.focus()
      for (const [key, n] of [
        ['Home', demo.min],
        ['End', demo.max],
      ]) {
        await p.keyboard.press(key)
        const txt = await form.locator('output').innerText()
        assert.ok(txt.includes('= ' + model(i, n).value + ' '), txt)
      }
      if (i === 3) await scan('assisted model')
    }
    assert.equal(await read(), initial)
    await p.route('**/edition.json', (r) => r.fulfill({ status: 503, body: 'offline' }))
    await p.goto(base + '#Briefing')
    await p.reload()
    await p.locator('.status .confused').waitFor()
    await scan('fallback')
    await p.unroute('**/edition.json')
    await hit(p.getByText('Retry refresh'))
    await p.locator('.ritual').waitFor()
    await p.locator('.status .confused').waitFor({ state: 'detached' })
    assert.equal(await read(), initial)
    assert.deepEqual(errors, [])
    console.log(
      width,
      'motion, prediction, model, disclosure, saved, six assisted explorations and recovery passed',
    )
    await p.close()
  }
  assert.ok(log.every((r) => r.over === 0 && !r.issues.length))
  console.log(log.length, 'interaction accessibility checks passed')
} finally {
  writeFileSync(dir + '/interactions.json', JSON.stringify(log, null, 2))
  await browser.close()
  await server.close()
}
