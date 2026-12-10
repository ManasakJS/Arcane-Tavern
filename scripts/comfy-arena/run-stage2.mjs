/**
 * Stage 2 Runner: TRELLIS.2 Image-to-GLB Mesh & PBR Bake via ComfyUI API
 *
 * Usage:
 *   node scripts/comfy-arena/run-stage2.mjs --dry-run
 *   node scripts/comfy-arena/run-stage2.mjs
 *   node scripts/comfy-arena/run-stage2.mjs --only heraldic_compass_banner,temple_column_tall
 *   node scripts/comfy-arena/run-stage2.mjs --skip-existing
 *   node scripts/comfy-arena/run-stage2.mjs --no-upsample --no-normals
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ComfyClient } from './comfyClient.mjs';
import {
  buildStage2Trellis2Workflow,
  STAGE2_SAVE_GLB_NODE_ID,
} from './workflows/stage2-trellis2-glb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const MANIFEST_PATH = path.join(__dirname, 'manifest.json');
const CONCEPTS_DIR = path.join(__dirname, 'output', 'concepts');
const GLB_OUT_DIR = path.join(ROOT_DIR, 'public', 'models', 'arena');
const REPORT_PATH = path.join(__dirname, 'output', 'glb-report.json');

function parseArgs(argv) {
  const args = {
    only: null,
    skipExisting: false,
    dryRun: false,
    noUpsample: false,
    noNormals: false,
    noAo: false,
    upsampleRes: null,
    remeshRes: null,
  };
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
    } else if (a === '--skip-existing') {
      args.skipExisting = true;
    } else if (a === '--dry-run') {
      args.dryRun = true;
    } else if (a === '--no-upsample') {
      args.noUpsample = true;
    } else if (a === '--no-normals') {
      args.noNormals = true;
    } else if (a === '--no-ao') {
      args.noAo = true;
    } else if (a === '--upsample-res' && argv[i + 1]) {
      args.upsampleRes = Number.parseInt(argv[i + 1], 10);
      i += 1;
    } else if (a === '--remesh-res' && argv[i + 1]) {
      args.remeshRes = Number.parseInt(argv[i + 1], 10);
      i += 1;
    }
  }
  return args;
}

/**
 * Resolve all active required & optional input specs for a node given live inputs,
 * including COMFY_DYNAMICCOMBO_V3 sub-inputs (e.g. sign_mode.fill).
 */
function resolveNodeInputSpecs(nodeDef, liveInputs) {
  const required = {};
  const optional = {};

  function collect(srcMap, targetMap, prefix = '') {
    if (!srcMap) return;
    for (const [key, spec] of Object.entries(srcMap)) {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      const ioType = spec?.[0];
      const meta = spec?.[1] || {};
      targetMap[fullKey] = spec;

      if (ioType === 'COMFY_DYNAMICCOMBO_V3' && Array.isArray(meta.options)) {
        const chosen = liveInputs[fullKey];
        const match = meta.options.find((opt) => opt.key === chosen);
        if (match?.inputs) {
          collect(match.inputs.required, required, fullKey);
          collect(match.inputs.optional, optional, fullKey);
        }
      }
    }
  }

  collect(nodeDef.input?.required, required);
  collect(nodeDef.input?.optional, optional);
  return { required, optional };
}

function getAllowedComboOptions(spec) {
  if (!Array.isArray(spec)) return null;
  if (Array.isArray(spec[0])) return spec[0];
  if (spec[0] === 'COMBO' && Array.isArray(spec[1]?.options)) return spec[1].options;
  if (spec[0] === 'COMFY_DYNAMICCOMBO_V3' && Array.isArray(spec[1]?.options)) {
    return spec[1].options.map((o) => o.key);
  }
  return null;
}

function typesCompatible(srcType, dstType) {
  if (!srcType || !dstType) return true;
  if (srcType === '*' || dstType === '*') return true;
  const dstSet = new Set(String(dstType).split(',').map((s) => s.trim()));
  return dstSet.has(String(srcType).trim());
}

/**
 * Validate an entire API prompt graph against live ComfyUI /object_info.
 * Returns array of error strings (empty if valid).
 */
function validateGraphAgainstObjectInfo(graph, objectInfo, { allowUnuploadedLoadImage = false } = {}) {
  const errors = [];

  for (const [nodeId, node] of Object.entries(graph)) {
    const def = objectInfo[node.class_type];
    if (!def) {
      errors.push(`Node ${nodeId} (${node.class_type}): missing from /object_info`);
      continue;
    }

    const inputs = node.inputs || {};
    const { required, optional } = resolveNodeInputSpecs(def, inputs);
    const allSpecs = { ...required, ...optional };

    // 1. Check required inputs exist
    for (const reqKey of Object.keys(required)) {
      if (!(reqKey in inputs)) {
        errors.push(`Node ${nodeId} (${node.class_type}): missing required input "${reqKey}"`);
      }
    }

    // 2. Check each provided input key, link target, and combo/range value
    for (const [key, val] of Object.entries(inputs)) {
      const spec = allSpecs[key];
      if (!spec) {
        errors.push(`Node ${nodeId} (${node.class_type}): unknown input "${key}"`);
        continue;
      }

      if (Array.isArray(val) && val.length === 2 && typeof val[0] === 'string' && typeof val[1] === 'number') {
        const [srcId, srcSlot] = val;
        const srcNode = graph[srcId];
        if (!srcNode) {
          errors.push(`Node ${nodeId} (${node.class_type}).${key}: links to missing node "${srcId}"`);
          continue;
        }
        const srcDef = objectInfo[srcNode.class_type];
        if (!srcDef) continue;
        const outTypes = srcDef.output || [];
        if (srcSlot < 0 || srcSlot >= outTypes.length) {
          errors.push(
            `Node ${nodeId} (${node.class_type}).${key}: output slot ${srcSlot} out of range for ${srcNode.class_type}`,
          );
          continue;
        }
        const expectedType = spec[0];
        if (!typesCompatible(outTypes[srcSlot], expectedType)) {
          errors.push(
            `Node ${nodeId} (${node.class_type}).${key}: type mismatch (${outTypes[srcSlot]} -> ${expectedType})`,
          );
        }
      } else {
        // Scalar / combo validation
        const isImageUpload = spec[1]?.image_upload === true || (node.class_type === 'LoadImage' && key === 'image');
        if (isImageUpload) {
          if (!allowUnuploadedLoadImage && (typeof val !== 'string' || val.trim().length === 0)) {
            errors.push(`Node ${nodeId} (${node.class_type}).${key}: expected non-empty uploaded image path`);
          }
          continue;
        }
        const allowed = getAllowedComboOptions(spec);
        if (allowed && !allowed.includes(val)) {
          errors.push(
            `Node ${nodeId} (${node.class_type}).${key}: value ${JSON.stringify(val)} not in allowed options ${JSON.stringify(allowed)}`,
          );
        }
        const ioType = spec[0];
        const meta = spec[1] || {};
        if ((ioType === 'INT' || ioType === 'FLOAT') && typeof val === 'number') {
          if (meta.min !== undefined && val < meta.min) {
            errors.push(`Node ${nodeId} (${node.class_type}).${key}: ${val} < min ${meta.min}`);
          }
          if (meta.max !== undefined && val > meta.max) {
            errors.push(`Node ${nodeId} (${node.class_type}).${key}: ${val} > max ${meta.max}`);
          }
        }
      }
    }
  }

  return errors;
}

/**
 * Inspect a GLB v2 file's JSON chunk for triangle count, vertex count, and bounding box.
 */
function inspectGlbStats(glbPath) {
  const buf = fs.readFileSync(glbPath);
  const sizeBytes = buf.length;
  if (sizeBytes < 20 || buf.readUInt32LE(0) !== 0x46546c67) {
    return { sizeBytes, validGlb: false, triangles: null, vertices: null, bounds: null };
  }
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  if (chunk0Type !== 0x4e4f534a || 20 + chunk0Len > sizeBytes) {
    return { sizeBytes, validGlb: false, triangles: null, vertices: null, bounds: null };
  }

  const gltf = JSON.parse(buf.subarray(20, 20 + chunk0Len).toString('utf-8'));
  const accessors = gltf.accessors || [];
  let triangles = 0;
  let vertices = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posAccIdx = prim.attributes?.POSITION;
      const posAcc = posAccIdx !== undefined ? accessors[posAccIdx] : null;
      if (posAcc) {
        vertices += posAcc.count || 0;
        if (Array.isArray(posAcc.min) && Array.isArray(posAcc.max)) {
          for (let k = 0; k < 3; k += 1) {
            if (posAcc.min[k] < min[k]) min[k] = posAcc.min[k];
            if (posAcc.max[k] > max[k]) max[k] = posAcc.max[k];
          }
        }
      }
      if (prim.indices !== undefined && accessors[prim.indices]) {
        triangles += Math.floor((accessors[prim.indices].count || 0) / 3);
      } else if (posAcc) {
        triangles += Math.floor((posAcc.count || 0) / 3);
      }
    }
  }

  const hasBounds = Number.isFinite(min[0]) && Number.isFinite(max[0]);
  return {
    sizeBytes,
    validGlb: true,
    triangles,
    vertices,
    textures: (gltf.images || []).length,
    bounds: hasBounds
      ? {
          width: Number((max[0] - min[0]).toFixed(4)),
          height: Number((max[1] - min[1]).toFixed(4)),
          depth: Number((max[2] - min[2]).toFixed(4)),
          min: min.map((n) => Number(n.toFixed(4))),
          max: max.map((n) => Number(n.toFixed(4))),
        }
      : null,
  };
}

function buildGlbReport(manifest) {
  const budget = manifest.budget || { maxTotalInstancedTriangles: 80000, targetBundleMb: 15 };
  const entries = [];
  let totalSizeBytes = 0;
  let totalInstancedTriangles = 0;
  let generatedAssets = 0;

  for (const asset of manifest.assets) {
    const glbPath = path.join(GLB_OUT_DIR, `${asset.id}.glb`);
    const exists = fs.existsSync(glbPath);
    const stats = exists ? inspectGlbStats(glbPath) : null;
    const sizeBytes = stats?.sizeBytes || 0;
    const actualTris = stats?.triangles ?? null;
    const effectiveTris = actualTris ?? asset.targetTriangles;
    const instancedTris = effectiveTris * asset.instances;

    if (exists) {
      generatedAssets += 1;
      totalSizeBytes += sizeBytes;
    }
    totalInstancedTriangles += instancedTris;

    entries.push({
      id: asset.id,
      conceptSource: asset.conceptSource || 'sdxl',
      file: path.relative(ROOT_DIR, glbPath).replace(/\\/g, '/'),
      exists,
      sizeBytes,
      sizeKb: Number((sizeBytes / 1024).toFixed(1)),
      targetTriangles: asset.targetTriangles,
      actualTriangles: actualTris,
      vertices: stats?.vertices ?? null,
      textures: stats?.textures ?? null,
      textureSize: asset.textureSize,
      instances: asset.instances,
      instancedTriangles: instancedTris,
      emissiveNight: Boolean(asset.emissiveNight),
      meshBounds: stats?.bounds ?? null,
      targetWorldBounds: asset.targetWorldBounds,
    });
  }

  const totalSizeMb = Number((totalSizeBytes / (1024 * 1024)).toFixed(3));
  const report = {
    generatedAt: new Date().toISOString(),
    biome: manifest.biome,
    totalAssets: manifest.assets.length,
    generatedAssets,
    totalSizeBytes,
    totalSizeMb,
    targetBundleMb: budget.targetBundleMb,
    withinBundleBudget: totalSizeMb <= budget.targetBundleMb,
    totalInstancedTriangles,
    maxTotalInstancedTriangles: budget.maxTotalInstancedTriangles,
    withinTriBudget: totalInstancedTriangles <= budget.maxTotalInstancedTriangles,
    assets: entries,
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  return report;
}

function extractSavedGlbFile(entry) {
  const out = entry.outputs?.[STAGE2_SAVE_GLB_NODE_ID];
  if (!out) return null;
  const list = out['3d'] || out.gltf || out.meshes || out.files || [];
  return Array.isArray(list) && list.length > 0 ? list[0] : null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  const client = new ComfyClient();

  const stats = await client.checkHealth();
  console.log(
    `Connected to ComfyUI ${stats.system.comfyui_version} | GPU: ${stats.devices?.[0]?.name || 'unknown'}`,
  );

  const objectInfo = await client.getObjectInfo();

  const stage2Config = {
    ...(manifest.stage2 || {}),
    ...(args.noUpsample ? { useUpsample: false } : {}),
    ...(args.noNormals ? { bakeNormalMap: false } : {}),
    ...(args.noAo ? { bakeAO: false } : {}),
    ...(args.upsampleRes ? { upsampleResolution: args.upsampleRes } : {}),
    ...(args.remeshRes ? { remeshResolution: args.remeshRes } : {}),
  };

  const selected = args.only
    ? manifest.assets.filter((a) => args.only.has(a.id))
    : manifest.assets;

  if (selected.length === 0) {
    throw new Error('No matching asset IDs found for --only filter.');
  }

  console.log(
    `Stage 2 mode: ${args.dryRun ? 'DRY-RUN (no GPU execution)' : 'LIVE'} | ` +
      `upsample=${stage2Config.useUpsample ? stage2Config.upsampleResolution : 'OFF(512-base)'} | ` +
      `remesh=${stage2Config.remeshResolution} | normals=${stage2Config.bakeNormalMap} | ao=${stage2Config.bakeAO}`,
  );

  let validationFailures = 0;
  for (let i = 0; i < selected.length; i += 1) {
    const asset = selected[i];
    const cutoutPath = path.join(CONCEPTS_DIR, `${asset.id}_cutout.png`);
    const cutoutExists = fs.existsSync(cutoutPath);
    const glbDest = path.join(GLB_OUT_DIR, `${asset.id}.glb`);

    if (args.dryRun) {
      const graph = buildStage2Trellis2Workflow({
        id: asset.id,
        inputImageName: `arcane_arena/${asset.id}_cutout.png`,
        seed: asset.seed,
        targetTriangles: asset.targetTriangles,
        textureSize: asset.textureSize,
        stage2Config,
      });
      const errs = validateGraphAgainstObjectInfo(graph, objectInfo, {
        allowUnuploadedLoadImage: true,
      });
      if (errs.length > 0) {
        validationFailures += 1;
        console.error(`\n[FAIL] ${asset.id}:`);
        for (const e of errs) console.error(`  - ${e}`);
      } else {
        console.log(
          `[OK] ${String(i + 1).padStart(2, '0')}/${selected.length} ${asset.id} ` +
            `(${asset.targetTriangles} tris x${asset.instances}, tex=${asset.textureSize}px, ` +
            `nodes=${Object.keys(graph).length}, cutout=${cutoutExists ? 'ready' : 'pending Stage 1'})`,
        );
      }
      continue;
    }

    if (args.skipExisting && fs.existsSync(glbDest)) {
      console.log(`\n[${i + 1}/${selected.length}] Skipping existing ${path.relative(ROOT_DIR, glbDest)}`);
      continue;
    }

    if (!cutoutExists) {
      throw new Error(
        `Missing Stage 1 cutout: ${path.relative(ROOT_DIR, cutoutPath)}. Run run-stage1.mjs first.`,
      );
    }

    console.log(
      `\n[${i + 1}/${selected.length}] Generating GLB for ${asset.id} ` +
        `(target=${asset.targetTriangles} tris, tex=${asset.textureSize}px)...`,
    );

    const uploaded = await client.uploadImage(cutoutPath, 'arcane_arena', true);
    const inputImageName = uploaded.subfolder ? `${uploaded.subfolder}/${uploaded.name}` : uploaded.name;

    const graph = buildStage2Trellis2Workflow({
      id: asset.id,
      inputImageName,
      seed: asset.seed,
      targetTriangles: asset.targetTriangles,
      textureSize: asset.textureSize,
      stage2Config,
    });

    const preflightErrs = validateGraphAgainstObjectInfo(graph, objectInfo);
    if (preflightErrs.length > 0) {
      throw new Error(`Stage 2 graph validation failed for ${asset.id}:\n${preflightErrs.join('\n')}`);
    }

    const promptId = await client.queuePrompt(graph);
    const entry = await client.waitForPrompt(promptId, { pollMs: 2000, timeoutMs: 900_000 });
    const glbFile = extractSavedGlbFile(entry);
    if (!glbFile) {
      throw new Error(
        `Missing SaveGLB output for ${asset.id} (prompt ${promptId}). Outputs keys: ${JSON.stringify(Object.keys(entry.outputs?.[STAGE2_SAVE_GLB_NODE_ID] || {}))}`,
      );
    }

    fs.mkdirSync(GLB_OUT_DIR, { recursive: true });
    await client.downloadOutputFile(glbFile, glbDest);
    const stat = inspectGlbStats(glbDest);
    console.log(
      `  -> Saved ${path.relative(ROOT_DIR, glbDest)} (${(stat.sizeBytes / 1024).toFixed(1)} KB, ${stat.triangles ?? '?'} tris)`,
    );

    console.log('  -> Freeing ComfyUI VRAM/cache...');
    await client.freeMemory();
  }

  if (args.dryRun) {
    const totalInstanced = manifest.assets.reduce((acc, a) => acc + a.targetTriangles * a.instances, 0);
    console.log(
      `\nDry-run summary: ${selected.length - validationFailures}/${selected.length} assets validated against live /object_info. ` +
        `Planned instanced tri budget: ${totalInstanced.toLocaleString()} / ${manifest.budget.maxTotalInstancedTriangles.toLocaleString()}.`,
    );
    if (validationFailures > 0) {
      process.exit(1);
    }
    return;
  }

  const report = buildGlbReport(manifest);
  console.log(
    `\nGLB Report written to ${path.relative(ROOT_DIR, REPORT_PATH)}: ` +
      `${report.generatedAssets}/${report.totalAssets} assets | ` +
      `total=${report.totalSizeMb} MB / ${report.targetBundleMb} MB (${report.withinBundleBudget ? 'PASS' : 'OVER BUDGET'}) | ` +
      `instancedTris=${report.totalInstancedTriangles.toLocaleString()} / ${report.maxTotalInstancedTriangles.toLocaleString()}`,
  );

  if (!report.withinBundleBudget) {
    throw new Error(
      `GLB bundle size ${report.totalSizeMb} MB exceeds budget of ${report.targetBundleMb} MB! ` +
        `Consider re-running with --no-normals or lowering textureSize in manifest.json.`,
    );
  }
}

main().catch((err) => {
  console.error('Stage 2 failed:', err);
  process.exit(1);
});
