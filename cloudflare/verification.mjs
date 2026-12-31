export async function verifyPDF(request, env, send = (url, init) => globalThis.fetch(url, init)) {
  const token = request.headers.get('X-PrintCSS-Token')
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) return 503
  if (!token || token.length > 2048) return 403
  try {
    const response = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method:'POST', redirect:'manual', signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({secret:env.TURNSTILE_SECRET, response:token})
    })
    const result = await response.json()
    const codes = result['error-codes'] || []
    if (codes.includes('invalid-input-response') || codes.includes('timeout-or-duplicate')) return 403
    if (!response.ok || codes.length) return 503
    return result.success === true && result.hostname === 'printcss.live' && result.action === 'render_pdf'
      ? 200 : 403
  } catch {
    return 503
  }
}
