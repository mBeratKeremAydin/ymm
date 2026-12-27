import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

// Taranmış sayfalardaki görüntüleri açan çözücüler.
const COZUCU = ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm', 'jbig2_nowasm_fallback.js', 'openjpeg_nowasm_fallback.js']
const pdfCozucu = (): Plugin => ({
  name: 'pdf-cozucu',
  generateBundle() {
    for (const d of COZUCU) this.emitFile({ type: 'asset', fileName: `pdf-coz/${d}`, source: readFileSync(`node_modules/pdfjs-dist/wasm/${d}`) })
  },
})

const surum = process.env.SURUM ?? 'yerel'

export default defineConfig({
  base: '/ymm/',
  define: { __SURUM__: JSON.stringify(surum) },
  plugins: [
    react(),
    pdfCozucu(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,mjs,css,html,png,wasm}'], globIgnores: ['**/*_nowasm_fallback.js'], maximumFileSizeToCacheInBytes: 3_000_000 },
      manifest: {
        id: '/ymm/',
        name: 'YMM Çalışma',
        short_name: 'YMM',
        description: 'Günlük çalışma planı',
        lang: 'tr',
        start_url: '/ymm/',
        scope: '/ymm/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#12355b',
        icons: [
          { src: 'ikon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'ikon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'ikon-maske-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['testler/birim/**/*.test.ts'] },
})
