import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { question, levels } from '../src/curriculum.ts'
import { state, day } from '../src/progress.ts'

const dir = 'validation/studio'
mkdirSync(dir, { recursive: true })
const server = await preview({ preview: { port: 4227, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const base = 'http://127.0.0.1:4227/#'
const scans = []
const median = '(a+b+c-min(a,b,c)-max(a,b,c))'
const answers = [
  median + ' + 2',
  median + ' * 1000',
  'max(a,b,c) - ' + median,
  '2 * (max(a,b,c) - ' + median + ')',
]
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: 940 },
      colorScheme: width === 390 ? 'dark' : 'light',
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
      hasTouch: width === 390,
    })
    p.setDefaultTimeout(12000)
    const errors = []
    p.on('pageerror', (err) => errors.push(err.message))
    const log = () => p.evaluate(() => JSON.parse(localStorage.getItem('eyes.study.v1')).log)
    const go = async (hash) => {
      await p.goto(base + hash)
    }
    const button = (name) => p.getByRole('button', { name, exact: true }).first()
    async function inspect(name) {
      await p.waitForTimeout(350)
      if (!(await p.evaluate(() => !!window.axe)))
        await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      const scan = await p.evaluate(async () => {
        const data = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
          },
        })
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          problems: data.violations.map((v) => [v.id, v.nodes[0].html]),
        }
      })
      scans.push({ name, width, ...scan })
      if (scan.overflow || scan.problems.length) console.log(name, width, scan)
      await p.screenshot({ path: dir + '/' + name + width + '.png', fullPage: true })
    }
    const form = p.locator('form.check')
    async function answer(id, l, k, value, assisted = false) {
      const attempts = await log(),
        variant = attempts.filter((a) => a.concept === id && a.kind === k && a.level === l).length
      if (k === 5)
        await form
          .locator('textarea')
          .first()
          .fill('return ' + value)
      else {
        const q = question(id, l, k, variant)
        assert.equal(await form.locator('h2').textContent(), q.prompt)
        if (k === 4) {
          await form.locator('[type=radio]').nth(q.answer).check()
          await form.locator('textarea').fill(q.explanation)
        } else await form.locator('[type=number]').fill(String(value ?? q.answer))
      }
      await form.locator('select').selectOption('1')
      if (!assisted) await form.locator('[type=checkbox]').check()
      await form.locator('.action').click()
      await p.locator('.feedback').waitFor()
      const latest = (await log()).at(-1)
      assert.equal(latest.assisted, assisted)
      assert.equal(latest.correct, value !== -1)
    }
    const next = () => p.locator('.feedback button.action').click()
    await go('Setup')
    await p.locator('.survey select').first().selectOption('1')
    await p.locator('.survey select').nth(1).selectOption('1')
    await p.locator('.survey select').last().selectOption('5')
    await button('Save preferences →').click()
    await p.locator('.desk').waitFor()
    await go('Briefing')
    await button('5 min').waitFor()
    assert.equal(await button('5 min').getAttribute('aria-pressed'), 'true')
    await button('Start session').click()
    await answer(2, 0, 0, -1)
    await next()
    await p.reload()
    await go('Briefing')
    await button('Resume session').click()
    await answer(2, 0, 0)
    await p.getByText('Session recap →').click()
    await p.locator('.wrapup').waitFor()
    await inspect('recap')
    await go('Study|2|0')
    for (let i = 1; i <= 4; i++) {
      await answer(2, 0, i)
      await next()
    }
    await answer(2, 0, 5, 'max(a,b,c)-min(a,b,c)')
    await p.getByText('First independent solution').waitFor()
    await inspect('first')
    await go('Study|3|0')
    await p.getByText('Show a worked example', { exact: false }).click()
    await inspect('example')
    await answer(3, 0, 0, undefined, true)
    assert.equal(state(await log(), 3).score, 0)
    await next()
    for (let l = 0; l < 4; l++) {
      if (l) await go('Study|3|' + l)
      await p.locator('[aria-current=step]').filter({ hasText: levels[l] }).waitFor()
      for (let k = 0; k < 5; k++) {
        if (k === 2) {
          await answer(2, 0, (l + 2) % 5)
          await next()
        }
        await answer(3, l, k)
        await next()
      }
      if (l === 3) await inspect('transfer')
      await answer(3, l, 5, answers[l])
      assert.equal(state(await log(), 3).passed, l + 1)
    }
    await button('Keep code in my library').click()
    await p.reload()
    await go('Saved')
    await p.locator('.library summary').filter({ hasText: 'Median of three · Advanced' }).click()
    assert.equal(await p.locator('.library pre').innerText(), 'return ' + answers[3])
    const file = p.waitForEvent('download')
    await p.getByText('Download code & tests').click()
    const content = readFileSync(await (await file).path(), 'utf8')
    assert.ok(content.includes(answers[3]) && content.includes('assert '))
    writeFileSync(dir + '/transfer-' + width + '.py', content)
    await p.clock.setFixedTime(new Date(Date.now() + day * 2))
    await go('Study|3|review')
    await answer(3, 3, 0)
    await p.getByText('First delayed recall').waitFor()
    await inspect('recall')
    assert.equal(state(await log(), 3).recalls.length, 1)
    await go('Briefing')
    await button('Following').click()
    await p.locator('.feed .follow-source').first().click()
    await button('For you').click()
    await p.locator('.lead .save').click()
    await button('Saved stories').click()
    await p.locator('.story').first().waitFor()
    await button('For you').click()
    await p.getByText('Explore project').first().click()
    await p
      .getByText(/Make it yours/)
      .first()
      .click()
    await p.getByText('Start my draft').click()
    for (const [step, items] of [
      ['Scope', ['problem', 'audience', 'angle']],
      ['Project brief', ['scope', 'constraint', 'tech', 'difference']],
      ['Attribution', ['name', 'check']],
    ]) {
      for (const key of items)
        await p
          .locator('#' + key)
          .fill(key === 'name' ? 'Timing notebook' : 'Check one local fixture')
      await p.getByText(step + ' →').click()
    }
    assert.ok(await button('Mark project complete').isDisabled())
    await p.getByLabel(/I built my version/).check()
    await button('Mark project complete').click()
    await go('Saved')
    await p.getByText('✦ Completed project').waitFor()
    await inspect('library')
    await go('Interests')
    await p.getByLabel('Weekly goal').selectOption('3')
    await p.getByLabel('Animate progress').uncheck()
    await p.getByLabel('Show a quiet').check()
    assert.equal(await p.getByLabel('Play a soft').isChecked(), false)
    await p.reload()
    await p.locator('body.still').waitFor()
    await inspect('settings')
    assert.deepEqual(errors, [])
    console.log(
      width,
      'guest session, reload, Python worked example, 4 independent stages, saved code, delayed review, controls and project completion passed',
    )
    await p.close()
  }
  assert.ok(scans.every((s) => !s.overflow && !s.problems.length))
} finally {
  writeFileSync(dir + '/checks.json', JSON.stringify(scans, null, 2))
  await browser.close()
  server.httpServer.close()
}
