import test from 'node:test'
import assert from 'node:assert/strict'
import { legalPages } from '../src/legal-pages.mjs'

test('both legal fragments are required for a release', () => {
  assert.throws(() => legalPages({}), /VITE_PRIVACY_HTML/)
  assert.throws(() => legalPages({VITE_PRIVACY_HTML: 'example', VITE_IMPRINT_HTML:'  '}), /VITE_IMPRINT_HTML/)
})

test('injected content stays on its own page, with the shared logo', () => {
  const pages = legalPages({VITE_PRIVACY_HTML: '<p>first fixture</p>', VITE_IMPRINT_HTML: '<p>second fixture</p>'})
  assert.match(pages.get('/privacy'), /<p>first fixture<\/p>/)
  assert.doesNotMatch(pages.get('/privacy'), /second fixture/)
  assert.match(pages.get('/imprint'), /<p>second fixture<\/p>/)
  assert.doesNotMatch(pages.get('/imprint'), /first fixture/)
  for (const html of pages.values()) assert.match(html, /logo-192x192\.png/)
})
