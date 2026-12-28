import fs from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const dir = 'validation/focus/'
import { preview } from 'vite'
fs.mkdirSync(dir, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4263, strictPort: true } })
const b = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const base = 'http://127.0.0.1:4263/'
try {
  for (const width of [1440, 390]) {
    const p = await b.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    p.setDefaultTimeout(6000)
    const go = async (h) => {
      await p.goto(base + '#' + h)
      await p.locator('[data-view=' + h.split('|')[0] + ']').waitFor()
    }
    const l = (s) => p.locator(s).first()
    await go('Briefing')
    await l('.ritual .action').focus()
    await p.keyboard.press('Enter')
    await p.getByText('Skip survey').click()
    await go('Briefing')
    await l('.ritual .action').click()
    await p.getByText(/Show a worked/).click()
    await p.getByText('Pause', { exact: true }).click()
    await p.reload()
    await p.getByText('Resume session').click()
    await p.getByText('Assisted practice', { exact: true }).waitFor()
    await l('form.check input[type=number]').fill('1')
    await l('form.check select').selectOption('1')
    await l('form.check .action').click()
    await l('.feedback').waitFor()
    await p.getByText('Done for today').first().click()
    await go('Setup')
    for (const n of [0, 1]) await p.locator('.survey select').nth(n).selectOption('1')
    await l('.survey .action').click()
    await l('.desk').waitFor()
    await go('Briefing')
    const updated = await l('.ritual').innerText()
    assert.match(updated, /Python/)
    assert.doesNotMatch(updated, /Resume session/)
    await p.screenshot({ path: dir + 'edited' + width + '.png' })
    await go('Interview')
    const ids = (await l('.interview pre').innerText()).split(', ')
    await l('.trace-field input').focus()
    for (const a of [
      ids.find((x) => ids.indexOf(x) === ids.lastIndexOf(x)) ?? 'NONE',
      String(new Set(ids).size),
      ids.slice(0, -1).find((x, _, a) => a.indexOf(x) === a.lastIndexOf(x)) ?? 'NONE',
    ]) {
      await p.keyboard.type(a)
      await p.keyboard.press('Tab')
    }
    await p.keyboard.press('Tab')
    await p.keyboard.press('Enter')
    await p.getByText('First unique event', { exact: true }).waitFor()
    fs.writeFileSync(dir + 'tree' + width + '.txt', await l('main').ariaSnapshot())
    await p.getByText(/Get help/).click()
    for (let k = 0; k < 3; k++) await p.getByText('Next hint').click()
    assert.equal(await p.getByText(/def first_unique/).count(), 0)
    await p.getByText('Show complete solution').click()
    await p.getByText(/def first_unique/).waitFor()
    await p.reload()
    await p.getByText('Passed with guidance').waitFor()
    console.log(width, 'paused assistance, closed goal edit, keyboard, hint gate passed')
    await p.close()
  }
} finally {
  await b.close()
  await server.close()
}
