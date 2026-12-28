import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

/**
 * Standalone Vite build configuration for the Pink Store EG Customer Storefront.
 * Deploy dist-storefront/ to your public domain (e.g. https://pinkstoreeg.com).
 */
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'copy-unbundled-src-assets',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;
        const distDir = path.resolve(__dirname, 'dist-storefront');
        const srcAssets = path.resolve(__dirname, 'src/assets');
        const distAssets = path.resolve(distDir, 'src/assets');
        if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
        }
        if (fs.existsSync(distDir)) {
          fs.writeFileSync(
            path.join(distDir, '_headers'),
            [
              '/*',
              '  X-Content-Type-Options: nosniff',
              '  X-Frame-Options: SAMEORIGIN',
              '  Referrer-Policy: strict-origin-when-cross-origin',
              '  Cross-Origin-Opener-Policy: same-origin-allow-popups',
              '',
              '/assets/*',
              '  Cache-Control: public, max-age=31536000, immutable',
              '',
            ].join('\n'),
            'utf-8',
          );
        }
      },
    },
  ],
  build: {
    outDir: 'dist-storefront',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
