import test from 'node:test'
import assert from 'node:assert/strict'
import staging, {digest} from '../cloudflare/worker.js'

test('private notices require authentication and complete runtime secrets', async () => {
  const login = 'Basic ' + btoa('test:secret')
  const env = {STAGING_AUTH_SHA256:await digest(login), VITE_IMPRINT_HTML:'<p>operator</p>',
    VITE_PRIVACY_HTML_1:'<p>one', VITE_PRIVACY_HTML_2:'two', VITE_PRIVACY_HTML_3:'three</p>'}
  for (const path of ['/privacy','/imprint','/privacy.html','/imprint/']) {
    const url = 'https://staging.printcss.live' + path
    assert.equal((await staging.fetch(new Request(url),env)).status,401)
    const req = new Request(url, {headers:{Authorization:login}})
    assert.equal((await staging.fetch(req,{...env,VITE_PRIVACY_HTML_2:''})).status,503)
    const res = await staging.fetch(req,env)
    assert.equal(res.status,200)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.match(await res.text(), path.includes('privacy') ? /<p>onetwothree<\/p>/ : /<p>operator<\/p>/)
  }
})
