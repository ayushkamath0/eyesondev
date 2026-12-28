import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import snapshot from '../baseline.json' with { type: 'json' }

const server = await preview({ preview: { host: '127.0.0.1', port: 4188, strictPort: true } })
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(11000)
  const edition = structuredClone(snapshot)
  for (const source of edition.sources) source.checked = source.success = new Date().toISOString()
  let mode = 'valid'
  await page.route('**/edition.json', async (route) => {
    if (mode === 'slow') {
      await new Promise((r) => setTimeout(r, 8500))
      return route.abort().catch(() => {})
    }
    if (mode === 'offline') return route.abort()
    return route.fulfill({ json: edition })
  })
  await page.goto('http://127.0.0.1:4188/#Discover')
  await page.locator('.feature').waitFor()
  assert.equal(await page.getByText(/Bundled snapshot/).count(), 0)
  await page.getByText('Explore project', { exact: false }).first().click()
  // Hash navigation can finish after click() resolves. Wait for the detail view.
  const title = await page.locator('.reading h1').innerText()
  await page.locator('.reading .save').click()
  await page.locator('.reading [aria-label^="Unsave"]').waitFor()
  const article = edition.articles.find((a) => a.project?.name === title)
  assert.ok(article)
  delete article.project
  await page.goto('http://127.0.0.1:4188/#Saved')
  await page.reload()
  await page.locator('.projectrow h2 button').click()
  assert.equal(await page.locator('.reading h1').innerText(), title)
  await page.getByText(/Saved snapshot/).waitFor()
  await page.getByText('Implementation steps').waitFor()
  await page.locator('.reading .save').click()
  await page.getByRole('button', { name: 'Library', exact: true }).first().click()
  await page.locator('.empty').waitFor()
  await page.getByRole('button', {name: 'Sources & credits', exact: true}).click()
  await page.getByText('Last check succeeded').first().waitFor()
  edition.sources[0].success = '2020-01-01T00:00:00Z'
  await page.goto('http://127.0.0.1:4188/#Discover')
  await page.reload()
  await page.getByText(/Stale data/).waitFor()
  await page.getByRole('button',{name:'AI & ML',exact:true}).click()
  assert.equal(await page.getByLabel('Filter category').inputValue(),'AI & ML')
  await page.getByLabel('Filter publisher').selectOption('Hugging Face')
  assert.ok(await page.locator('.story').count())
  assert.ok((await page.locator('.story .author b').allTextContents()).every(v=>v==='Hugging Face'))
  await page.getByLabel('Filter category').selectOption('Web & Backend')
  assert.equal(await page.getByLabel('Filter publisher').inputValue(), 'All publishers')
  await page.getByLabel('Filter publisher').selectOption('React')
  await page.locator('.story .author b').filter({hasText:'React'}).first().waitFor()
  edition.sources[0].failed = true
  await page.reload()
  await page
    .getByText(/Partial sources/)
    .first()
    .waitFor()
  for (mode of ['invalid', 'offline', 'slow']) {
    edition.articles[0].url = 'javascript:void(0)'
    await page.reload()
    await page
      .getByText(/Bundled snapshot/)
      .first()
      .waitFor()
    console.log(mode, 'fallback passed')
  }
} finally {
  await browser.close()
  await server.close()
}
