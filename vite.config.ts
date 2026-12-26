import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const version = '0.10001'; // Public web patch label, independent of package SemVer.

const spark = process.env.VITE_SPARK === '1';
const revision = process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || '';
const buildId = /^[a-f0-9]{7,40}$/i.test(revision)
  ? revision.slice(0, 7)
  : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ') + ' TH';

export default defineConfig(({ command, mode }) => {
  if (spark && command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const required = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID', 'DATABASE_URL'];
    const missing = required.filter(key => !env['VITE_FIREBASE_' + key]?.trim());
    if (missing.length) throw new Error('Spark build is missing public Firebase config: ' + missing.join(', '));
  }
  return {
  base: spark ? '/Arcane-Tavern-Web/' : '/',
  plugins: [react(), {
    name: 'arcane-build-label',
    transformIndexHtml() {
      return [{
        tag: 'span',
        injectTo: 'body' as const,
        attrs: {
          id: 'arcane-version',
          style: [
            'position:fixed;top:env(safe-area-inset-top,0px);left:50%;transform:translateX(-50%)',
            'z-index:9999;pointer-events:none;user-select:none;white-space:nowrap',
            'padding:0 8px;border:1px solid #c9a36460;border-top:0;border-radius:0 0 7px 7px',
            'background:#170f0de6;color:#f4d499;font:600 10px/12px ui-monospace,monospace',
          ].join(';'),
        },
        children: `v${version} · ${buildId}`,
      }];
    },
  }],
  clearScreen: false,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/three/') ||
            id.includes('\\three\\') ||
            id.includes('@react-three') ||
            id.includes('postprocessing')
          ) {
            return 'vendor-three';
          }
          if (id.includes('firebase')) {
            return 'vendor-firebase';
          }
          if (id.includes('framer-motion')) {
            return 'vendor-motion';
          }
          if (
            id.includes('/react/') ||
            id.includes('\\react\\') ||
            id.includes('react-dom') ||
            id.includes('scheduler') ||
            id.includes('zustand')
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      'node:crypto': path.resolve(__dirname, 'src/net/browserRandom.ts'),
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      // บอก Vite ให้ข้ามโฟลเดอร์ src-tauri ไปเลย จะได้ไม่เกิด EBUSY
      ignored: ['**/src-tauri/**'],
    },
    proxy: {
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
      },
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  };
});