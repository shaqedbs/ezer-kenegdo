import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/ezer-kenegdo/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-orot-rashi.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'עזר כנגדו — אורות רש"י',
        short_name: 'עזר כנגדו',
        description: 'מערכת אישית חכמה למורה ליצירת דפי עבודה, סיכומים, חידונים, חדרי בריחה, תפזורות, תשבצים ודפי קשר.',
        lang: 'he',
        dir: 'rtl',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#14294B',
        background_color: '#FAF8F4',
        start_url: '/ezer-kenegdo/',
        scope: '/ezer-kenegdo/',
        icons: [
          {
            src: '/ezer-kenegdo/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: '/ezer-kenegdo/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      }
    })
  ],
  build: {
    target: 'esnext'
  }
});
