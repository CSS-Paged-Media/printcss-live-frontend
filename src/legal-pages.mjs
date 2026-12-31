// Only the common layout belongs in Git. These operator-managed HTML
// fragments are visible to site visitors and must never contain credentials.
export function legalPages(env) {
  const pages = new Map()
  for (const [slug, title, other, label, de] of [
    ['privacy', 'Privacy Policy · Datenschutz', 'imprint', 'Imprint', 'Impressum'],
    ['imprint', 'Imprint · Impressum', 'privacy', 'Privacy Policy', 'Datenschutz']
  ]) {
    const key = 'VITE_' + slug.toUpperCase() + '_HTML'
    const content = env[key]?.replace(/\r/g, '').trimEnd()
    if (!content?.trim()) throw new Error('Provide ' + key + ' in the environment')
    pages.set('/' + slug, `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>${title} | PrintCSS Playground</title>
  <link rel="icon" href="/assets/images/favicon.ico">
  <link rel="apple-touch-icon" href="/assets/images/logo-192x192.png">
  <link rel="stylesheet" href="/legal.css">
</head>
<body>
  <header>
    <nav aria-label="PrintCSS">
      <a class="brand" href="/"><img src="/assets/images/logo-192x192.png" width="34" height="34" alt=""><b>PrintCSS<span> Playground</span></b></a>
      <a href="/editor">Editor</a>
      <a class="en-link" href="/${other}">${label}</a>
      <a class="de-link" lang="de" href="/${other}#de">${de}</a>
    </nav>
  </header>
  <main>
${content}
  </main>
</body>
</html>
`)
  }
  return pages
}

export function legalPlugin() {
  let pages
  return {
    name: 'printcss-legal-pages',
    configResolved(config) {
      // Preview serves the already built assets.
      if (config.command === 'build' && !['staging', 'cloudflare'].includes(config.mode)) pages = legalPages(config.env)
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0]
        if (path !== '/privacy' && path !== '/imprint') return next()
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        try {
          response.end(legalPages(server.config.env).get(path))
        } catch {
          response.statusCode = 503
          response.end('Set both legal HTML variables in the local development environment.')
        }
      })
    },
    generateBundle() {
      for (const [path, source] of pages ?? []) {
        this.emitFile({ type: 'asset', fileName: path.slice(1) + '.html', source })
      }
    },
  }
}
