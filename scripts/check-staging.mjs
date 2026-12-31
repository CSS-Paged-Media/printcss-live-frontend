import assert from 'node:assert/strict'
import fs from 'node:fs'
const cfg = JSON.parse(fs.readFileSync('wrangler.jsonc'))
assert.equal(cfg.name, 'printcss-editor-staging')
assert.equal(cfg.workers_dev, false)
assert.equal(cfg.preview_urls, false)
assert.equal(cfg.assets.run_worker_first, true)
assert.deepEqual(cfg.routes, [{pattern:'staging.printcss.live', custom_domain:true}])
assert.equal(cfg.services[0].service, 'printcss-render-staging')
assert.equal(process.env.WORKERS_CI_BRANCH, 'staging', 'Only the Cloudflare staging branch can auto-deploy')
assert.equal(cfg.route, undefined)
for (const name of ['privacy', 'imprint']) assert.equal(fs.existsSync('build/' + name + '.html'), false)
assert.ok(fs.existsSync('build/index.html'))
