// Pipe directly to Wrangler. The two original files stay outside this checkout.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
if (process.stdout.isTTY || !process.argv[2]) throw Error('Provide the private directory and pipe output directly to Wrangler')
function read(name) {
  const file = fs.realpathSync(path.join(process.argv[2], 'VITE_' + name + '_HTML.html'))
  assert(!file.startsWith(fs.realpathSync('.') + path.sep), 'Keep the legal files outside this checkout')
  const data = fs.readFileSync(file, 'utf8').replace(/\r/g,'').trimEnd()
  assert(data.trim(), 'An empty notice cannot be deployed')
  return data
}
const imprint = read('IMPRINT')
const privacy = read('PRIVACY')
const chars = Array.from(privacy)
const size = Math.ceil(chars.length / 3)
const values = { VITE_IMPRINT_HTML:imprint }
for (let i=0; i<3; i++) {
  values['VITE_PRIVACY_HTML_' + (i+1)] = chars.slice(i*size, (i+1)*size).join('')
}
for (const part of Object.values(values)) {
  assert(part.trim() && Buffer.byteLength(part) < 5000, 'Invalid legal secret size')
}
process.stdout.write(JSON.stringify(values))
