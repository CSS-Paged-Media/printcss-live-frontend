import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import { legalPlugin } from './src/legal-pages.mjs'

export default defineConfig({
  resolve: {
    extensions: ['.jsx', '.js', '.ts', '.tsx', '.mjs', '.json']
  },
  plugins: [react(), legalPlugin()],
  build: {
    outDir: 'build'
  }
})
