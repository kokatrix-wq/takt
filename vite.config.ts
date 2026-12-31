/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { versionOgImage } from './src/ogImageVersion';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'takt-og-image-version',
      transformIndexHtml: (html) =>
        versionOgImage(html, readFileSync(new URL('./public/og-image.png', import.meta.url))),
    },
    {
      // `vite preview` ne cherche pas `<adresse>/index.html` ; l'hébergeur, si.
      name: 'takt-preview-pages',
      configurePreviewServer(server) {
        server.middlewares.use((req, _res, next) => {
          const path = (req.url ?? '/').split('?')[0]!.replace(/\/$/, '');
          if (/^(?:\/[\w.-]+)+$/.test(path) && !path.includes('..') && existsSync(`dist${path}/index.html`)) {
            req.url = `${path}/index.html`;
          }
          next();
        });
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('src/data/reports/')) return 'reports-data';
          if (id.includes('node_modules/react-markdown') || id.includes('node_modules/remark-gfm') || id.includes('node_modules/micromark') || id.includes('node_modules/mdast') || id.includes('node_modules/hast')) {
            return 'markdown-vendor';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/zod') || id.includes('node_modules/lucide-react')) {
            return 'ui-vendor';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
