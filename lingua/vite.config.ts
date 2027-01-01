/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** emits sw.js with the list of built assets, so they are precached on install */
function serviceWorker(): Plugin {
  return {
    name: 'lingua-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const assets = Object.keys(bundle).filter((f) => f.startsWith('assets/') && !/vietnamese|cyrillic|greek/.test(f))
      const build = Date.now().toString(36)
      const source = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8')
        .replace("'lingua-__BUILD__'", `'lingua-${build}'`)
        .replace('...__ASSETS__', '...' + JSON.stringify(assets.map((f) => './' + f)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  // relative base: the build runs under any sub-path (e.g. GitHub Pages /lingua/)
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: { chunkSizeWarningLimit: 800 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
