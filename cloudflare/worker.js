import { verifyPDF } from './verification.mjs'
import { legalPages } from '../src/legal-pages.mjs'

// On private hosts restrict every request, including the SPA fallback and every static asset.
// Only a digest of a high-entropy staging login is stored in the Worker.
export async function digest(header) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(header))
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isPublic = env.PRINTCSS_PUBLIC === '1' && url.hostname === 'printcss.live'
    const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN' }
    if (isPublic) {
      if (url.protocol !== 'https:') return Response.redirect('https://printcss.live' + url.pathname + url.search, 308)
      headers['X-PrintCSS-Site'] = 'production'
    } else {
      headers['X-Robots-Tag'] = 'noindex, nofollow'
      if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname))
        return Response.redirect('https://staging.printcss.live/', 308)
      if (!/^[a-f0-9]{64}$/.test(env.STAGING_AUTH_SHA256 || ''))
        return new Response('Staging is locked', {status:503, headers})
      const authorization = request.headers.get('Authorization') || ''
      const computed = await digest(authorization)
      let diff = 0
      for (let i = 0; i < 64; ++i) diff |= computed.charCodeAt(i) ^ env.STAGING_AUTH_SHA256.charCodeAt(i)
      if (diff || !authorization.startsWith('Basic ')) {
        return new Response('Private staging', {status:401, headers: {
          ...headers, 'WWW-Authenticate': 'Basic realm="PrintCSS staging", charset="UTF-8"'
        }})
      }
    }
    const legal = /^\/(privacy|imprint)(?:\.html|\/)?$/.exec(url.pathname)
    if (legal) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, {status:405, headers})
      const parts = [env.VITE_PRIVACY_HTML_1, env.VITE_PRIVACY_HTML_2, env.VITE_PRIVACY_HTML_3]
      if (!env.VITE_IMPRINT_HTML?.trim() || !parts.every(part => part?.trim()))
        return new Response('Legal pages are unavailable', {status:503, headers})
      const page = legalPages({VITE_IMPRINT_HTML:env.VITE_IMPRINT_HTML,
        VITE_PRIVACY_HTML:parts.join('')}).get('/' + legal[1])
      const embedded = url.searchParams.get('dialog') === '1'
      const html = embedded ? page
        .replace('<body>', '<body class="embedded">')
        .replace(/<header>[\s\S]*?<\/header>/, '')
        .replace(/href="\/(imprint|privacy)(?=#|")/g, 'href="/$1?dialog=1') : page
      return new Response(request.method === 'HEAD' ? null : html, {
        headers:{...headers, 'Content-Type':'text/html; charset=utf-8',
          'Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors " + (embedded ? "'self'" : "'none'")}
      })
    }
    const clean = new Request(request)
    clean.headers.delete('Authorization')
    clean.headers.delete('Cookie')
    const result = url.pathname.startsWith('/api/')
      ? await api.fetch(clean, env) : await env.ASSETS.fetch(clean)
    const response = new Response(result.body, result)
    if (isPublic && result.status === 200 && /^\/assets\/[^/]+-[\w-]{8,}\.(js|css|woff2?)$/.test(url.pathname)
        && !result.headers.get('content-type')?.includes('text/html')) {
      headers['Cache-Control'] = 'public, max-age=31536000, immutable'
    }
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
    return response
  }
}

export const api = {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/pdf-verification' && request.method === 'GET' && url.hostname === 'printcss.live') {
      if (!env.TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET) return new Response(null, {status:503})
      return Response.json({sitekey:env.TURNSTILE_SITE_KEY})
    }
    if (url.pathname === '/api/supported_tools' && request.method === 'GET') {
      return env.PDF.fetch('https://renderer/supported_tools')
    }
    if (url.pathname !== '/api/generate_pdf' || request.method !== 'POST') {
      return new Response('Not found', { status: 404 })
    }
    // Browser callers, including sandboxed document previews, must be same-origin.
    if (request.headers.get('Origin') !== url.origin) {
      return new Response('Use the PrintCSS editor', { status: 403 })
    }
    const key = request.headers.get('CF-Connecting-IP') || 'local'
    const { success } = await env.RENDER_LIMIT.limit({ key })
    if (!success) {
      return new Response('Please wait a minute before rendering again.', {
        status: 429, headers: { 'Retry-After': '60' }
      })
    }
    if (url.hostname === 'printcss.live') {
      const status = await verifyPDF(request, env)
      if (status !== 200) return new Response(status === 403 ?
        'Verification failed. Please try again.' : 'Verification unavailable. Please try again later.', {status})
    }
    const result = await env.PDF.fetch('https://renderer/generate_pdf', {
      method: 'POST',
      headers: { 'Content-Type': request.headers.get('Content-Type') || '' },
      body: request.body,
    })
    if (result.status === 429 && result.headers.get('X-PrintCSS-Limit') === 'daily') {
      const response = new Response(result.body, result)
      // Use only the published operator contact, never the document or a visitor identifier.
      const address = /href=["']mailto:([a-z0-9._+-]+@[a-z0-9.-]+)["']/i.exec(env.VITE_IMPRINT_HTML || '')?.[1]
      if (address) response.headers.set('X-PrintCSS-Contact', address)
      return response
    }
    return result
  }
}
