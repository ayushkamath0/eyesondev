import bootstrap from './frame.js?raw'
import runner from './exercise-worker.js?raw'
import type { Challenge } from './lessons.ts'

export type Run = { results?: { answer: number; output: number[] }[]; error?: string }
const blocked = 'Isolated execution unavailable. Download the starter and tests.'
export const frameDocument = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; worker-src blob:; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><script>${bootstrap.replace(/\r\n/g, '\n')}</script>`

export function execute(c: Challenge, code: string, signal: AbortSignal): Promise<Run> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe')
    if (
      signal.aborted ||
      code.length > 2048 ||
      !('sandbox' in frame) ||
      !window.Worker ||
      !window.MessageChannel
    )
      return resolve({ error: blocked })
    const channel = new MessageChannel()
    const stop = () => finish({ error: 'Execution stopped.' })
    const timer = setTimeout(() => finish({ error: blocked }), 2500)
    function finish(data: Run) {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      frame.remove()
      channel.port1.close()
      resolve(data)
    }
    signal.addEventListener('abort', stop)
    frame.sandbox.add('allow-scripts')
    frame.hidden = true
    frame.title = 'Isolated numeric exercise'
    channel.port1.onmessage = (e) => finish(e.data)
    frame.onload = () =>
      frame.contentWindow?.postMessage(
        {
          runner,
          job: { language: c.language, params: c.params, cases: c.tests.map((t) => t.input), code },
        },
        '*',
        [channel.port2],
      )
    frame.srcdoc = frameDocument
    document.body.appendChild(frame)
  })
}
