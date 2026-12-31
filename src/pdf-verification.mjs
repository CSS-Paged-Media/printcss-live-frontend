let load
const unavailable = () => new Error('Could not verify this PDF request. Allow challenges.cloudflare.com and try again.')

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!load) load = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timer = setTimeout(fail, 15000)
    function fail() {
      clearTimeout(timer)
      script.remove()
      load = undefined
      reject(unavailable())
    }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.onload = () => {
      clearTimeout(timer)
      if (window.turnstile) resolve(window.turnstile)
      else fail()
    }
    script.onerror = fail
    document.head.appendChild(script)
  })
  return load
}

// No document data enters the challenge. Each submission needs a fresh token.
export async function getPDFToken(element, signal) {
  const response = await fetch('/api/pdf-verification', {signal:AbortSignal.any([signal, AbortSignal.timeout(10000)])})
  if (!response.ok) throw unavailable()
  const {sitekey} = await response.json()
  if (!sitekey) throw unavailable()
  const api = await loadTurnstile()
  signal.throwIfAborted()
  let id
  let timer
  let cancel
  try {
    return await new Promise((resolve,reject) => {
      cancel = () => reject(unavailable())
      timer = setTimeout(cancel, 120000)
      signal.addEventListener('abort',cancel,{once:true})
      id = api.render(element, {
        sitekey, action:'render_pdf', appearance:'interaction-only', size:'flexible',
        retry:'never', callback:resolve, 'response-field':false,
        'error-callback':() => { cancel(); return true },
        'expired-callback':cancel, 'timeout-callback':cancel, 'unsupported-callback':cancel
      })
    })
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
    if (id != null) api.remove(id)
  }
}
