import { readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    preact(),
    {
      name: 'guichet-assets',
      generateBundle() {
        const source = readFileSync(new URL('./LICENSE', import.meta.url), 'utf8');
        this.emitFile({ type: 'asset', fileName: 'LICENSE.txt', source });
      },
      transformIndexHtml: {
        order: 'post',
        handler: () => [
          { tag: 'link', attrs: { rel: 'icon', href: './favicon.ico', sizes: 'any' } },
          { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './apple-touch-icon.png' } },
          { tag: 'meta', attrs: { property: 'og:title', content: 'Guichet 1' } },
          { tag: 'meta', attrs: { property: 'og:description', content: 'Construis la pire administration du monde.' } },
          { tag: 'meta', attrs: { property: 'og:image', content: 'https://vlebourl.github.io/guichet-1/og.png' } },
          { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
          { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
          { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Un 1 dans un tampon rouge sur papier crème' } },
        ],
      },
    },
    mode !== 'tauri' && VitePWA({
      injectRegister: false,
      registerType: 'prompt',
      manifest: {
        id: './',
        name: 'Guichet 1',
        short_name: 'Guichet 1',
        description: 'Construis la pire administration du monde.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F3EAD3',
        theme_color: '#F3EAD3',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: false,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{html,js,css,svg,png,ico,woff,woff2,webmanifest}', 'LICENSE.txt', 'THIRD-PARTY-NOTICES.md'],
      },
    }),
  ],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
  },
}));
