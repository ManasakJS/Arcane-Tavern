#!/usr/bin/env node
/**
 * Arcane Tavern Performance Benchmark & Regression Gate
 * Measures:
 *   1. Critical initial page load payload (dist/index.html scripts, modulepreloads, CSS)
 *   2. Production JS/CSS chunks (raw & gzip KB)
 *   3. Runtime static media payloads (3D status VFX textures, painterly assets, vistas, BGM)
 *   4. Runtime micro-benchmarks (match creation & tickClock referential stability / cost)
 *
 * Usage:
 *   node scripts/perf-benchmark.mjs --save-baseline
 *   node scripts/perf-benchmark.mjs --compare
 *   node scripts/perf-benchmark.mjs --json
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DIST_ASSETS = path.join(DIST_DIR, 'assets');
const BASELINE_PATH = path.join(ROOT, 'scripts', 'perf-baseline.json');

function toKB(bytes) {
  return +(bytes / 1024).toFixed(2);
}

function dirBytes(dir, filterFn = () => true) {
  if (!fs.existsSync(dir)) return { bytes: 0, count: 0 };
  let bytes = 0;
  let count = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (filterFn(full, entry.name)) {
        bytes += fs.statSync(full).size;
        count += 1;
      }
    }
  }
  return { bytes, count };
}

function measureDistBundles() {
  if (!fs.existsSync(DIST_ASSETS) || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/ not found. Run `npm.cmd run build` first.');
  }

  const files = fs.readdirSync(DIST_ASSETS);
  const chunks = {};
  let totalAllJsRaw = 0;
  let totalAllJsGzip = 0;

  for (const file of files) {
    if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
    const buf = fs.readFileSync(path.join(DIST_ASSETS, file));
    const gz = zlib.gzipSync(buf).length;
    if (file.endsWith('.js')) {
      totalAllJsRaw += buf.length;
      totalAllJsGzip += gz;
    }
    // Normalize chunk base name (strip Vite hash)
    const ext = path.extname(file);
    const stem = file.replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '');
    const key = `${stem}${ext}`;
    if (!chunks[key] || buf.length > chunks[key].rawBytes) {
      chunks[key] = {
        file,
        rawBytes: buf.length,
        gzipBytes: gz,
        rawKB: toKB(buf.length),
        gzipKB: toKB(gz),
      };
    }
  }

  // Parse dist/index.html for exact initial critical path
  const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  const refs = [...new Set([...indexHtml.matchAll(/(?:src|href)="[^"]*assets\/([^"]+)"/g)].map((m) => m[1]))];

  let initialTotalRaw = 0;
  let initialTotalGzip = 0;
  let initialJsRaw = 0;
  let initialJsGzip = 0;
  let initialCssRaw = 0;
  let initialCssGzip = 0;
  const initialFiles = [];

  for (const ref of refs) {
    const full = path.join(DIST_ASSETS, ref);
    if (!fs.existsSync(full)) continue;
    const buf = fs.readFileSync(full);
    const gz = zlib.gzipSync(buf).length;
    initialTotalRaw += buf.length;
    initialTotalGzip += gz;
    if (ref.endsWith('.js')) {
      initialJsRaw += buf.length;
      initialJsGzip += gz;
    } else if (ref.endsWith('.css')) {
      initialCssRaw += buf.length;
      initialCssGzip += gz;
    }
    initialFiles.push({ file: ref, rawKB: toKB(buf.length), gzipKB: toKB(gz) });
  }

  const mainChunk = initialFiles.find((f) => /^index-.*\.js$/.test(f.file)) ?? null;
  const appChunk = initialFiles.find((f) => /^App-.*\.js$/.test(f.file)) ?? null;
  const vendorThreeInInitial = initialFiles.some((f) => f.file.startsWith('vendor-three-'));
  const vendorFirebaseInInitial = initialFiles.some((f) => f.file.startsWith('vendor-firebase-'));
  const vendorMotionInInitial = initialFiles.some((f) => f.file.startsWith('vendor-motion-'));

  // External card-catalog.json (when Tier 1.1 is active)
  const catalogPath = path.join(DIST_DIR, 'data', 'card-catalog.json');
  let catalogRawBytes = 0;
  let catalogGzipBytes = 0;
  if (fs.existsSync(catalogPath)) {
    const buf = fs.readFileSync(catalogPath);
    catalogRawBytes = buf.length;
    catalogGzipBytes = zlib.gzipSync(buf).length;
  }

  return {
    initial: {
      requestCount: initialFiles.length + (catalogRawBytes > 0 ? 1 : 0),
      totalRawKB: toKB(initialTotalRaw),
      totalGzipKB: toKB(initialTotalGzip),
      totalWithCatalogRawKB: toKB(initialTotalRaw + catalogRawBytes),
      totalWithCatalogGzipKB: toKB(initialTotalGzip + catalogGzipBytes),
      catalogRawKB: toKB(catalogRawBytes),
      catalogGzipKB: toKB(catalogGzipBytes),
      jsRawKB: toKB(initialJsRaw),
      jsGzipKB: toKB(initialJsGzip),
      cssRawKB: toKB(initialCssRaw),
      cssGzipKB: toKB(initialCssGzip),
      mainChunkRawKB: mainChunk?.rawKB ?? 0,
      mainChunkGzipKB: mainChunk?.gzipKB ?? 0,
      appChunkRawKB: appChunk?.rawKB ?? 0,
      appChunkGzipKB: appChunk?.gzipKB ?? 0,
      vendorThreeInInitial,
      vendorFirebaseInInitial,
      vendorMotionInInitial,
      files: initialFiles,
    },
    totals: {
      allJsRawKB: toKB(totalAllJsRaw),
      allJsGzipKB: toKB(totalAllJsGzip),
      chunkCount: Object.keys(chunks).length,
    },
    keyChunks: {
      mainJs: chunks['index.js'] ?? null,
      appJs: chunks['App.js'] ?? null,
      localeJs: chunks['Locale.js'] ?? null,
      gameBoardJs: chunks['GameBoard.js'] ?? null,
      vendorThreeJs: chunks['vendor-three.js'] ?? null,
      vendorFirebaseJs: chunks['vendor-firebase.js'] ?? null,
      vendorReactJs: chunks['vendor-react.js'] ?? null,
      vendorMotionJs: chunks['vendor-motion.js'] ?? null,
      vfxCanvasJs: chunks['VfxCanvas.js'] ?? null,
      pveCampaignJs: chunks['PveCampaign.js'] ?? null,
      aiWorkerJs: chunks['aiWorker.js'] ?? null,
    },
  };
}

function measureAssets() {
  const statusVfxFreeze = dirBytes(path.join(ROOT, 'public/vfx/freeze'), (_, n) => /\.(png|webp|jpg)$/i.test(n));
  const statusVfxWet = dirBytes(path.join(ROOT, 'public/vfx/wet'), (_, n) => /\.(png|webp|jpg)$/i.test(n));
  const statusVfxBurn = dirBytes(path.join(ROOT, 'public/vfx/burn'), (_, n) => /\.(png|webp|jpg)$/i.test(n));
  const statusVfxTotalBytes = statusVfxFreeze.bytes + statusVfxWet.bytes + statusVfxBurn.bytes;
  const painterly = dirBytes(path.join(ROOT, 'src/assets/arena-painterly'), (_, n) => /\.(png|webp|jpg)$/i.test(n));
  const vistas = dirBytes(path.join(ROOT, 'public/textures'), (_, n) => /^temple_vista_.*\.(png|webp|jpg)$/i.test(n));
  const bgm = dirBytes(path.join(ROOT, 'public/audio/bgm'), (_, n) => /\.(ogg|wav|mp3|m4a)$/i.test(n));
  const cardArtDir = path.join(ROOT, 'public/card-art');
  const cardArt = dirBytes(cardArtDir, (_, n) => /\.webp$/i.test(n));
  let cardArtOver150Count = 0;
  let cardArtOver250Count = 0;
  if (fs.existsSync(cardArtDir)) {
    for (const entry of fs.readdirSync(cardArtDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.webp$/i.test(entry.name)) continue;
      const sz = fs.statSync(path.join(cardArtDir, entry.name)).size;
      if (sz > 150 * 1024) cardArtOver150Count += 1;
      if (sz > 250 * 1024) cardArtOver250Count += 1;
    }
  }

  return {
    statusVfxTexturesKB: toKB(statusVfxTotalBytes),
    statusVfxFileCount: statusVfxFreeze.count + statusVfxWet.count + statusVfxBurn.count,
    painterlyAssetsKB: toKB(painterly.bytes),
    painterlyFileCount: painterly.count,
    vistaTexturesKB: toKB(vistas.bytes),
    bgmAudioKB: toKB(bgm.bytes),
    cardArtKB: toKB(cardArt.bytes),
    cardArtFileCount: cardArt.count,
    cardArtOver150Count,
    cardArtOver250Count,
  };
}

function measureRuntime() {
  const raw =
    process.platform === 'win32'
      ? execFileSync(
          'cmd.exe',
          ['/d', '/s', '/c', 'npx.cmd vitest run --config scripts/vitest.perf.config.ts'],
          {
            cwd: ROOT,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        )
      : execFileSync('npx', ['vitest', 'run', '--config', 'scripts/vitest.perf.config.ts'], {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
  const lines = raw.trim().split(/\r?\n/);
  const marker = lines.find((l) => l.includes('PERF_RUNTIME_JSON:'));
  if (!marker) throw new Error('Runtime bench did not emit PERF_RUNTIME_JSON:\n' + raw);
  return JSON.parse(marker.slice(marker.indexOf('PERF_RUNTIME_JSON:') + 'PERF_RUNTIME_JSON:'.length));
}

function formatDelta(before, after, lowerIsBetter = true, unit = '') {
  if (typeof before !== 'number' || typeof after !== 'number') return 'n/a';
  const diff = +(after - before).toFixed(2);
  const pct = before === 0 ? 0 : +(((after - before) / before) * 100).toFixed(1);
  const sign = diff > 0 ? '+' : '';
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  const bad = lowerIsBetter ? diff > 0 : diff < 0;
  const tag = diff === 0 ? 'SAME' : good ? 'BETTER' : bad ? 'WORSE' : 'SAME';
  return `${before}${unit} -> ${after}${unit} (${sign}${diff}${unit} / ${sign}${pct}%) [${tag}]`;
}

function main() {
  const args = new Set(process.argv.slice(2));
  const bundlesOnly = args.has('--bundles-only');
  const report = {
    capturedAt: new Date().toISOString(),
    bundles: measureDistBundles(),
    assets: measureAssets(),
    runtime: bundlesOnly ? null : measureRuntime(),
  };

  if (args.has('--save-baseline')) {
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(`Saved baseline to ${path.relative(ROOT, BASELINE_PATH)}`);
  }

  if (args.has('--json')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const b = report.bundles;
  const a = report.assets;
  const r = report.runtime;

  console.log('\n=== ARCANE TAVERN PERFORMANCE SNAPSHOT ===');
  console.log(`Initial Critical JS+CSS : ${b.initial.totalRawKB} KB raw | ${b.initial.totalGzipKB} KB gzip (${b.initial.files.length} JS/CSS files)`);
  if (b.initial.catalogRawKB > 0) {
    console.log(`External Card Catalog   : ${b.initial.catalogRawKB} KB raw | ${b.initial.catalogGzipKB} KB gzip (data/card-catalog.json)`);
    console.log(`Total Cold Boot (+JSON) : ${b.initial.totalWithCatalogRawKB} KB raw | ${b.initial.totalWithCatalogGzipKB} KB gzip (${b.initial.requestCount} requests)`);
  }
  console.log(`Initial Critical JS Only: ${b.initial.jsRawKB} KB raw | ${b.initial.jsGzipKB} KB gzip`);
  console.log(`Main / App JS Chunks    : index=${b.initial.mainChunkRawKB} KB (${b.initial.mainChunkGzipKB} KB gz) | App=${b.initial.appChunkRawKB} KB (${b.initial.appChunkGzipKB} KB gz)`);
  console.log(`Preloaded in index.html : vendor-three=${b.initial.vendorThreeInInitial}, vendor-firebase=${b.initial.vendorFirebaseInInitial}, vendor-motion=${b.initial.vendorMotionInInitial}`);
  console.log(`GameBoard Chunk         : ${b.keyChunks.gameBoardJs?.rawKB ?? 0} KB raw | ${b.keyChunks.gameBoardJs?.gzipKB ?? 0} KB gzip`);
  console.log(`VfxCanvas Chunk         : ${b.keyChunks.vfxCanvasJs?.rawKB ?? 0} KB raw | ${b.keyChunks.vfxCanvasJs?.gzipKB ?? 0} KB gzip`);
  console.log(`aiWorker Chunk          : ${b.keyChunks.aiWorkerJs?.rawKB ?? 0} KB raw | ${b.keyChunks.aiWorkerJs?.gzipKB ?? 0} KB gzip`);
  console.log(`Status VFX Textures     : ${a.statusVfxTexturesKB} KB (${a.statusVfxFileCount} files)`);
  console.log(`Painterly Arena Assets  : ${a.painterlyAssetsKB} KB (${a.painterlyFileCount} files)`);
  console.log(`BGM Audio Assets        : ${a.bgmAudioKB} KB`);
  console.log(`Card Art Assets         : ${(a.cardArtKB / 1024).toFixed(2)} MB (${a.cardArtFileCount} files, >150KB: ${a.cardArtOver150Count}, >250KB: ${a.cardArtOver250Count})`);
  if (r) {
    console.log(`tickClock x200          : ${r.tickClock.elapsedMs} ms | playersRefStable=${r.tickClock.playersRefStablePct}% | boardRefStable=${r.tickClock.boardRefStablePct}%`);
    console.log(`createMatch x50         : ${r.createMatch.totalMs} ms (avg ${r.createMatch.avgMs} ms)`);
  }

  if (args.has('--compare') && fs.existsSync(BASELINE_PATH)) {
    const base = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
    const baseTotalWithCatGzip = base.bundles.initial.totalWithCatalogGzipKB ?? base.bundles.initial.totalGzipKB;
    const baseTotalWithCatRaw = base.bundles.initial.totalWithCatalogRawKB ?? base.bundles.initial.totalRawKB;
    console.log('\n=== COMPARISON VS BASELINE ===');
    console.log(`Initial JS+CSS (gzip)   : ${formatDelta(base.bundles.initial.totalGzipKB, b.initial.totalGzipKB, true, ' KB')}`);
    console.log(`Initial JS+CSS (raw)    : ${formatDelta(base.bundles.initial.totalRawKB, b.initial.totalRawKB, true, ' KB')}`);
    console.log(`Cold Boot +JSON (gzip)  : ${formatDelta(baseTotalWithCatGzip, b.initial.totalWithCatalogGzipKB, true, ' KB')}`);
    console.log(`Cold Boot +JSON (raw)   : ${formatDelta(baseTotalWithCatRaw, b.initial.totalWithCatalogRawKB, true, ' KB')}`);
    console.log(`Initial JS Only (gzip)  : ${formatDelta(base.bundles.initial.jsGzipKB, b.initial.jsGzipKB, true, ' KB')}`);
    console.log(`Initial JS Only (raw)   : ${formatDelta(base.bundles.initial.jsRawKB, b.initial.jsRawKB, true, ' KB')}`);
    console.log(`aiWorker JS (raw)       : ${formatDelta(base.bundles.keyChunks.aiWorkerJs?.rawKB ?? 0, b.keyChunks.aiWorkerJs?.rawKB ?? 0, true, ' KB')}`);
    console.log(`aiWorker JS (gzip)      : ${formatDelta(base.bundles.keyChunks.aiWorkerJs?.gzipKB ?? 0, b.keyChunks.aiWorkerJs?.gzipKB ?? 0, true, ' KB')}`);
    console.log(`GameBoard JS (gzip)     : ${formatDelta(base.bundles.keyChunks.gameBoardJs?.gzipKB ?? 0, b.keyChunks.gameBoardJs?.gzipKB ?? 0, true, ' KB')}`);
    console.log(`Status VFX Textures     : ${formatDelta(base.assets.statusVfxTexturesKB, a.statusVfxTexturesKB, true, ' KB')}`);
    console.log(`Painterly Arena Assets  : ${formatDelta(base.assets.painterlyAssetsKB, a.painterlyAssetsKB, true, ' KB')}`);
    console.log(`BGM Audio Assets        : ${formatDelta(base.assets.bgmAudioKB, a.bgmAudioKB, true, ' KB')}`);
    if (r && base.runtime) {
      console.log(`tickClock x200 (ms)     : ${formatDelta(base.runtime.tickClock.elapsedMs, r.tickClock.elapsedMs, true, ' ms')}`);
      console.log(`playersRefStable (%)    : ${formatDelta(base.runtime.tickClock.playersRefStablePct, r.tickClock.playersRefStablePct, false, '%')}`);
      console.log(`boardRefStable (%)      : ${formatDelta(base.runtime.tickClock.boardRefStablePct, r.tickClock.boardRefStablePct, false, '%')}`);
    }
  }
}

main();
