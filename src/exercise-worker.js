// Interpret a numeric function body. Learner input is data, never script.
// The only values in the language are finite numbers. No property access.
function run({ code, language, params, cases }) {
  const fail = (message) => {
    throw new Error(message)
  }
  if (typeof code !== 'string' || code.length > 2048 || cases.length > 8 || params.length > 4)
    fail('Exercise size limit reached.')
  const py = language === 'Python'
  const lines = code
    .split('\n')
    .map((s) => s.trimEnd())
    .filter((s) => s.trim())
  if (lines.length > 48) fail('Use at most 48 lines.')
  let budget = 20000
  function tick() {
    if (--budget < 0) fail('Step limit reached. Check whether your loop makes progress.')
  }
  const results = []
  for (const args of cases) {
    const env = new Map(params.map((k, i) => [k, args[i]]))
    const constants = new Set()
    const output = []
    function expression(src) {
      const tokens = src.match(/[A-Za-z_][A-Za-z_0-9]*|\d+(?:\.\d+)?|\/\/|<=|>=|[^\s]/g) || []
      if (tokens.length > 128) fail('Split this expression into shorter lines.')
      let i = 0
      const take = (s) => {
        if (tokens[i] === s) {
          i++
          return true
        }
        return false
      }
      const expect = (s) => {
        if (!take(s)) fail('Check the parentheses and arguments.')
      }
      function evaluate(min = 0, depth = 0) {
        tick()
        if (depth > 20) fail('Expression too deeply nested.')
        let n
        if (take('(')) {
          n = evaluate(0, depth + 1)
          expect(')')
        } else if (take('-')) n = -evaluate(4, depth + 1)
        else {
          const math = !py && take('Math')
          if (math) expect('.')
          const name = tokens[i++]
          if (!name) fail('Expected a number or variable.')
          if (!math && /^\d/.test(name)) n = Number(name)
          else if (!math && env.has(name)) n = env.get(name)
          else if (
            (py || math) &&
            (py ? ['min', 'max', 'abs'] : ['min', 'max', 'abs', 'ceil', 'floor']).includes(name)
          ) {
            expect('(')
            const values = [evaluate(0, depth + 1)]
            while (take(',')) values.push(evaluate(0, depth + 1))
            expect(')')
            if (['max', 'min'].includes(name) ? values.length < 2 : values.length !== 1)
              fail('Check the number of math arguments.')
            n = Math[name](...values)
          } else fail('Only the listed numeric operations and local variables are supported.')
        }
        while (i < tokens.length) {
          const op = tokens[i]
          const priority = ['<', '>', '<=', '>='].includes(op)
            ? 1
            : ['+', '-'].includes(op)
              ? 2
              : ['*', '/', '%', ...(py ? ['//'] : [])].includes(op)
                ? 3
                : -1
          if (priority < min) break
          i++
          const b = evaluate(priority + 1, depth + 1)
          switch (op) {
            case '+':
              n += b
              break
            case '-':
              n -= b
              break
            case '*':
              n *= b
              break
            case '/':
              n /= b
              break
            case '//':
              n = Math.floor(n / b)
              break
            case '%':
              n = py ? n - Math.floor(n / b) * b : n % b
              break
            case '<':
              n = Number(n < b)
              break
            case '>':
              n = Number(n > b)
              break
            case '<=':
              n = Number(n <= b)
              break
            case '>=':
              n = Number(n >= b)
              break
          }
          if (!Number.isFinite(n)) fail('Expected a finite number. Check division by zero.')
        }
        return n
      }
      const result = evaluate()
      if (i !== tokens.length || !Number.isFinite(result)) fail('Check the numeric expression.')
      return result
    }
    function statement(text) {
      tick()
      const line = py ? text : text.replace(/;$/, '')
      const log = line.match(py ? /^print\((.+)\)$/ : /^console\.log\((.+)\)$/)
      if (log) {
        if (output.length >= 8) fail('Output limit reached.')
        output.push(expression(log[1]))
        return
      }
      const assignment = line.match(/^(?:(let|const)\s+)?([a-zA-Z_]\w*)\s*=\s*(.+)$/)
      if (!assignment) fail('Use one assignment, print or return per line.')
      const [, decl, key, source] = assignment
      if ((py && decl) || (!py && (decl ? env.has(key) : !env.has(key))) || constants.has(key))
        fail('Check the declaration or assignment.')
      env.set(key, expression(source))
      if (decl === 'const') constants.add(key)
    }
    let answer
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index].trim()
      const loop = line.match(py ? /^while\s+(.+):$/ : /^while\s*\((.+)\)\s*\{$/)
      if (loop) {
        const body = []
        while (
          index + 1 < lines.length &&
          (py ? /^\s/.test(lines[index + 1]) : lines[index + 1].trim() !== '}')
        )
          body.push(lines[++index].trim())
        if (!py && lines[++index]?.trim() !== '}') fail('Close the loop with a brace.')
        if (!body.length) fail('Include one or more statements inside the loop.')
        const condition = loop[1] === (py ? 'True' : 'true') ? '1' : loop[1]
        while (expression(condition)) {
          tick()
          for (const stmt of body) statement(stmt)
        }
      } else if (/^return\s+/.test(line)) {
        if (index !== lines.length - 1) fail('Place return on the last line.')
        answer = expression(line.slice(7).replace(/;$/, ''))
      } else statement(line)
    }
    if (answer === undefined) fail('End with a numeric return value.')
    results.push({ answer, output })
  }
  return { results }
}
self.onmessage = ({ data }) => {
  try {
    self.postMessage(run(data))
  } catch (error) {
    self.postMessage({ error: error.message.slice(0, 120) })
  }
}
