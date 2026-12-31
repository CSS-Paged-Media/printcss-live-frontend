// Run locally by default, or supply the private PRINTCSS_STAGING_LOGIN file. Only the public sample providers are used.
const assert = require('node:assert/strict')
const { chromium, webkit } = require('playwright-core')
const file = process.env.PRINTCSS_STAGING_LOGIN
// Opt in explicitly to testing the public host. Never send local or staging credentials there.
const live = process.env.PRINTCSS_TEST_PRODUCTION === '1'
assert.ok(!(live && file), 'Choose one test environment')
const host = live ? 'https://printcss.live' : file ? 'https://staging.printcss.live' : 'http://127.0.0.1:8793'
const password = file ? require('node:fs').readFileSync(file, 'utf8').trim().split('Password: ')[1] : 'local-only'
assert.ok(password)
const safari = process.argv[2] === 'webkit'

async function verify() {
  const browser = await (safari ? webkit.launch() : chromium.launch({channel: 'chrome'}))
  try {
    const page = await browser.newPage({httpCredentials: live ? undefined : {username:'printcss', password, origin:host}, viewport: {width: 1366, height: 900}})
    page.setDefaultTimeout(50000)
    const api = [], errors = []
    page.on('response', r => { if(r.status()>=400) console.warn(new URL(r.url()).pathname,r.status()) })
    page.on('requestfailed', r => { if(r.url().startsWith(host+'/')) console.warn(new URL(r.url()).pathname,r.failure()?.errorText) })
    page.on('pageerror', e => { console.warn(e.message.slice(0,120)); errors.push(e.message) })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (live && url.origin === 'https://challenges.cloudflare.com') return route.continue()
      if (url.origin !== host) {
        if (['https://fonts.googleapis.com','https://fonts.gstatic.com','https://images.unsplash.com',
          'https://css-paged-media.github.io'].includes(url.origin)) {
          const headers = route.request().headers()
          delete headers.authorization
          delete headers.cookie
          return route.continue({headers})
        }
        // The imported deliberately missing image should not require external DNS.
        return route.abort()
      }
      if (url.pathname.startsWith('/api/')) api.push(url.pathname)
      // WebKit's headless client does not handle the interactive Basic challenge.
      if (!live && safari) return route.continue({headers: {...route.request().headers(),
        authorization: 'Basic ' + Buffer.from('printcss:' + password).toString('base64')}})
      return route.continue()
    })
    const home = await page.goto(host)
    assert.equal(home.status(),200)
    await page.getByText('Go to Editor').waitFor()
    await page.locator('img[src*="/assets/templates/"]').first().waitFor()
    await page.locator('.sample-card').nth(10).waitFor()
    await page.locator('input[placeholder^="Search"]').fill('Calendar')
    await page.getByRole('button',{name:'Calendar',exact:true}).click()
    await page.locator('.monaco-editor').first().waitFor()
    await page.frameLocator('[title=preview]').locator('.pagedjs_page').first().waitFor({timeout:45000})
    // Visit a new history entry so React Router cannot reuse Calendar's state.
    await page.goto(host + '/editor?direct=1')
    await page.locator('.monaco-editor').first().waitFor()
    const preview = page.frameLocator('[title=preview]')
    await preview.locator('.pagedjs_page').first().waitFor({timeout:45000})
    assert.deepEqual(api, [])
    await page.locator('button').filter({hasText: /^PDF$/}).click()
    await page.locator('select[aria-label="PDF renderer"] option').nth(7).waitFor({state:'attached'})
    assert.deepEqual(api, ['/api/supported_tools'])
    await page.getByRole('link', {name:'How PDFs are processed'}).waitFor()
    if (process.env.PREVIEW_ONLY === '1') {
      assert.deepEqual(errors, [])
      console.log('Passed catalog, filter, template selection, direct editor route, Paged.js preview and list of eight engines')
      return
    }
    const reply = page.waitForResponse(r => r.url().endsWith('/api/generate_pdf'), {timeout: 110000})
    await page.getByRole('button', {name:'Generate PDF'}).click()
    const res = await reply
    assert.equal(res.status(), 200)
    assert.equal(res.headers()['content-type'], 'application/pdf')
    assert.ok((await res.body()).toString('ascii', 0, 5) === '%PDF-')
    await page.locator('[title=pdf-viewer]').waitFor()
    assert.equal(api.filter(x => x.endsWith('/generate_pdf')).length, 1)
    await page.getByRole('button',{name:'Preview',exact:true}).click()
    await preview.locator('.pagedjs_page').first().waitFor({timeout:45000})
    await page.locator('input[type=file]').setInputFiles({
      name: 'asset-test.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({
        html: '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gravitas+One&amp;display=swap"><p>Test font</p><img src="https://example.invalid/blocked.jpg">',
        css: 'p {font-family: "Gravitas One"}'
      }))
    })
    await preview.locator('.pagedjs_page p').filter({hasText: 'Test font'}).first().waitFor()
    await page.locator('button').filter({hasText: /^PDF$/}).click()
    const reload = page.waitForResponse(r => r.url().endsWith('/api/generate_pdf'), {timeout: 110000})
    await page.getByRole('button', {name:'Reload'}).click()
    const updated = await reload
    assert.equal(updated.status(), 200)
    assert.equal(updated.headers()['x-printcss-assets'], 'incomplete')
    await page.getByRole('status').filter({hasText:'Some external assets'}).waitFor()
    if (process.env.PDF_TEST_OUTPUT) require('node:fs').writeFileSync(process.env.PDF_TEST_OUTPUT, await updated.body())
    assert.deepEqual(errors, [])
    console.log('Passed catalog, direct editor route, Paged.js preview, private API, PDF, return to preview')
  } finally { await browser.close() }
}
verify().catch(e=>{ console.error(e); process.exitCode = 1 })
