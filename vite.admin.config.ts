import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

/**
 * Standalone Vite build configuration for the Pink Store EG Admin Dashboard.
 * Deploy dist-admin/ to a separate domain (e.g. https://admin.pinkstoreeg.com).
 */
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'rename-admin-index',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;
        const distDir = path.resolve(__dirname, 'dist-admin');
        const adminHtml = path.join(distDir, 'admin.html');
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(adminHtml) && !fs.existsSync(indexHtml)) {
          fs.renameSync(adminHtml, indexHtml);
        }
        const srcAssets = path.resolve(__dirname, 'src/assets');
        const distAssets = path.resolve(distDir, 'src/assets');
        if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
        }
        if (fs.existsSync(distDir)) {
          fs.writeFileSync(
            path.join(distDir, 'robots.txt'),
            'User-agent: *\nDisallow: /\n',
            'utf-8',
          );
          fs.writeFileSync(
            path.join(distDir, '_headers'),
            [
              '/*',
              '  X-Robots-Tag: noindex, nofollow, noarchive',
              '  X-Content-Type-Options: nosniff',
              '  X-Frame-Options: DENY',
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
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(__dirname, 'admin.html'),
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
