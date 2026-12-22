/**
 * Vite configuration. `shared/` (repo root) holds the JSON data shared with the Django backend,
 * so the dev server is allowed to read one level up. `/api` and `/ws` are proxied to Django in dev.
 */
import { defineConfig } from 'vitest/config';
import { wqAssets } from './vite/assets-plugin';

export default defineConfig({
  // Drop-in art from the repository's assets/ folder (see vite/assets-plugin.ts).
  plugins: [wqAssets('../assets')],
  server: {
    fs: { allow: ['..'] },
    proxy: {
      '/api': 'http://localhost:8000',
      '/ws': { target: 'ws://localhost:8000', ws: true },
    },
  },
  build: {
    target: 'es2022',
    assetsDir: 'build', // '/assets/' is reserved for drop-in art
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // Libraries change rarely: keep them in their own long-cached files so a game update only
        // re-downloads the app code (review 5.1).
        manualChunks(id: string) {
          if (id.includes('node_modules/three/')) return 'vendor-three';
          if (id.includes('node_modules/i18next')) return 'vendor-i18n';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
