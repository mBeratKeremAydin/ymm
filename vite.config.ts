import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const surum = process.env.SURUM ?? 'yerel'

export default defineConfig({
  base: '/ymm/',
  define: { __SURUM__: JSON.stringify(surum) },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'] },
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
