// Offline production build integration test. Every request is fulfilled locally or aborted.
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium, webkit } = require('playwright-core')
const host = 'https://printcss.live'
const base = path.resolve(__dirname, '../build')

async function test(browserName) {
  const b = await (browserName==='webkit'?webkit.launch():chromium.launch({channel:'chrome'}))
  try {
    let verifications=0, scripts=0
    const tokens=[]
    const page=await b.newPage({viewport:{width:1366,height:850},serviceWorkers:'block'})
    page.setDefaultTimeout(15000)
    await page.route('**/*',route=>{
      const req=route.request()
      const url=new URL(req.url())
      if(url.origin==='https://challenges.cloudflare.com') {
        scripts++
        return route.fulfill({contentType:'application/javascript',body:`
          let tick=0
          window.turnstile={
            render(el,config){
              if (!el || config.action!=='render_pdf') throw Error('Wrong challenge')
              setTimeout(()=>config.callback('fixture-'+(++tick)),10)
              return 'widget'
            },
            remove(){}
          }`})
      }
      if(url.origin!==host)return route.abort()
      if(url.pathname==='/api/pdf-verification'){
        verifications++
        return route.fulfill({json:{sitekey:'fixture'}})
      }
      if(url.pathname==='/api/supported_tools')return route.fulfill({json:['weasyprint','prince']})
      if(url.pathname==='/api/generate_pdf'){
        tokens.push(req.headers()['x-printcss-token'])
        if(tokens.length===1)return route.fulfill({contentType:'application/pdf', body:'%PDF-1.4\n%%EOF'})
        if(tokens.length===2)return route.fulfill({status:429,body:'Busy',headers:{'retry-after':'5'}})
        return route.fulfill({status:429,body:'Daily',headers:{
          'x-printcss-limit':'daily','x-printcss-contact':'test@example.org','retry-after':String(86400-Math.floor(Date.now()/1000)%86400)
        }})
      }
      const file=path.resolve(base,'.'+(url.pathname==='/editor'?'/index.html':url.pathname))
      return file.startsWith(base+path.sep) ? route.fulfill({path:file}).catch(()=>route.abort()) : route.abort()
    })
    await page.goto(host+'/editor')
    const button=name=>page.getByRole('button',{name,exact:true})
    await button('PDF').click()
    await button('Generate PDF').waitFor()
    assert.equal(scripts,0)
    assert.equal(verifications,0)
    await button('Generate PDF').click()
    await page.locator('[title=pdf-viewer]').waitFor({state:'attached'})
    await page.getByLabel('PDF renderer').selectOption('prince')
    await button('Close').click()
    await page.locator('button.reload').click()
    await button('Back to Preview').waitFor()
    assert.equal(scripts,1)
    assert.equal(verifications,3)
    assert.deepEqual(tokens,['fixture-1','fixture-2','fixture-3'])
    const link=page.getByRole('link',{name:'Email Andreas'})
    assert.equal(await link.getAttribute('href'),'mailto:test@example.org?subject=PrintCSS%20daily%20limit')
    assert.ok(await page.locator('button.reload').isDisabled())
    assert.ok(await page.locator('time').innerText())
    for(const width of [1366,390,320]){
      await page.setViewportSize({width,height:820})
      await link.scrollIntoViewIfNeeded()
      assert.ok(await link.evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth))
      if(process.env.LIMIT_SHOT && width===1366)await page.screenshot({path:process.env.LIMIT_SHOT})
    }
    await button('Back to Preview').click()
    await page.locator('iframe[title="preview"]').waitFor()
    await button('PDF').click()
    await button('Back to Preview').waitFor()
    assert.equal(tokens.length,3)
    console.log(browserName,'PASS - challenge on demand, fresh tokens, busy vs daily, email, preview, mobile')
  }finally{await b.close()}
}
test(process.argv[2]||'chrome').catch(e=>{console.error(e);process.exitCode=1})
