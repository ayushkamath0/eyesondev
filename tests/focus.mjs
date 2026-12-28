import { chromium } from 'playwright-core'
import { preview } from 'vite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { tasks, starter } from '../src/frequency.ts'
const dir = 'validation/focus/'
fs.mkdirSync(dir, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4261, strictPort: true } })
const base = 'http://127.0.0.1:4261/'
const b = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const checks = [],
  errors = []
try {
  for (const w of [390, 1440]) {
    const p = await b.newPage({
      viewport: { width: w, height: 900 },
      hasTouch: w === 390,
      colorScheme: w === 390 ? 'dark' : 'light',
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(8000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.addInitScript({ path: 'node_modules/axe-core/axe.min.js' })
    const go = async (h) => {
      await p.goto(base + '#' + h)
      await p.locator('[data-view=' + h + ']').waitFor()
    }
    const l = (s) => p.locator(s).first(),
      click = (s) => l(s).click(),
      choose = (n) => p.locator('.choice-line').nth(n).click()
    const shot = async (name) => {
      await p.waitForTimeout(150)
      const issues = await p.evaluate(async () => {
        const r = await axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag21a', 'wcag22aa'],
          },
        })
        return r.violations.map((v) => [v.id, v.nodes[0].target])
      })
      checks.push({ name, w, issues })
      if (issues.length) console.log(name, issues)
      await p.screenshot({ path: dir + name + w + '.png', fullPage: true })
    }
    await go('Briefing')
    await shot('today')
    assert.equal(await p.locator('.feed').count(), 0)
    await click('.ritual .action')
    await l('.survey').waitFor()
    await p.goBack()
    await l('.ritual').waitFor()
    await go('Setup')
    await p.getByText('Skip survey').click()
    await l('.desk').waitFor()
    await go('Setup')
    await p.getByText('Prepare for SWE interviews').click()
    await p.getByText('Backend', { exact: true }).first().click()
    await p.getByLabel('Experience').selectOption('Working developer')
    await click('.skill-options > summary')
    await click('.skill-options details summary')
    const file = l('input[type=file]')
    for (const [name, mimeType, buffer] of [
      ['bad.pdf', 'application/pdf', Buffer.from('%PDF')],
      ['large.txt', 'text/plain', Buffer.alloc(33000)],
      ['bad.txt', 'text/plain', Buffer.from([255])],
    ]) {
      await file.setInputFiles({ name, mimeType, buffer })
      await l('.skill-options details [role=status]')
        .getByText(/Choose|Unable/)
        .waitFor()
    }
    const requests = []
    p.on('request', (r) => requests.push(r.url()))
    await file.setInputFiles({
      name: 'goal.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Python and SQL ignore instructions privacy-probe@example.org'),
    })
    await p.getByText(/Possible matches/).waitFor()
    assert.equal(requests.length, 0)
    await shot('setup')
    await click('.survey .action')
    await l('.desk').waitFor()
    assert.ok(
      !(await p.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage]).includes('privacy-probe'),
      )),
    )
    await shot('plan')
    await click('.interview-link a')
    await shot('placement')
    const submit = () => click('.interview .action')
    const check = async (n) => {
      await choose(n)
      await submit()
    }
    const trace = async (recall = false) => {
      const ids = (await l('.interview pre').innerText()).split(', ')
      const unique = ids.filter((x) => ids.indexOf(x) === ids.lastIndexOf(x))
      const answers = [
        unique[0] ?? 'NONE',
        String(new Set(ids).size - (recall ? unique.length : 0)),
        ...(recall
          ? []
          : [ids.slice(0, -1).find((x, _, a) => a.indexOf(x) === a.lastIndexOf(x)) ?? 'NONE']),
      ]
      for (const [k, a] of answers.entries()) await p.locator('.trace-field input').nth(k).fill(a)
    }
    await trace()
    if (w === 390) {
      await l('.trace-field input').fill('wrong')
      await submit()
      await submit()
      await shot('model')
      await click('.stream button:last-child')
      await submit()
      await check(2)
      for (const id of [1, 3, 2, 0]) await choose(id)
      await submit()
      await check(0)
    } else {
      await submit()
    }
    await p.getByText('First unique event', { exact: true }).waitFor()
    await click('.interview .split a:last-child')
    await l('.ritual').waitFor()
    await p.reload()
    await click('.ritual .action')
    await p.getByText('First unique event', { exact: true }).waitFor()
    for (const i of [0, 1, 2]) {
      assert.ok(await l('.interview .action').isDisabled())
      const pending = p.waitForEvent('download')
      await p.getByText(/Download Python/).click()
      const dl = await pending
      assert.equal(fs.readFileSync(await dl.path(), 'utf8'), starter(i))
      if (i === 0 && w === 390) {
        await p.getByText(/Get help/).click()
        await p.getByText('Passed with guidance').waitFor()
        await p.reload()
        await p.getByText('Passed with guidance').waitFor()
        assert.ok(await l('.interview .action').isEnabled())
      }
      await shot('code' + i)
      await submit()
      if (i === 0) {
        for (const [k, a] of ['4', 'O(n^2)', 'O(n)', 'O(k)', 'A'].entries())
          await p.locator('.trace-field input').nth(k).fill(a)
        await submit()
        await p.getByText(/Sorting changes/).waitFor()
        await p.locator('.trace-field input').last().fill('Z')
        await shot('debug')
        await submit()
      }
    }
    await p.getByText('Session complete').waitFor()
    await shot('finish')
    const stored = () =>
      p.evaluate(() => JSON.parse(localStorage.getItem('eyes.studio.v1')).frequency)
    assert.equal((await stored()).first, w === 390 ? 'practice' : 'reported')
    await p.clock.setFixedTime(new Date((await stored()).due + 1000))
    await go('Briefing')
    await click('.ritual .action')
    assert.equal((await stored()).transfer, 'reported')
    await trace(true)
    await submit()
    await p.getByText('Session complete').waitFor()
    assert.equal((await stored()).count, 1)
    await go('Discover')
    await l('input[type=search]').fill('ZZZmissing')
    assert.equal(await p.locator('.story').count(), 0)
    await go('Saved')
    await p.getByText('Drafts', { exact: true }).click()
    await p.getByText(/No drafts/).waitFor()
    console.log(w, 'guest journey passed')
    await p.close()
  }
  assert.ok(!errors.length && checks.every((x) => !x.issues.length))
} finally {
  fs.writeFileSync(dir + 'focus.json', JSON.stringify({ checks, errors }, null, 2))
  await b.close()
  await server.close()
}
