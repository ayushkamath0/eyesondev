import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { lessons } from '../src/lessons.ts'
import { readFileSync } from 'node:fs'

const server = await preview({ preview: { host: '127.0.0.1', port: 4197, strictPort: true } })
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const base = 'http://127.0.0.1:4197/'
let requests = 0
async function open(width = 390) {
  const p = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(8000)
  await p.route('https://**', (r) => {
    requests++
    return r.abort()
  })
  return p
}
async function tutor(p, c) {
  await p.goto(base + '#Lab|' + encodeURIComponent(c.url) + '|Projects')
  await p.locator('.tutor summary').click()
  await p.getByText('Ask a guiding question').click()
  const next = p.getByRole('button', { name: 'Next hint' })
  assert.ok(await next.isDisabled())
  await p.getByText(/Run tests/).click()
  await p.getByText(/\/ 4 passed/).waitFor()
}
try {
  for (const width of [1440, 390]) {
    for (const c of lessons) {
      const p = await open(width)
      await tutor(p, c)
      const limits = p.getByText('Supported syntax and limits')
      await limits.click()
      await p.getByText(/20,000 steps/).waitFor()
      if (c.language === 'TypeScript') await p.getByText(/no type checking/).waitFor()
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
      await limits.click()
      for (let i = 0; i < 4; i++) {
        await p.locator('.tutor [aria-live]').getByText(c.hints[i], { exact: true }).waitFor()
        assert.equal((await p.locator('.tutor').innerText()).includes(c.solution), false)
        if (i < 3) await p.getByRole('button', { name: 'Next hint' }).click()
      }
      await p.getByText('Show full solution and explanation').click()
      assert.ok((await p.locator('.tutor').innerText()).includes(c.solution))
      await p.locator('.tutor').getByText(c.why).waitFor()
      assert.equal(await p.locator('.ai-request').count(), 0)
      await p.close()
    }
    console.log(width, 'all five hint levels across three lessons passed')
  }
  assert.equal(requests, 0)
  for (const status of [401, 429]) {
    const p = await open()
    await tutor(p, lessons[0])
    let calls = 0
    await p.route('https://api.groq.com/**', (r) => {
      calls++
      const data = JSON.parse(r.request().postDataJSON().messages[1].content)
      assert.equal(data.code, undefined)
      return r.fulfill({ status, json: { error: { message: 'Do not display provider details' } } })
    })
    await p.getByLabel(/Enable optional AI/).check()
    const field = p.getByLabel('One-use Groq key')
    await field.fill('mock-sentinel')
    await p.getByText('Request coaching').click()
    await p
      .locator('.tutor')
      .getByText(/AI is unavailable/)
      .waitFor()
    assert.equal(await field.inputValue(), '')
    assert.equal(
      await p.evaluate(() =>
        [localStorage, sessionStorage].some((s) => JSON.stringify(s).includes('mock-sentinel')),
      ),
      false,
    )
    assert.equal(await p.getByText('Do not display provider details').count(), 0)
    await p.getByLabel(/Enable optional AI/).uncheck()
    await p.getByRole('button', { name: 'Next hint' }).click()
    await p.getByText('Concept', { exact: true }).waitFor()
    await p.locator('#code').fill(lessons[0].solution)
    await p.getByText(/Run tests/).click()
    await p.getByText('4 / 4 passed').waitFor()
    assert.equal(calls, 1)
    console.log(
      'Mock HTTP',
      status,
      'one request, field cleared, no key storage, local recovery OK',
    )
    await p.close()
  }
  const p = await open()
  await p.goto(base + '#Workshop|' + encodeURIComponent(lessons[1].url) + '|Projects')
  await p.getByText('Start my draft').click()
  const values = {
    problem: 'Slow trials distort reports',
    audience: 'Club mentors',
    angle: 'Compare lab laptops',
    scope: 'Three local runs',
    constraint: 'No student identifiers',
    tech: 'Python with builtins',
    difference: 'Compare the same task across laptops',
    name: 'Timing notes',
    milestones: 'Collect three timings\nSort the observations\nReport the middle',
    goals: 'Understand outliers',
    check: 'Report 2 for 1 2 90',
  }
  const fill = async (keys) => {
    for (const key of keys) await p.locator('#' + key).fill(values[key])
  }
  await fill(['problem', 'audience', 'angle'])
  await p.getByText('Scope →').click()
  await fill(['scope', 'constraint', 'tech', 'difference'])
  await p.getByText('Project brief →').click()
  await fill(['name', 'milestones', 'goals', 'check'])
  await p.getByText('Previous').click()
  values.constraint = 'Offline fixtures only'
  await fill(['constraint'])
  await p.getByText('Project brief →').click()
  await p.reload()
  assert.equal(await p.locator('#milestones').inputValue(), values.milestones)
  await p.getByText('Attribution →').click()
  const output = p.waitForEvent('download')
  await p.getByText(/Export Markdown/).click()
  const text = readFileSync(await (await output).path(), 'utf8')
  for (const v of Object.values(values))
    for (const line of v.split('\n')) assert.ok(text.includes(line))
  assert.ok(
    text.includes(lessons[1].url) &&
      text.includes('EyesOnDev suggestion') &&
      !text.includes('No student identifiers'),
  )
  assert.equal(requests, 0)
  console.log('No-key refinement, revision, reload, source and Markdown checks passed')
} finally {
  await browser.close()
  await server.close()
}
