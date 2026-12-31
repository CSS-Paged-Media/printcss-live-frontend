import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import { legalPlugin } from './src/legal-pages.mjs'

// Monaco ships a second copy as source, outside npm's dependency resolution.
const checkSanitizer = {
  name: 'check-monaco-sanitizer',
  generateBundle(_, bundle) {
    const modules = Object.values(bundle).flatMap(file =>
      file.type === 'chunk' ? Object.keys(file.modules) : [])
    if (modules.some(id => id.includes('/monaco-editor/') && id.endsWith('/dompurify/dompurify.js')) ||
        !modules.some(id => id.endsWith('/dompurify/dist/purify.es.mjs'))) {
      this.error('Expected the editor to use the npm version of DOMPurify. Check the Monaco alias.')
    }
  }
}

export default defineConfig({
  resolve: {
    alias: [{ find: /^\.\/dompurify\/dompurify\.js$/, replacement: 'dompurify' }],
    extensions: ['.jsx', '.js', '.ts', '.tsx', '.mjs', '.json']
  },
  plugins: [react(), legalPlugin(), checkSanitizer],
  build: {
    outDir: 'build'
  }
})
