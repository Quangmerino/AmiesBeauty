import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          vendor: ['react', 'react-dom', 'react-router-dom', 'date-fns', 'lucide-react'],
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Amies Spa & Beauty',
        short_name: 'Amies Spa',
        description: 'Quản lý khách hàng, liệu trình & lịch nhắc Amies Spa & Beauty',
        theme_color: '#B76E79',
        background_color: '#FFFBF9',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'vi',
        start_url: './',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
        // Tin tức thay đổi hằng ngày → không precache, chỉ cache runtime NetworkFirst
        globIgnores: ['**/data/news.json'],
        runtimeCaching: [
          {
            // Khớp cả bản local (./data/news.json) lẫn raw.githubusercontent.com
            urlPattern: ({ url }) => url.pathname.endsWith('/data/news.json'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'amies-news-cache',
              expiration: {
                maxEntries: 5,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },
    }),
  ],
});
