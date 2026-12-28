// Exercise rapid advancement via the rendered guest UI, including mixed checks.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { concepts, levels, question } from '../src/curriculum.ts'
import { state } from '../src/progress.ts'
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const server = await preview({ preview: { host: '127.0.0.1', port: 4219, strictPort: true } })
const base = 'http://127.0.0.1:4219/#Study|'
const m = '(a+b+c-min(a,b,c)-max(a,b,c))',
  r = '(max(a,b,c)-min(a,b,c))'
const bodies = [
  ['total/size', 'total/size-1', 'total/size/2', '(total-size)/size/2'],
  [
    'Math.ceil(total/size)+2',
    'Math.ceil(total/size)*size-total',
    'Math.ceil(total/(size-1))',
    'Math.ceil(total/(size-1))*(size-1)-total',
  ],
  [r, r + '*2', r + '/2', '2*' + r + '+2'],
  [m + '+2', m + '*1000', 'max(a,b,c)-' + m, '2*(max(a,b,c)-' + m + ')'],
  ['before-shared', '3*(before-shared)', 'before*2-shared', '2*before-shared'],
  [
    'before+after-2*shared+2',
    '2*(before+after-2*shared)',
    '2*before+after-3*shared',
    '2*before+3*after-4*shared',
  ],
]
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(10000)
  await p.goto(base + '1|3')
  await p.getByText(/Exploration only/).waitFor()
  const history = () => p.evaluate(() => JSON.parse(localStorage.getItem('eyes.study.v1')).log)
  for (const c of concepts) {
    for (let l = 0; l < 4; l++) {
      await p.goto(base + c.id + '|' + l)
      const form = p.locator('form.check')
      await p.locator('[aria-current=step]').filter({ hasText: levels[l] }).waitFor()
      for (let step = 0; step < 7; step++) {
        await form.waitFor()
        const label = await form.locator('.label').innerText()
        const mixed = /earlier concept/i.test(label)
        const active = mixed
          ? concepts.find((k) => label.toLowerCase().includes(k.name.toLowerCase()))
          : c
        assert.ok(active)
        const log = await history(),
          s = state(log, active.id),
          level = mixed ? s.passed - 1 : l
        const past = s.history.filter((a) => a.level === level)
        const k = mixed ? (past.filter((a) => a.mode === 'mix').length + 2) % 5 : s.next
        const v = past.filter((a) => a.kind === k).length
        if (k === 5) {
          await form
            .locator('textarea')
            .first()
            .fill('return ' + bodies[c.id][l])
        } else {
          const q = question(active.id, level, k, v)
          assert.equal(await form.locator('h2').textContent(), q.prompt)
          if (k === 4) {
            await form.locator('[type=radio]').nth(q.answer).check()
            await form.locator('textarea').fill(q.explanation)
          } else await form.locator('[type=number]').fill(String(q.answer))
        }
        await form.locator('select').selectOption('0')
        await form.locator('[type=checkbox]').check()
        await form.locator('.action').click()
        await p.locator('.feedback').waitFor()
        assert.equal((await history()).at(-1).correct, true)
        if (k === 5) break
        await p.locator('.feedback button.action').click()
      }
      assert.equal(state(await history(), c.id).passed, l + 1)
    }
    console.log(c.name, 'all four stages and builds passed')
  }
  const log = await history()
  console.log(
    log.length,
    'attempts including',
    log.filter((a) => a.mode === 'mix').length,
    'interleaved',
  )
} finally {
  await browser.close()
  server.httpServer.close()
}
