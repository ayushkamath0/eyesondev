// Static bootstrap for the opaque sandbox. Only the parent can transfer a job.
window.onmessage = (event) => {
  if (event.source !== parent || !event.ports[0]) return
  window.onmessage = null
  const port = event.ports[0]
  const url = URL.createObjectURL(new Blob([event.data.runner], { type: 'text/javascript' }))
  const worker = new Worker(url)
  const timer = setTimeout(() => finish({ error: 'Time limit reached.' }), 800)
  function finish(value) {
    clearTimeout(timer)
    worker.terminate()
    URL.revokeObjectURL(url)
    port.postMessage(value)
    port.close()
  }
  worker.onmessage = (e) => finish(e.data)
  worker.onerror = () =>
    finish({ error: 'Worker unavailable. Download the exercise to run locally.' })
  worker.postMessage(event.data.job)
}
