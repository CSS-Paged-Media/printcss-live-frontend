import test from 'node:test'
import assert from 'node:assert/strict'
import { verifyPDF } from '../cloudflare/verification.mjs'
import editor from '../cloudflare/worker.js'

const origin='https://printcss.live'
const request = token => new Request(origin + '/api/generate_pdf', {
  method:'POST', headers:{Origin:origin, ...(token ? {'X-PrintCSS-Token':token} : {})},body:'local document'
})
const env={PRINTCSS_PUBLIC:'1',TURNSTILE_SITE_KEY:'public',TURNSTILE_SECRET:'private',
  RENDER_LIMIT:{limit:async()=>({success:true})}}
const valid={success:true,hostname:'printcss.live',action:'render_pdf'}

test('Turnstile fails closed before production PDF service access', async () => {
  assert.equal((await editor.fetch(request(),env)).status,403)
  assert.equal((await editor.fetch(request('x'.repeat(2049)),env)).status,403)
  assert.equal((await editor.fetch(request('example'),{...env,TURNSTILE_SECRET:''})).status,503)
  const info=await editor.fetch(new Request(origin+'/api/pdf-verification'),env)
  assert.deepEqual(await info.json(),{sitekey:'public'})
  assert.equal(await verifyPDF(request('example'),env,async()=>{throw Error('offline')}),503)
  for (const [reason,status] of [['invalid-input-response',403],['timeout-or-duplicate',403],['invalid-input-secret',503]]) {
    assert.equal(await verifyPDF(request('example'),env,async()=>Response.json({'error-codes':[reason]},{status:400})),status)
  }
  for(const result of [{...valid,success:false},{...valid,action:'other'},{...valid,hostname:'other.site'},{}]){
    assert.equal(await verifyPDF(request('example'),env,async()=>Response.json(result)),403)
  }
})

test('verified requests keep document, contact and challenge data separate',async t=>{
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify')
    assert.deepEqual(JSON.parse(options.body),{secret:'private',response:'example'})
    return Response.json(valid)
  })
  for (const limit of ['busy','daily']) {
    const response=await editor.fetch(request('example'),{...env,
      VITE_IMPRINT_HTML:'<a href="mailto:test@example.org">Contact</a>',
      PDF:{fetch:async(url, init)=>{
        assert.deepEqual(Object.keys(init.headers),['Content-Type'])
        assert.equal(await new Response(init.body).text(),'local document')
        return new Response('Limit',{status:429,headers:{'X-PrintCSS-Limit':limit,'Retry-After':'60'}})
      }}
    })
    assert.equal(response.status,429)
    assert.equal(response.headers.get('X-PrintCSS-Contact'),limit==='daily'?'test@example.org':null)
    assert.equal(response.headers.get('Retry-After'),'60')
  }
})
