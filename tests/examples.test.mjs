import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const template = name => JSON.parse(readFileSync(new URL('../public/assets/templates/' + name + '.json', import.meta.url)))

for (const name of ['catalogue','catalogue2']) {
  test(name + ' retains all products with locally available photos', () => {
    const {html} = template(name)
    assert.doesNotMatch(html,/raw\.githubusercontent\.com/)
    const names = [...html.matchAll(/<img src="(catalogue\/(?:HT|PF)-\d{4}\.jpg)"/g)].map(m=>m[1])
    assert.ok(names.length >= 123)
    assert.equal(new Set(names).size,82)
    for (const path of new Set(names)) {
      assert.equal(readFileSync(new URL('../src/'+path,import.meta.url)).readUInt16BE(),0xffd8)
    }
  })
}
test('CV loads one supported icon font and maps all used icons', () => {
  const {html,css} = template('cv')
  assert.doesNotMatch(css,/font-awesome\.min\.css|\.eot|\.svg/)
  assert.match(css,/fontawesome-webfont\.woff2/)
  for (const [icon] of html.matchAll(/fa-[a-z-]+/g)) assert.ok(css.includes('.'+icon+'::before'))
})
