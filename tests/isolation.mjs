import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
const root =
  execFileSync(process.execPath, ['stage.mjs'], { encoding: 'utf8' }).trim() + '/.vercel/output'
const read = (name) => readFileSync(name, 'utf8').replaceAll('\r\n', '\n')
const headers = JSON.parse(read(root + '/config.json')).routes[0].headers
const hits = []
const server = createServer((req, res) => {
  if (req.url.includes('denied')) hits.push(req.url)
  res.writeHead(200, { ...headers, 'content-type': 'text/html' })
  res.end('<!doctype html><title>Local boundary check</title>')
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
try {
  for (const [name, engine] of Object.entries(
    process.env.ALL_ENGINES ? { chrome: chromium, firefox, webkit } : { chrome: chromium },
  )) {
    const b = await engine.launch(
      engine === chromium && process.platform === 'win32' ? { channel: 'chrome' } : {},
    )
    try {
      const p = await b.newPage()
      const base = 'http://127.0.0.1:' + server.address().port
      await p.goto(base)
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text().slice(0, 180))
      })
      const source = read('src/sandbox.ts')
        .split(/const frameDocument\s*=\s*`/)[1]
        .split('`')[0]
        .replace(/\$\{bootstrap.*?\}/, () => read('src/frame.js'))
      const check = (runner) =>
        p.evaluate(
          ({ runner, source }) =>
            new Promise((ok) => {
              const f = document.createElement('iframe')
              f.sandbox = 'allow-scripts'
              const c = new MessageChannel()
              c.port1.onmessage = (e) => {
                f.remove()
                ok(e.data)
              }
              f.onload = () => f.contentWindow.postMessage({ runner, job: {} }, '*', [c.port2])
              f.srcdoc = source
              document.body.appendChild(f)
              setTimeout(() => ok({ error: 'No response' }), 3000)
            }),
          { runner, source },
        )
      const r = await check(
        `onmessage=async()=>{let network=false,db=false;try{await fetch('${base}/denied',{mode:'no-cors'});network=true}catch{}try{indexedDB.open('probe');db=true}catch{} postMessage({network,db,origin:self.origin})}`,
      )
      console.log(name, r)
      assert.equal(r.network, false)
      assert.equal(r.db, false)
      assert.equal(r.origin, 'null')
      assert.deepEqual(hits, [])
      assert.match((await check('onmessage=()=>{while(true){}}')).error, /Time limit/)
      console.log(name, 'opaque, storage denied, CSP denied, watchdog stopped test worker')
    } finally {
      await b.close()
    }
  }
} finally {
  server.close()
}
