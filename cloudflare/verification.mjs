export async function verifyPDF(request, env, send = fetch) {
  const token = request.headers.get('X-PrintCSS-Token')
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) return 503
  if (!token || token.length > 2048) return 403
  try {
    const body = new URLSearchParams({secret:env.TURNSTILE_SECRET, response:token})
    const response = await send('https://challenges.cloudflare.com/turnstile/v0/siteverify',
      { method:'POST', redirect:'error', body, signal:AbortSignal.timeout(8000) })
    if (!response.ok) return 503
    const result = await response.json()
    return result.success === true && result.hostname === 'printcss.live' && result.action === 'render_pdf'
      ? 200 : 403
  } catch {
    return 503
  }
}
