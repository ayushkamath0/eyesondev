import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdirSync } from 'node:fs'
mkdirSync('validation', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4195, strictPort: true } })
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 930 }, reducedMotion: 'reduce' })
    p.setDefaultTimeout(5500)
    await p.goto('http://127.0.0.1:4195/#Discover')
    await p.getByText('Explore project').first().click()
    await p.getByText(/Make it yours/).click()
    await p.getByText('Start my draft').click()
    await p.getByText('Scope →').click()
    await p.getByRole('alert').waitFor()
    await p.locator('#problem').fill('A club loses track of changes')
    await p.reload()
    await p.getByRole('button', { name: 'Library', exact: true }).first().click()
    await p.getByText(/Resume ·/).click()
    assert.equal(await p.locator('#problem').inputValue(), 'A club loses track of changes')
    await p.locator('#audience').fill('Student maintainers')
    await p.locator('#angle').fill('Reduce manual release review')
    await p.getByText('Scope →').click()
    for (const [id, text] of Object.entries({
      scope: 'Check a release',
      constraint: 'One weekend',
      tech: 'Python for files',
      difference: 'Focus on the club releases',
    }))
      await p.locator('#' + id).fill(text)
    await p.getByText('Project brief →').click()
    await p.locator('#name').fill('Club release report')
    await p.locator('#check').fill('Identify three lost rows')
    await p.evaluate(() => window.scrollTo(0, 0))
    await p.getByText(/I reviewed both/).click()
    await p.screenshot({ path: 'validation/workshop-' + width + '.png' })
    await p.getByText('Attribution →').click()
    await p.locator('.build-evidence summary').click()
    await p.getByLabel('Runnable tests', { exact: true }).check()
    await p.getByLabel(/I built my version/).check()
    await p.getByText('Mark project complete', { exact: true }).click()
    await p.getByText('Reopen project', { exact: true }).waitFor()
    await p.reload()
    await p.locator('.build-evidence summary').click()
    assert.equal(await p.getByLabel('Runnable tests', { exact: true }).isChecked(), true)
    await p.getByText('Previous', { exact: true }).click()
    await p.locator('#milestones').fill('Audit the fixture')
    await p.getByText(/I reviewed both/).click()
    await p.getByText('Previous', { exact: true }).click()
    await p.locator('#constraint').fill('No network')
    await p.getByText('Project brief →').click()
    await p.getByText(/Check milestones and success tests/).waitFor()
    assert.equal(await p.locator('#milestones').inputValue(), 'Audit the fixture')
    await p.screenshot({ path: 'validation/scope-' + width + '.png', fullPage: true })
    await p.getByText(/I reviewed both/).click()
    await p.getByText('Attribution →').click()
    await p.locator('.build-evidence summary').click()
    assert.equal(await p.getByLabel('Runnable tests', { exact: true }).isChecked(), false)
    await p.getByText('Mark project complete', { exact: true }).waitFor()
    await p.getByLabel('README', { exact: true }).check()
    await p.screenshot({ path: 'validation/evidence-' + width + '.png', fullPage: true })
    const next = p.waitForEvent('download')
    await p.getByText(/Export Markdown/).click()
    const content = readFileSync(await (await next).path(), 'utf8')
    assert.ok(
      content.includes('Identify three lost rows') &&
        content.includes('https://') &&
        content.includes('My decisions') &&
        content.includes('README · Self-reported') &&
        content.includes('No network'),
    )
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
    await p.close()
    console.log(width, 'workshop save, resume and export OK')
  }
} finally {
  await browser.close()
  await server.close()
}
