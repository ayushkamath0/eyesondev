import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { lessons } from '../src/lessons.ts'
mkdirSync('validation', { recursive: true })
const root =
  execFileSync(process.execPath, ['stage.mjs'], { encoding: 'utf8' }).trim() + '/.vercel/output'
const read = (name) => readFileSync(name, 'utf8')
const headers = JSON.parse(read(root + '/config.json')).routes[0].headers
const server = createServer((req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url
  if (!/^\/(assets\/index-[\w-]+\.(js|css)|index.html|edition.json)$/.test(path)) {
    res.writeHead(404)
    res.end()
    return
  }
  const type = {
    html: 'text/html',
    css: 'text/css',
    js: 'text/javascript',
    json: 'application/json',
  }[path.split('.').pop()]
  res.writeHead(200, { ...headers, 'content-type': type + ';charset=utf-8' })
  res.end(read(root + '/static' + path))
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const base = 'http://127.0.0.1:' + server.address().port
async function exercise(p, c, i, rich) {
  await p.locator('.journey').nth(i).click()
  await p.getByText('Explore project').first().click()
  await p
    .getByText(/^Make it yours/)
    .first()
    .click()
  await p.getByText('Open sandbox', { exact: false }).click()
  const edit = p.locator('#code')
  const run = () => p.getByText(/Run tests/).click()
  await edit.waitFor()
  assert.equal(await edit.inputValue(), c.starter)
  if (rich) {
    await p.locator('.tutor summary').click()
    await p.getByText('Ask a guiding question').click()
    assert.ok(await p.getByRole('button', { name: 'Next hint' }).isDisabled())
  }
  await run()
  await p.waitForFunction(
    () => document.querySelector('.lab .label[role=status]').textContent !== 'Ready to run',
  )
  console.log(await p.locator('.lab .label[role=status]').textContent())
  assert.match(await p.locator('.lab .label[role=status]').textContent(), /[0-3] \/ 4 passed/)
  if (rich) {
    await p.getByRole('button', { name: 'Next hint' }).click()
    await p.evaluate(() => window.scrollTo(0, 0))
    await p.screenshot({
      path: 'validation/lab-' + p.viewportSize().width + '.png',
      fullPage: true,
    })

    await p.getByRole('button', { name: 'Next hint' }).click()
    await p.getByRole('button', { name: 'Next hint' }).click()
    assert.ok(!(await p.locator('.tutor').innerText()).includes(c.solution))
    await p.getByText('Show full solution and explanation').click()
    assert.ok((await p.locator('.tutor').innerText()).includes(c.why))
    await edit.fill('while (true) {\ntotal = total + 1;\n}\nreturn total;')
    await run()
    await p.getByText(/Step limit reached/).waitFor()
    await edit.fill('return fetch(1);')
    await run()
    await p.getByText(/Only the listed/).waitFor()
    await p.getByText('Reset editor').click()
    assert.equal(await edit.inputValue(), c.starter)
  }
  await edit.fill(c.solution)
  await run()
  await p.getByText('4 / 4 passed').waitFor()
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), p.viewportSize().width)
  if (rich) {
    await p.getByText('Save code').click()
    await p.reload()
    assert.equal(await edit.inputValue(), c.solution)
    const dl = p.waitForEvent('download')
    await p
      .locator('.tools')
      .getByText(/Download/)
      .click()
    assert.ok(read(await (await dl).path()).includes('function pages'))
  }
  await p.getByRole('button', { name: 'Projects', exact: true }).click()
}
try {
  for (const [name, engine] of Object.entries(
    process.env.ALL_ENGINES
      ? { chrome: chromium, msedge: chromium, firefox, webkit }
      : { chrome: chromium },
  )) {
    const b = await engine.launch(
      process.platform === 'win32' && engine === chromium ? { channel: name } : {},
    )
    try {
      for (const width of [1440, 390]) {
        const p = await b.newPage({ viewport: { width, height: 900 }, hasTouch: width < 500 })
        p.setDefaultTimeout(6000)
        p.on('pageerror', (e) => console.log('ERROR', e.message.slice(0, 150)))
        const requests = []
        p.on('request', (r) => {
          if (r.url().startsWith('https:')) requests.push(r.url())
        })
        await p.goto(base + '/#Projects')
        for (let i = 0; i < lessons.length; i++)
          await exercise(p, lessons[i], i, name === 'chrome' && i === 0)
        assert.deepEqual(requests, [])
        console.log(name, width, '3 journeys, 12 solution cases OK')
        await p.close()
      }
      if (name === 'chrome') {
        const p = await b.newPage()
        p.setDefaultTimeout(5500)
        await p.context().setOffline(true)
        await p.goto(pathToFileURL('EyesOnDev.html').href + '#Projects')
        await exercise(p, lessons[1], 1, false)
        console.log('offline file worker OK')
      }
    } finally {
      await b.close()
    }
  }
} finally {
  server.close()
}
