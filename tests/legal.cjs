// Use a Vite preview on 127.0.0.1:8793 or the same staging file as browser.cjs.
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
  const browser = await (safari ? webkit.launch() : chromium.launch({channel:'chrome'}))
  try {
    const context = await browser.newContext({httpCredentials: live ? undefined : {username:'printcss',password,origin:host}})
    context.setDefaultTimeout(15000)
    const external = [], calls = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== host) {
        external.push(url.hostname)
        return route.abort()
      }
      if (url.pathname.startsWith('/api/')) {
        calls.push(url.pathname)
        return route.fulfill({json:[]})
      }
      if (file && safari) return route.continue({headers:{...route.request().headers(),
        authorization: 'Basic ' + Buffer.from('printcss:' + password).toString('base64')}})
      return route.continue()
    })
    const page = await context.newPage()
    // Monaco relayout follows the viewport resize on a subsequent animation frame.
    const fit = () => page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, {timeout:3000})
    const verifyBrand = async () => {
      const logo = page.locator('nav a[href="/"] img')
      await logo.waitFor()
      await logo.evaluate(el => el.decode())
      assert.equal(await logo.evaluate(el => el.naturalWidth),192)
      assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'),'/assets/images/favicon.ico')
      for (const width of [1280,390,320]) {
        await page.setViewportSize({width,height:780})
        assert.equal(await page.locator('nav').evaluate(el => el.offsetHeight),60)
      }
    }
    for (const [path, title, german] of [['/privacy', 'Privacy Policy', 'Datenschutzerklärung'], ['/imprint','Imprint','Impressum']]) {
      const response = await page.goto(host + path)
      assert.equal(response.status(),200)
      if (file || live) assert.match(response.headers()['cache-control'],/no-store/)
      assert.equal(await page.locator('script').count(),0)
      for (const [lang, heading] of [['en',title],['de',german]]) {
        await verifyBrand()
        const article = page.locator('article:visible')
        await page.getByRole('heading',{name:heading,exact:true}).waitFor()
        assert.equal(await article.getAttribute('lang'),lang)
        assert.ok(await article.locator('address').count() >= 1)
        assert.equal(await article.locator('[href^="tel:"]').count(),1)
        assert.equal(await article.locator('[href^="mailto:"]').count(),1)
        for (const width of [1280,390,320]) {
          await page.setViewportSize({width,height:780})
          await fit()
          if (width === 390 && process.env.LEGAL_SHOTS) {
            await page.screenshot({path:process.env.LEGAL_SHOTS+path+'-'+lang+'.png'})
          }
        }
        await article.locator('.meta a').focus()
        await page.keyboard.press('Enter')
      }
      await page.getByRole('heading',{name:title,exact:true}).waitFor()
    }
    await page.goto(host+'/privacy#de')
    await page.locator('#de footer a').first().click()
    await page.getByRole('heading',{name:'Impressum',exact:true}).waitFor()
    assert.deepEqual(external,[])
    assert.deepEqual(calls,[])
    await page.goto(host)
    await page.getByText('Go to Editor').waitFor()
    await verifyBrand()
    const checkModal = async path => {
      const current = page.url()
      await page.locator('nav a[href="'+path+'"]').click()
      const modal = page.getByRole('dialog')
      await modal.waitFor()
      const frame = page.frameLocator('dialog iframe')
      await frame.locator('#en h1').waitFor()
      // Language visibility is controlled by the iframe stylesheet.
      const iframe = await page.locator('dialog iframe').elementHandle()
      await (await iframe.contentFrame()).waitForLoadState('load')
      assert.equal(await frame.locator('article:visible').count(),1)
      await frame.locator('#en .meta a').click()
      await frame.locator('#de h1').waitFor()
      assert.equal(await frame.locator('article:visible').count(),1)
      await modal.getByRole('button',{name:'Close'}).click()
      await modal.waitFor({state:'hidden'})
      assert.equal(page.url(),current)
    }
    for (const path of ['/privacy','/imprint']) await checkModal(path)
    await page.goto(host+'/editor')
    await page.locator('.monaco-editor').first().waitFor()
    await verifyBrand()
    await page.setViewportSize({width:390,height:844})
    await fit()
    assert.equal(await page.locator('nav').evaluate(el=>el.offsetHeight),60)
    const editor = await page.locator('.monaco-editor').first().elementHandle()
    for (const path of ['/privacy','/imprint']) {
      await checkModal(path)
      assert.equal(await editor.evaluate(el=>el.isConnected),true)
    }
    await page.getByRole('button',{name:'PDF',exact:true}).click()
    await page.getByText('How PDFs are processed').waitFor()
    assert.ok(!calls.includes('/api/generate_pdf'))
    console.log(safari?'WebKit':'Chrome',host,'logo, EN/DE notices, keyboard, contact links, 320/390/1280 widths, home and editor dialogs passed. No PDF jobs.')
  } finally { await browser.close() }
}
verify().catch(e=>{ console.error(e); process.exitCode=1 })
