import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { target: ['safari15', 'chrome100', 'firefox100'] }, // parents open the link on older phones too
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // App.tsx registers it, for staff only
      manifest: {
        name: 'رجال الفجر', short_name: 'رجال الفجر', description: 'تسجيل حضور صلاة الفجر',
        lang: 'ar', dir: 'rtl', display: 'standalone', orientation: 'portrait',
        theme_color: '#7e6837', background_color: '#ffffff',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2,wasm}'], maximumFileSizeToCacheInBytes: 4_000_000 },
    }),
  ],
})
