import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
const version = '0.10005'; // Public web patch label, independent of package SemVer.

const spark = process.env.VITE_SPARK === '1';
const revision = process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || '';
const buildId = /^[a-f0-9]{7,40}$/i.test(revision)
  ? revision.slice(0, 7)
  : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ') + ' TH';

function readCardCatalogVersion(): string {
  try {
    const src = fs.readFileSync(path.resolve(__dirname, 'src/engine/cardCatalogVersion.ts'), 'utf8');
    const match = src.match(/CARD_CATALOG_VERSION\s*=\s*'([^']+)'/);
    if (match?.[1]) return match[1];
  } catch {
    // Fallback if version file has not been generated yet
  }
  return 'dev';
}

function browserCardCatalogPlugin(): Plugin {
  const browserSource = path.resolve(__dirname, 'src/engine/cardCatalogSource.browser.ts');
  return {
    name: 'arcane-browser-card-catalog',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || importer.replace(/\\/g, '/').endsWith('src/engine/cardCatalogSource.browser.ts')) {
        return null;
      }
      const normalized = source.replace(/\\/g, '/');
      if (
        normalized === './cardCatalogSource' ||
        normalized === './cardCatalogSource.ts' ||
        normalized === '@/engine/cardCatalogSource' ||
        normalized.endsWith('/engine/cardCatalogSource') ||
        normalized.endsWith('/engine/cardCatalogSource.ts')
      ) {
        return browserSource;
      }
      return null;
    },
  };
}

function browserLobbyLazyModulesPlugin(): Plugin {
  const browserSource = path.resolve(__dirname, 'src/store/lobbyLazyModules.browser.ts');
  return {
    name: 'arcane-browser-lobby-lazy-modules',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || importer.replace(/\\/g, '/').endsWith('src/store/lobbyLazyModules.browser.ts')) {
        return null;
      }
      const normalized = source.replace(/\\/g, '/');
      if (
        normalized === './lobbyLazyModules' ||
        normalized === './lobbyLazyModules.ts' ||
        normalized === '@/store/lobbyLazyModules' ||
        normalized.endsWith('/store/lobbyLazyModules') ||
        normalized.endsWith('/store/lobbyLazyModules.ts')
      ) {
        return browserSource;
      }
      return null;
    },
  };
}

export default defineConfig(({ command, mode }) => {
  if (spark && command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const required = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID', 'DATABASE_URL'];
    const missing = required.filter(key => !env['VITE_FIREBASE_' + key]?.trim());
    if (missing.length) throw new Error('Spark build is missing public Firebase config: ' + missing.join(', '));
  }
  const base = spark ? '/Arcane-Tavern-Web/' : '/';
  const catalogVersion = readCardCatalogVersion();
  let resolvedBase = base;
  return {
  base,
  plugins: [browserCardCatalogPlugin(), browserLobbyLazyModulesPlugin(), react(), {
    name: 'arcane-build-label',
    configResolved(config) {
      resolvedBase = config.base;
    },
    transformIndexHtml: {
      order: 'post' as const,
      handler(html, ctx) {
        const tags: Array<{
          tag: string;
          injectTo: 'head' | 'body';
          attrs?: Record<string, string>;
          children?: string;
        }> = [
          {
            tag: 'link',
            injectTo: 'head',
            attrs: {
              rel: 'preload',
              href: `${resolvedBase}data/card-catalog.json?v=${catalogVersion}`,
              as: 'fetch',
              crossorigin: 'anonymous',
            },
          },
        ];

        // Parallelize cold-boot downloads: preload App & Locale chunks alongside card-catalog.json
        // while main.tsx still guarantees hydrateCardCatalog() completes before evaluating App.
        if (ctx.bundle) {
          const preloadFiles = new Set<string>();
          for (const output of Object.values(ctx.bundle)) {
            if (output.type === 'chunk' && (output.name === 'App' || output.name === 'Locale')) {
              preloadFiles.add(output.fileName);
              for (const imp of output.imports) {
                preloadFiles.add(imp);
              }
            }
          }
          for (const fileName of preloadFiles) {
            const href = `${resolvedBase}${fileName}`;
            if (!html.includes(`href="${href}"`) && !html.includes(`src="${href}"`)) {
              tags.push({
                tag: 'link',
                injectTo: 'head',
                attrs: {
                  rel: 'modulepreload',
                  crossorigin: '',
                  href,
                },
              });
            }
          }
        }

        tags.push({
          tag: 'span',
          injectTo: 'body',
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
        });
        return tags;
      },
    },
  }],
  worker: {
    format: 'es',
    plugins: () => [browserCardCatalogPlugin()],
  },
  clearScreen: false,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) {
            return 'vendor-react';
          }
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