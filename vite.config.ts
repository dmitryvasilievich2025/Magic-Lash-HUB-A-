import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: false,
    ws: false,
  },
  plugins: [
    react(),
    {
      name: 'disable-vite-client-ws-when-hmr-off',
      apply: 'serve',
      enforce: 'post',
      transform(code, id) {
        if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
          const startMarker = 'const transport = normalizeModuleRunnerTransport(';
          const endMarker = 'let willUnload = false;';
          const startIdx = code.indexOf(startMarker);
          const endIdx = code.indexOf(endMarker);
          if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
            return (
              code.slice(0, startIdx) +
              'const transport = normalizeModuleRunnerTransport({\n' +
              '  connect() {},\n' +
              '  disconnect() {},\n' +
              '  async send() {}\n' +
              '});\n' +
              code.slice(endIdx)
            );
          }
        }
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
      manifest: {
        id: '/',
        name: 'Magic Lash HUB',
        short_name: 'MagicLash',
        description: 'Інтелектуальна платформа навчання та управління для індустрії краси.',
        theme_color: '#0A0C10',
        background_color: '#0A0C10',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/^\/api\//],
      },
      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
