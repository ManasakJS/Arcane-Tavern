/**
 * Stage 1 Runner: Hybrid LoR Concept Art + BiRefNet RGBA Cutouts via ComfyUI API
 *
 * Supports:
 *  - conceptSource: "sdxl" -> SDXL 1.0 + BiRefNet cutout
 *  - conceptSource: "hero" -> Uploads concepts/hero_src/<id>.png -> BiRefNet cutout
 *
 * Usage:
 *   node scripts/comfy-arena/run-stage1.mjs
 *   node scripts/comfy-arena/run-stage1.mjs --only temple_column_tall,board_corner_ornament --seed-offset 1
 *   node scripts/comfy-arena/run-stage1.mjs --source hero
 *   node scripts/comfy-arena/run-stage1.mjs --skip-existing
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ComfyClient } from './comfyClient.mjs';
import {
  buildStage1ConceptWorkflow,
  STAGE1_RAW_NODE_ID,
  STAGE1_CUTOUT_NODE_ID,
} from './workflows/stage1-sdxl-concept.mjs';
import {
  buildStage1BirefnetCutoutWorkflow,
  STAGE1_BIREFNET_CUTOUT_NODE_ID,
} from './workflows/stage1-birefnet-cutout.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.join(__dirname, 'manifest.json');
const CONCEPTS_DIR = path.join(__dirname, 'output', 'concepts');
const HERO_SRC_DIR = path.join(CONCEPTS_DIR, 'hero_src');
const COMFY_PY =
  process.env.COMFY_PYTHON ||
  'C:\\Users\\DaNTe\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Installs\\ComfyUI\\ComfyUI\\.venv\\Scripts\\python.exe';

function parseArgs(argv) {
  const args = { only: null, seedOffset: 0, skipExisting: false, source: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--only' && argv[i + 1]) {
      args.only = new Set(
        argv[i + 1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
      i += 1;
    } else if (a === '--seed-offset' && argv[i + 1]) {
      args.seedOffset = Number.parseInt(argv[i + 1], 10) || 0;
      i += 1;
    } else if (a === '--skip-existing') {
      args.skipExisting = true;
    } else if (a === '--source' && argv[i + 1]) {
      const val = argv[i + 1].trim().toLowerCase();
      if (val !== 'sdxl' && val !== 'hero') {
        throw new Error(`Invalid --source "${val}"; expected "sdxl" or "hero".`);
      }
      args.source = val;
      i += 1;
    }
  }
  return args;
}

/**
 * Remove stale top-level PNGs in concepts/ that are not part of the current manifest,
 * preserving hero_src/ and all non-stale manifest PNGs.
 */
function pruneStaleConceptPngs(manifest) {
  if (!fs.existsSync(CONCEPTS_DIR)) return;
  const keepNames = new Set(['contact-sheet.png']);
  for (const asset of manifest.assets) {
    keepNames.add(`${asset.id}.png`);
    keepNames.add(`${asset.id}_cutout.png`);
  }

  let removed = 0;
  for (const entry of fs.readdirSync(CONCEPTS_DIR, { withFileTypes: true })) {
    if (!entry.isFile()) continue; // Never touch subdirectories such as hero_src/
    if (!entry.name.toLowerCase().endsWith('.png')) continue;
    if (!keepNames.has(entry.name)) {
      fs.rmSync(path.join(CONCEPTS_DIR, entry.name), { force: true });
      removed += 1;
    }
  }
  if (removed > 0) {
    console.log(`Pruned ${removed} stale PNG(s) from ${path.relative(process.cwd(), CONCEPTS_DIR)}.`);
  }
}

function buildContactSheet(manifest) {
  const sheetPath = path.join(CONCEPTS_DIR, 'contact-sheet.png');
  const items = manifest.assets.map((a, index) => ({
    index: index + 1,
    id: a.id,
    label: a.label,
    sourceTag: (a.conceptSource || 'sdxl').toUpperCase(),
    targetTriangles: a.targetTriangles,
    instances: a.instances,
    textureSize: a.textureSize,
    raw: path.join(CONCEPTS_DIR, `${a.id}.png`),
    cutout: path.join(CONCEPTS_DIR, `${a.id}_cutout.png`),
  }));
  const payloadPath = path.join(CONCEPTS_DIR, '_sheet_items.json');
  fs.writeFileSync(payloadPath, JSON.stringify({ items, out: sheetPath }, null, 2));

  const pyScript = `
import json, os
from PIL import Image, ImageDraw, ImageFont

with open(${JSON.stringify(payloadPath)}, 'r', encoding='utf-8') as f:
    cfg = json.load(f)

items = [it for it in cfg['items'] if os.path.exists(it['cutout'])]
cols = 3
cell_w, cell_h = 420, 476
rows = max(1, (len(items) + cols - 1) // cols)
sheet = Image.new('RGB', (cols * cell_w, rows * cell_h), (24, 27, 34))
draw = ImageDraw.Draw(sheet)

# Checkerboard tile for transparent cutout preview
tile = Image.new('RGB', (380, 380), (42, 46, 56))
tdraw = ImageDraw.Draw(tile)
for y in range(0, 380, 20):
    for x in range(0, 380, 20):
        if ((x // 20) + (y // 20)) % 2 == 0:
            tdraw.rectangle([x, y, x + 19, y + 19], fill=(56, 61, 74))

try:
    font = ImageFont.truetype("arial.ttf", 17)
    font_small = ImageFont.truetype("arial.ttf", 15)
except Exception:
    font = ImageFont.load_default()
    font_small = font

for slot_idx, it in enumerate(items):
    r = slot_idx // cols
    c = slot_idx % cols
    ox = c * cell_w + 20
    oy = r * cell_h + 15
    bg = tile.copy()
    im = Image.open(it['cutout']).convert('RGBA').resize((380, 380), Image.Resampling.LANCZOS)
    bg.paste(im, (0, 0), im)
    sheet.paste(bg, (ox, oy))
    is_hero = it['sourceTag'] == 'HERO'
    border_col = (217, 168, 78) if is_hero else (112, 162, 220)
    draw.rectangle([ox, oy, ox + 380, oy + 380], outline=border_col, width=2)

    badge_bg = (128, 88, 28) if is_hero else (36, 74, 118)
    badge_txt = it['sourceTag']
    draw.rectangle([ox + 6, oy + 6, ox + 72, oy + 30], fill=badge_bg, outline=border_col, width=1)
    draw.text((ox + 14, oy + 9), badge_txt, fill=(255, 244, 214), font=font_small)

    draw.text((ox + 4, oy + 388), f"{it['index']:02d}. {it['id']}", fill=(245, 232, 196), font=font)
    draw.text(
        (ox + 4, oy + 412),
        f"[{it['sourceTag']}] {it['targetTriangles']} tris x{it['instances']} | {it['textureSize']}px",
        fill=(178, 192, 212),
        font=font_small,
    )

sheet.save(cfg['out'])
print("Contact sheet saved:", cfg['out'])
`;
  execFileSync(COMFY_PY, ['-c', pyScript], { stdio: 'inherit' });
  fs.rmSync(payloadPath, { force: true });
}

async function runSdxlAsset(client, cfg, asset, seedOffset) {
  const seed = asset.seed + seedOffset * 1000;
  const positivePrompt = `${cfg.stylePrefix}, ${asset.prompt}`;
  console.log(`  [SDXL] Generating concept & BiRefNet cutout (seed=${seed})...`);

  const graph = buildStage1ConceptWorkflow({
    id: asset.id,
    positivePrompt,
    negativePrompt: cfg.negativePrompt,
    seed,
    checkpointName: cfg.checkpoint,
    bgRemovalModel: cfg.bgRemovalModel,
    width: cfg.width,
    height: cfg.height,
    steps: cfg.steps,
    cfg: cfg.cfg,
    samplerName: cfg.samplerName,
    scheduler: cfg.scheduler,
    bgRemovalResolution: Math.max(cfg.width || 1024, cfg.height || 1024),
  });

  const promptId = await client.queuePrompt(graph);
  const entry = await client.waitForPrompt(promptId, { pollMs: 1000, timeoutMs: 300_000 });

  const rawFiles = entry.outputs?.[STAGE1_RAW_NODE_ID]?.images || [];
  const cutoutFiles = entry.outputs?.[STAGE1_CUTOUT_NODE_ID]?.images || [];
  if (rawFiles.length === 0 || cutoutFiles.length === 0) {
    throw new Error(`Missing output images for ${asset.id} (prompt ${promptId})`);
  }

  const rawDest = path.join(CONCEPTS_DIR, `${asset.id}.png`);
  const cutoutDest = path.join(CONCEPTS_DIR, `${asset.id}_cutout.png`);
  await client.downloadOutputFile(rawFiles[0], rawDest);
  await client.downloadOutputFile(cutoutFiles[0], cutoutDest);
  return { rawDest, cutoutDest };
}

async function runHeroAsset(client, cfg, asset) {
  const heroSrcPath = path.join(HERO_SRC_DIR, `${asset.id}.png`);
  if (!fs.existsSync(heroSrcPath)) {
    throw new Error(
      `Missing hero source PNG: ${path.relative(process.cwd(), heroSrcPath)}. ` +
        `Generate hero_src/${asset.id}.png before running Stage 1 for hero assets.`,
    );
  }

  console.log(`  [HERO] Uploading ${path.relative(process.cwd(), heroSrcPath)} & running BiRefNet cutout...`);
  const uploaded = await client.uploadImage(heroSrcPath, 'arcane_arena', true);
  const inputImageName = uploaded.subfolder ? `${uploaded.subfolder}/${uploaded.name}` : uploaded.name;

  const graph = buildStage1BirefnetCutoutWorkflow({
    id: asset.id,
    inputImageName,
    bgRemovalModel: cfg.bgRemovalModel,
    resolution: Math.max(cfg.width || 1024, cfg.height || 1024),
  });

  const promptId = await client.queuePrompt(graph);
  const entry = await client.waitForPrompt(promptId, { pollMs: 1000, timeoutMs: 300_000 });

  const cutoutFiles = entry.outputs?.[STAGE1_BIREFNET_CUTOUT_NODE_ID]?.images || [];
  if (cutoutFiles.length === 0) {
    throw new Error(`Missing BiRefNet cutout output for ${asset.id} (prompt ${promptId})`);
  }

  const rawDest = path.join(CONCEPTS_DIR, `${asset.id}.png`);
  const cutoutDest = path.join(CONCEPTS_DIR, `${asset.id}_cutout.png`);
  fs.copyFileSync(heroSrcPath, rawDest);
  await client.downloadOutputFile(cutoutFiles[0], cutoutDest);
  return { rawDest, cutoutDest };
}

async function main() {
  const { only, seedOffset, skipExisting, source } = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  const client = new ComfyClient();

  const stats = await client.checkHealth();
  console.log(
    `Connected to ComfyUI ${stats.system.comfyui_version} | GPU: ${stats.devices?.[0]?.name || 'unknown'}`,
  );

  let selected = only
    ? manifest.assets.filter((a) => only.has(a.id))
    : manifest.assets;
  if (source) {
    selected = selected.filter((a) => (a.conceptSource || 'sdxl') === source);
  }

  if (selected.length === 0) {
    throw new Error('No matching asset IDs found for filters.');
  }

  fs.mkdirSync(CONCEPTS_DIR, { recursive: true });
  pruneStaleConceptPngs(manifest);

  const cfg = manifest.stage1;

  for (let i = 0; i < selected.length; i += 1) {
    const asset = selected[i];
    const conceptSource = asset.conceptSource || 'sdxl';
    const rawDest = path.join(CONCEPTS_DIR, `${asset.id}.png`);
    const cutoutDest = path.join(CONCEPTS_DIR, `${asset.id}_cutout.png`);

    if (skipExisting && fs.existsSync(rawDest) && fs.existsSync(cutoutDest)) {
      console.log(`\n[${i + 1}/${selected.length}] Skipping existing ${asset.id} (${conceptSource})`);
      continue;
    }

    console.log(`\n[${i + 1}/${selected.length}] Processing ${asset.id} (source=${conceptSource})`);
    const res =
      conceptSource === 'hero'
        ? await runHeroAsset(client, cfg, asset)
        : await runSdxlAsset(client, cfg, asset, seedOffset);

    console.log(
      `  -> Saved ${path.relative(process.cwd(), res.rawDest)} & ${path.relative(process.cwd(), res.cutoutDest)}`,
    );
  }

  console.log('\nFreeing ComfyUI VRAM/cache after Stage 1...');
  await client.freeMemory();

  console.log('Building contact sheet...');
  buildContactSheet(manifest);
  console.log('Stage 1 complete!');
}

main().catch((err) => {
  console.error('Stage 1 failed:', err);
  process.exit(1);
});
