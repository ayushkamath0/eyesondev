import { chromium } from 'playwright-core'
import { preview } from 'vite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4292, strictPort: true } })
const b = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {})
const dir = 'validation/reflow/' + (process.argv[2] === 'before' ? 'before' : 'after') + '/'
fs.mkdirSync(dir, { recursive: true })
const results = []
const documentIsDialog = (v) => v === 'Modal' || v === 'Feedback' || v === 'LongModal'
const story = encodeURIComponent(JSON.parse(fs.readFileSync('src/journeys.json'))[0].url)
try {
  for (const width of [1440, 320, 390, 768, 1024]) {
    const p = await b.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const go = async (name) => {
      await p.goto('http://127.0.0.1:4292/#' + name)
      await p.locator('[data-view="' + name.split('|')[0] + '"]').waitFor()
      await p.evaluate(() => document.fonts.ready)
    }
    async function scan(view) {
      for (const dark of [true, false])
        for (const scale of [100, 200]) {
          const issues = await p.evaluate(
            ({ dark, scale }) => {
              document.body.classList.toggle('dark', dark)
              document.documentElement.style.fontSize = scale + '%'
              const root = document.querySelector('dialog[open]') || document.body
              const errs = []
              if (document.documentElement.scrollWidth > innerWidth + 1) errs.push('page overflow')
              if (root.scrollWidth > root.clientWidth + 1) errs.push('container overflow')
              const search = root.querySelector('.find input')
              if (
                search &&
                search.clientWidth < 17 * parseFloat(getComputedStyle(search).fontSize) &&
                !search.labels[0]?.checkVisibility()
              )
                errs.push('missing narrow search label')
              const q = root.querySelector('.prediction h2')
              if (q) {
                const close = root.querySelector('.close-experiment').getBoundingClientRect()
                const label = root.querySelector('.label').getBoundingClientRect()
                if (close.left < label.right - 1 || close.top >= label.bottom)
                  errs.push('misaligned close')
              }
              if (q && q.offsetWidth < root.clientWidth * 0.5) errs.push('narrow prediction')
              if (
                q &&
                getComputedStyle(root.querySelector('.prediction .iris')).position === 'absolute'
              )
                errs.push('detached Iris')
              const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
              const range = new Range()
              for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                if (
                  !n.textContent.trim() ||
                  n.parentElement.closest(
                    'script,style,svg,pre,code,textarea,option,select,[hidden]',
                  ) ||
                  !n.parentElement.checkVisibility() ||
                  n.parentElement.offsetWidth === 1 ||
                  (n.parentElement.closest('details:not([open])') &&
                    !n.parentElement.closest('summary'))
                )
                  continue
                for (const m of n.textContent.matchAll(/[A-Za-z]{4,16}/g)) {
                  range.setStart(n, m.index)
                  range.setEnd(n, m.index + m[0].length)
                  const rects = range.getClientRects()
                  if (rects.length > 1 && rects[rects.length - 1].top > rects[0].top + 4)
                    errs.push(
                      n.parentElement.tagName + '.' + n.parentElement.className + ':' + m[0],
                    )
                }
              }
              return [...new Set(errs)]
            },
            { dark, scale },
          )
          const key = view + '-' + width + '-' + (dark ? 'dark' : 'light') + '-' + scale
          results.push({ key, issues })
          if (
            (!dark &&
              width === 390 &&
              scale === 100 &&
              [
                'Modal',
                'Learn',
                'Briefing',
                'Discover',
                'Setup',
                'Interests',
                'PopulatedLibrary',
                'Workshop',
              ].includes(view)) ||
            (dark &&
              (((width === 1440 || width === 320) &&
                ['Modal', 'Feedback', 'Long', 'Learn', 'Discover'].includes(view)) ||
                (scale === 200 &&
                  [
                    'Lab',
                    'LongModal',
                    'Study',
                    'Interview',
                    'Projects',
                    'Headline',
                    'Error',
                  ].includes(view))))
          )
            await p.screenshot({ path: dir + key + '.png', fullPage: !documentIsDialog(view) })
        }
    }
    await go('Learn')
    await scan('Learn')
    await p.locator('.climb .try').click()
    await scan('Modal')
    await p.locator('dialog .options button').first().click()
    await scan('Feedback')
    await p
      .locator('.prediction h2')
      .evaluate(
        (e) =>
          (e.textContent =
            'After distributing all available processing time equally between workers, how many seconds remain for each worker?'),
      )
    await scan('LongModal')
    await p.keyboard.press('Escape')
    for (const name of [
      'Briefing',
      'Interview',
      'Projects',
      'Discover',
      'Saved',
      'Interests',
      'Setup',
      'Study|0|0',
      'Lab|' + story + '|Projects',
      'Workshop|' + story + '|Projects',
    ]) {
      await go(name)
      if (name.startsWith('Lab')) await p.locator('.tutor summary').click()
      await scan(name.split('|')[0])
      if (name === 'Saved') {
        await go('Projects')
        await p.locator('.projectrow .save').first().click()
        await go('Saved')
        await scan('PopulatedLibrary')
      }
      if (name === 'Discover') {
        await p
          .locator('.lead h3 button')
          .evaluate(
            (e) =>
              (e.textContent =
                'Understanding backwards compatibility across independently deployed applications and infrastructure'),
          )
        await scan('Headline')
        await p.locator('input[type=search]').fill('missing-exclusive-999')
        await scan('Empty')
      }
      if (name === 'Briefing') {
        await p
          .locator('.desk-side a')
          .last()
          .evaluate(
            (e) =>
              (e.querySelector('small').textContent =
                'Investigate unexpected configuration differences across environments'),
          )
        await scan('Long')
      }
      if (name === 'Interview') {
        await p
          .locator('.question-page h2')
          .evaluate(
            (e) =>
              (e.textContent =
                'Which identifier remains unique after processing all incoming requests and removing duplicate notifications?'),
          )
        await scan('Question')
      }
      if (name.startsWith('Lab')) {
        await p.locator('.console .action').click()
        await p.waitForFunction(() => !document.querySelector('.console .action').disabled)
        await p
          .locator('.desk [role=status]')
          .last()
          .evaluate(
            (e) =>
              (e.textContent =
                'Unable to complete the calculation. Check each intermediate expression and try again with a smaller input.'),
          )
        await scan('Error')
      }
    }
    console.log(width, results.length)
    await p.close()
  }
} finally {
  fs.writeFileSync(dir + 'checks.json', JSON.stringify(results))
  await b.close()
  await server.close()
}
assert.ok(
  results.every((r) => !r.issues.length),
  'See ' + dir + 'checks.json',
)
