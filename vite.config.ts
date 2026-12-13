import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      includeAssets: ['manifest.webmanifest', 'icons/icon.svg'],
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}'],
        globIgnores: ['data/**'],
        runtimeCaching: [
          {
            urlPattern: /\/data\/.*\.json(\?.*)?$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'pa-all-day-data-v3',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    copyPublicDir: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('/src/content/')) return 'pa-narratives';
          if (norm.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5174,
    host: true,
  },
  preview: {
    port: 4188,
    host: true,
  },
});
