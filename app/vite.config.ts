import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

// Relative base so the same build works on GitHub Pages (/whiteout/) or any static host.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Whiteout',
        short_name: 'Whiteout',
        description: 'The storm agent that keeps working when the grid does not.',
        theme_color: '#0a111c',
        background_color: '#eef1f4',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {src: 'icon-192.png', sizes: '192x192', type: 'image/png'},
          {src: 'icon-512.png', sizes: '512x512', type: 'image/png'},
          {src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
        ],
      },
      workbox: {
        // Everything the app needs is precached, so it opens with no signal at all.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2,json}'],
        navigateFallback: 'index.html',
        // The on-device AI runtime is ~6 MB; precache it so the model works with no signal.
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        runtimeCaching: [
          {
            // Live forecast and alerts: try the network, fall back to the last copy.
            urlPattern: ({url}) => url.hostname === 'api.open-meteo.com' || url.hostname === 'api.weather.gov',
            handler: 'NetworkFirst',
            options: {cacheName: 'weather', networkTimeoutSeconds: 6, expiration: {maxEntries: 40, maxAgeSeconds: 60 * 60 * 72}},
          },
        ],
      },
    }),
  ],
});
