import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4194, strictPort: true } })
const b = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'chrome' } : {}) })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 850 } })
  // Match the bundled edition so the 45-day discovery window is deterministic.
  await p.clock.setFixedTime(new Date('2026-12-28T00:00:00Z'))
  p.setDefaultTimeout(4500)
  let requests = 0,
    quota = true
  await p.route('https://api.groq.com/**', (r) => {
    requests++
    return r.fulfill({
      status: quota ? 429 : 200,
      json: {
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                deliverable: 'diff report',
                language: 'Python',
                edge: 'ordering',
              }),
            },
          },
        ],
      },
    })
  })
  await p.goto('http://127.0.0.1:4194/#Projects')
  await p.locator('.assist summary').click()
  assert.equal(requests, 0)
  await p.getByLabel('Enable AI').check()
  const select = p.locator('.assist select')
  const before = await select.inputValue()
  for (const flag of [true, false]) {
    quota = flag
    await p.locator('input[type=password]').fill('mock-sentinel')
    await p.getByText('Generate one idea').click()
    await p.getByText(flag ? /AI is unavailable/ : /added to Projects/).waitFor()
    assert.equal(await p.locator('input[type=password]').inputValue(), '')
  }
  assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage).includes('mock-sentinel'))))
  await p.reload()
  await p
    .getByText(/AI suggestion ·/)
    .first()
    .waitFor({ state: 'attached' })
  assert.equal(requests, 2)
  await p.locator('.assist summary').click()
  await p.getByLabel('Enable AI').check()
  assert.notEqual(await select.inputValue(), before)
  await p.unrouteAll()
  const bodies = []
  await p.route('https://api.groq.com/**', (r) => {
    const payload = JSON.parse(r.request().postDataJSON().messages[1].content)
    bodies.push(payload)
    return r.fulfill({
      json: {
        choices: [
          {
            finish_reason: 'stop',
            message: { content: JSON.stringify({ focus: 'first failing case', method: 'trace' }) },
          },
        ],
      },
    })
  })
  await p.locator('.journey').first().click()
  await p.getByText('Explore project').first().click()
  await p
    .getByText(/^Make it yours/)
    .first()
    .click()
  await p.getByText(/Open sandbox/).click()
  await p.locator('.tutor summary').click()
  await p.getByText('Ask a guiding question').click()
  await p.getByLabel(/Enable optional/).check()
  const consent = p.getByLabel(/I reviewed/)
  await p.locator('input[type=password]').fill('mock-sentinel')
  await p.getByText('Request coaching').click()
  await p.getByText(/intermediate value represent/).waitFor()
  assert.equal(bodies[0].code, undefined)
  await consent.check()
  await p.locator('input[type=password]').fill('mock-sentinel')
  await p.getByText('Request coaching').click()
  await p.waitForFunction(
    () => !document.querySelectorAll('.tutor input[type=checkbox]')[1].checked,
  )
  assert.equal(bodies[1].code, await p.locator('#code').inputValue())
  assert.ok(!JSON.stringify(bodies).includes('mock-sentinel'))
  await p.locator('#code').fill('return process.env')
  assert.equal(await consent.count(), 0)
  await p.getByText(/outside the sharing allowlist/).waitFor()
  console.log('Tutor default redaction, explicit consent, reset and unsafe context OK')
  console.log('disabled, 429, consent, mock generation, credentials, cache OK')
} finally {
  await b.close()
  await server.close()
}
