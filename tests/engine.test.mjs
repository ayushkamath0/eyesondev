import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
const worker = readFileSync('src/exercise-worker.js', 'utf8')
export function run(code, language = 'Python', params = ['a', 'b'], cases = [[8, 3]]) {
  let result
  const self = { postMessage: (r) => (result = r) }
  vm.runInNewContext(worker, { self }, { timeout: 500 })
  self.onmessage({ data: { language, params, cases, code } })
  return result
}
test('Python and JS arithmetic, locals, loops and output', () => {
  const row = run('n = 0\nwhile n < b:\n    n = n + 1\nprint(n)\nreturn a // n').results[0]
  assert.equal(row.answer, 2)
  assert.equal(row.output[0], 3)
  assert.equal(run('const n = a / b;\nreturn Math.ceil(n);', 'JavaScript').results[0].answer, 3)
})
test('no globals, dynamic evaluation, network, storage, imports or arbitrary properties', () => {
  for (const input of [
    'fetch(1)',
    'localStorage',
    'self',
    'globalThis',
    'postMessage(1)',
    'import(1)',
    'eval(1)',
    'constructor',
    'a.constructor',
    'Math.constructor(1)',
    'XMLHttpRequest',
    'indexedDB',
    'document.cookie',
    '__proto__',
    'WebSocket(1)',
  ]) {
    for (const lang of ['Python', 'JavaScript', 'TypeScript'])
      assert.ok(run('return ' + input, lang).error)
  }
})
test('loop, output, depth and expression limits', () => {
  assert.match(run('while True:\n  a = a + 1\nreturn a').error, /Step limit/)
  assert.match(run('while (true) {\na = a + 1;\n}\nreturn a;', 'JavaScript').error, /Step limit/)
  assert.match(run('while True:\n  print(a)\nreturn a').error, /Output limit/)
  assert.ok(run('return ' + '('.repeat(30) + 'a' + ')'.repeat(30)).error)
  assert.ok(run('return ' + '1'.repeat(2100)).error)
  assert.ok(run('return 1 / 0').error)
})
