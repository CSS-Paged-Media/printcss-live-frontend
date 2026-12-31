import test from 'node:test'
import assert from 'node:assert/strict'
import staging, { api as worker, digest } from '../cloudflare/worker.js'

test('foreign origins and throttled requests do not reach the PDF service', async () => {
  const post = origin => new Request('https://site.test/api/generate_pdf',
    {method: 'POST', headers: {Origin: origin}})
  for (const origin of ['null', 'https://other.test']) {
    assert.equal((await worker.fetch(post(origin), {})).status, 403)
  }
  const env = {RENDER_LIMIT:{limit: async () => ({success:false})}}
  assert.equal((await worker.fetch(post('https://site.test'), env)).status, 429)
})

test('pass only the PDF body and type to the private service', async () => {
  const request = new Request('https://site.test/api/generate_pdf', {
    method:'POST', body:'sample',
    headers: { Origin:'https://site.test', Cookie:'private', 'Content-Type':'multipart/form-data' }
  })
  const env = {
    RENDER_LIMIT:{limit: async () => ({success:true})},
    PDF:{fetch:(url, options) => {
      assert.equal(url,'https://renderer/generate_pdf')
      assert.deepEqual(options.headers, {'Content-Type':'multipart/form-data'})
      return new Response(options.body)
    }}
  }
  assert.equal(await (await worker.fetch(request, env)).text(),'sample')
})

test('staging protects all paths and strips credentials from asset requests', async () => {
  const login = 'Basic ' + btoa('test:secret')
  const env = { STAGING_AUTH_SHA256:await digest(login), ASSETS: {fetch(req) {
    assert.equal(req.headers.has('authorization'),false)
    assert.equal(req.headers.has('cookie'),false)
    return new Response('ok')
  }} }
  for (const path of ['/', '/editor', '/assets/index.js', '/api/supported_tools', '/api/generate_pdf']) {
    const url = 'https://staging.printcss.live'+path
    assert.equal((await staging.fetch(new Request(url), {})).status,503)
    assert.equal((await staging.fetch(new Request(url),env)).status,401)
    const wrong = new Request(url, {headers:{Authorization:'Basic invalid'}})
    assert.equal((await staging.fetch(wrong,env)).status,401)
  }
  const res = await staging.fetch(new Request('https://staging.printcss.live/editor',
    {headers:{Authorization:login,Cookie:'test'}}),env)
  assert.equal(await res.text(),'ok')
  assert.match(res.headers.get('cache-control'), /no-store/)
})
