import * as THREE from 'three';

const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export const TEMPLE_TEXTURE_PATHS = {
  limestoneBoard: `${PUBLIC_BASE}vfx/temple/limestone-board.jpg`,
  limestoneBoardNormal: `${PUBLIC_BASE}vfx/temple/limestone-board-normal.png`,
  ruinedStone: `${PUBLIC_BASE}vfx/temple/ruined-stone.png`,
  ruinedStoneNormal: `${PUBLIC_BASE}vfx/temple/ruined-stone-normal.png`,
  tarnishedBronze: `${PUBLIC_BASE}vfx/temple/tarnished-bronze.jpg`,
  tarnishedBronzeNormal: `${PUBLIC_BASE}vfx/temple/tarnished-bronze-normal.png`,
  ivyLeafCluster: `${PUBLIC_BASE}vfx/temple/ivy-leaf-cluster.png`,
  vistaDay: `${PUBLIC_BASE}vfx/temple/temple-vista-day.jpg`,
  vistaNight: `${PUBLIC_BASE}vfx/temple/temple-vista-night.jpg`,
} as const;

export interface TemplePbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap?: THREE.Texture;
  aoMap?: THREE.Texture;
}

export interface TempleTextureBundle {
  boardLimestone: TemplePbrSet;
  courtyardCobble: TemplePbrSet;
  travertineColumn: TemplePbrSet;
  tarnishedBronze: TemplePbrSet;
  brushedGold: TemplePbrSet;
  ivyLeafCluster: THREE.Texture;
  ivyTendril: THREE.Texture;
  mossTuft: THREE.Texture;
  contactAoDisc: THREE.Texture;
  flameTongue: THREE.Texture;
  particleDot: THREE.Texture;
  smokePuff: THREE.Texture;
  autumnLeaf: THREE.Texture;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createFallbackTexture(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function canUseCanvas2D(): boolean {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('2d'));
  } catch {
    return false;
  }
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4,
  clampEdge = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Computes a pixel-aligned Sobel tangent-space Normal Map directly from
 * a grayscale height canvas so low-angle sunlight & moonlight catch every chiseled edge & crack.
 * Optimized with direct index arithmetic to build 2048x2048 maps smoothly with minimal CPU time.
 */
function buildNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  clampEdge = false,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d')!;
  const outImg = nCtx.createImageData(w, h);
  const out = outImg.data;

  const inv255 = 1 / 255;
  const wMax = w - 1;
  const hMax = h - 1;

  for (let y = 0; y < h; y += 1) {
    const ym = clampEdge ? (y > 0 ? y - 1 : 0) : (y > 0 ? y - 1 : hMax);
    const yp = clampEdge ? (y < hMax ? y + 1 : hMax) : (y < hMax ? y + 1 : 0);
    const rowM = ym * w;
    const row0 = y * w;
    const rowP = yp * w;

    for (let x = 0; x < w; x += 1) {
      const xm = clampEdge ? (x > 0 ? x - 1 : 0) : (x > 0 ? x - 1 : wMax);
      const xp = clampEdge ? (x < wMax ? x + 1 : wMax) : (x < wMax ? x + 1 : 0);

      const tl = srcData[(rowM + xm) << 2] * inv255;
      const tc = srcData[(rowM + x) << 2] * inv255;
      const tr = srcData[(rowM + xp) << 2] * inv255;
      const ml = srcData[(row0 + xm) << 2] * inv255;
      const mr = srcData[(row0 + xp) << 2] * inv255;
      const bl = srcData[(rowP + xm) << 2] * inv255;
      const bc = srcData[(rowP + x) << 2] * inv255;
      const br = srcData[(rowP + xp) << 2] * inv255;

      const gx = tr + 2 * mr + br - (tl + 2 * ml + bl);
      const gy = bl + 2 * bc + br - (tl + 2 * tc + tr);
      const nx = -gx * strength;
      const ny = -gy * strength;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const idx = (row0 + x) << 2;
      out[idx] = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      out[idx + 1] = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      out[idx + 2] = ((invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      out[idx + 3] = 255;
    }
  }

  nCtx.putImageData(outImg, 0, 0);
  return finalizeTexture(normCanvas, false, repeatX, repeatY, anisotropy, clampEdge);
}

/**
 * Builds an organic wobbly, chipped limestone flagstone polygon path (NEVER straight strokeRect!).
 */
function buildJitteredSlabPolygon(
  x: number,
  y: number,
  w: number,
  h: number,
  jitter: number,
  cornerChip: number,
  rand: () => number,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const pushEdge = (x0: number, y0: number, x1: number, y1: number, segs: number) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 0; i < segs; i += 1) {
      const t = i / segs;
      const wobble = i === 0 ? 0 : (rand() - 0.5) * jitter;
      pts.push([x0 + dx * t + nx * wobble, y0 + dy * t + ny * wobble]);
    }
  };

  const cTL = cornerChip * (0.6 + rand() * 0.8);
  const cTR = cornerChip * (0.6 + rand() * 0.8);
  const cBR = cornerChip * (0.6 + rand() * 0.8);
  const cBL = cornerChip * (0.6 + rand() * 0.8);

  const sx = Math.max(3, Math.round(w / 28));
  const sy = Math.max(3, Math.round(h / 28));

  pushEdge(x + cTL, y, x + w - cTR, y, sx);
  pts.push([x + w, y + cTR]);
  pushEdge(x + w, y + cTR, x + w, y + h - cBR, sy);
  pts.push([x + w - cBR, y + h]);
  pushEdge(x + w - cBR, y + h, x + cBL, y + h, sx);
  pts.push([x, y + h - cBL]);
  pushEdge(x, y + h - cBL, x, y + cTL, sy);
  return pts;
}

function tracePolygon(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function drawBranchingCrack(
  dCtx: CanvasRenderingContext2D,
  hCtx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  length: number,
  angle: number,
  rand: () => number,
  scale: number,
  depth = 0,
): void {
  let x = startX;
  let y = startY;
  let a = angle;
  const steps = Math.max(5, Math.floor(length / (10 * scale)));
  const lw = Math.max(0.75, (1.45 - depth * 0.45) * scale);

  dCtx.save();
  hCtx.save();
  dCtx.strokeStyle = `rgba(82, 73, 62, ${0.46 - depth * 0.14})`;
  dCtx.lineWidth = lw;
  dCtx.lineCap = 'round';
  hCtx.strokeStyle = depth === 0 ? '#2a2a2a' : '#4a4a4a';
  hCtx.lineWidth = lw * 1.3;
  hCtx.lineCap = 'round';

  dCtx.beginPath();
  hCtx.beginPath();
  dCtx.moveTo(x, y);
  hCtx.moveTo(x, y);

  for (let i = 0; i < steps; i += 1) {
    a += (rand() - 0.5) * 0.64;
    const seg = (length / steps) * (0.65 + rand() * 0.7);
    x += Math.cos(a) * seg;
    y += Math.sin(a) * seg;
    dCtx.lineTo(x, y);
    hCtx.lineTo(x, y);

    if (depth === 0 && i > 1 && i < steps - 1 && rand() < 0.25) {
      drawBranchingCrack(
        dCtx,
        hCtx,
        x,
        y,
        length * (0.35 + rand() * 0.25),
        a + (rand() < 0.5 ? 0.65 : -0.65),
        rand,
        scale,
        1,
      );
    }
  }
  dCtx.stroke();
  hCtx.stroke();
  dCtx.restore();
  hCtx.restore();
}

function paintOrganicMossPatch(
  dCtx: CanvasRenderingContext2D,
  rCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rand: () => number,
  alphaScale: number,
): void {
  const puffs = 3 + Math.floor(rand() * 4);
  for (let i = 0; i < puffs; i += 1) {
    const px = cx + (rand() - 0.5) * radius * 1.1;
    const py = cy + (rand() - 0.5) * radius * 1.1;
    const pr = radius * (0.45 + rand() * 0.65);
    const warm = rand() < 0.45;
    const col = warm ? '104, 126, 72' : '78, 102, 59'; // #687E48 / #4E663B
    const grad = dCtx.createRadialGradient(px, py, 1, px, py, pr);
    grad.addColorStop(0, `rgba(${col}, ${0.58 * alphaScale})`);
    grad.addColorStop(0.55, `rgba(${col}, ${0.26 * alphaScale})`);
    grad.addColorStop(1, `rgba(${col}, 0)`);
    dCtx.fillStyle = grad;
    dCtx.beginPath();
    dCtx.arc(px, py, pr, 0, Math.PI * 2);
    dCtx.fill();

    // Moss is matte/rough
    rCtx.fillStyle = `rgba(245, 245, 245, ${0.35 * alphaScale})`;
    rCtx.beginPath();
    rCtx.arc(px, py, pr * 0.8, 0, Math.PI * 2);
    rCtx.fill();
  }
}

interface FlagstoneGenConfig {
  size: number;
  seed: number;
  anisotropy: number;
  repeatX: number;
  repeatY: number;
  rowFractions: number[];
  gapPx: number;
  jitterPx: number;
  chipPx: number;
  mortarHex: string;
  paletteRgb: Array<[number, number, number]>;
  mossChance: number;
  edgeMossBoost: boolean;
  normalStrength: number;
}

/**
 * Fast tileable 2D value noise + multi-octave domain-warped FBM for organic Calacatta marble veining.
 */
function createTileableNoiseGrid(gridSize: number, seed: number): Float32Array {
  const rand = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] = rand();
  }
  return grid;
}

function sampleTileableNoise(grid: Float32Array, gridSize: number, x: number, y: number): number {
  const fx = ((x % gridSize) + gridSize) % gridSize;
  const fy = ((y % gridSize) + gridSize) % gridSize;
  const x0 = fx | 0;
  const y0 = fy | 0;
  const x1 = (x0 + 1) % gridSize;
  const y1 = (y0 + 1) % gridSize;
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const n00 = grid[y0 * gridSize + x0];
  const n10 = grid[y0 * gridSize + x1];
  const n01 = grid[y1 * gridSize + x0];
  const n11 = grid[y1 * gridSize + x1];
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function sampleTileableFbm(
  grid: Float32Array,
  gridSize: number,
  u: number,
  v: number,
  baseFreq: number,
  octaves = 4,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * sampleTileableNoise(grid, gridSize, u * freq, v * freq);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

/**
 * Generates a tileable 512x512 multi-octave domain-warped FBM Calacatta/Carrara marble veining tile
 * (diffuse overlay + subtle vein roughness/height) so each 2048x2048 board slab receives crisp,
 * natural branching warm-gray (#C7BEB0) and pale antique-gold (#D4BE92) veins with fast build time.
 */
function createCalacattaMarbleVeinTile(seed: number): {
  veinDiffuse: HTMLCanvasElement;
  veinRoughness: HTMLCanvasElement;
  veinHeight: HTMLCanvasElement;
} {
  const s = 512;
  const gridSize = 64;
  const g1 = createTileableNoiseGrid(gridSize, seed);
  const g2 = createTileableNoiseGrid(gridSize, seed + 1337);

  const dC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  const hC = document.createElement('canvas');
  dC.width = rC.width = hC.width = s;
  dC.height = rC.height = hC.height = s;

  const dCtx = dC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;
  const hCtx = hC.getContext('2d')!;
  const dImg = dCtx.createImageData(s, s);
  const rImg = rCtx.createImageData(s, s);
  const hImg = hCtx.createImageData(s, s);
  const dd = dImg.data;
  const rd = rImg.data;
  const hd = hImg.data;

  const invS = 1 / s;
  const PI = Math.PI;

  for (let y = 0; y < s; y += 1) {
    const v = y * invS;
    for (let x = 0; x < s; x += 1) {
      const u = x * invS;

      // Two-stage domain warp for authentic organic flowing marble veins
      const qx = sampleTileableFbm(g1, gridSize, u, v, 4, 4);
      const qy = sampleTileableFbm(g2, gridSize, u + 0.37, v + 0.19, 4, 4);
      const warp1 = sampleTileableFbm(g1, gridSize, u + qx * 0.32, v + qy * 0.32, 4, 4);
      const warp2 = sampleTileableFbm(g2, gridSize, u - qy * 0.28 + 0.14, v + qx * 0.28 + 0.41, 6, 4);

      // Soft cloudy alabaster calcite wash
      const cloud = sampleTileableFbm(g1, gridSize, u + 0.2, v + 0.6, 4, 3);

      // Primary soft warm-gray Calacatta veins (#C7BEB0, subtle opacity 0.25-0.40)
      const phaseGray = (u * 2.0 + v * 1.0) * PI + warp1 * 6.4;
      const ridgeGray = 1.0 - Math.abs(Math.sin(phaseGray));
      const primaryVein = Math.pow(Math.max(0, ridgeGray), 5.5);
      const wispyGray = Math.pow(Math.max(0, 1.0 - Math.abs(Math.sin((u * 1.0 - v * 2.0) * PI + warp2 * 5.2))), 4.0) * 0.45;
      const grayStrength = Math.min(1, primaryVein * 0.82 + wispyGray * 0.55);

      // Delicate secondary pale antique-gold mineral veins (#D4BE92, subtle opacity 0.20-0.30)
      const phaseGold = (u * 2.0 + v * 1.0) * PI + warp1 * 6.4 + 0.28 + (warp2 - 0.5) * 1.4;
      const ridgeGold = 1.0 - Math.abs(Math.sin(phaseGold));
      const goldStrength = Math.pow(Math.max(0, ridgeGold), 9.5);

      // Composite transparent vein layer over slab base
      let r = 199; // #C7BEB0 warm-gray vein base
      let g = 190;
      let b = 176;
      let a = grayStrength * 0.36 + (cloud - 0.5) * 0.08;

      if (goldStrength > 0.05) {
        const gw = goldStrength * 0.28;
        // Blend pale antique-gold #D4BE92 (212, 190, 146)
        r = r * (1 - gw) + 212 * gw;
        g = g * (1 - gw) + 190 * gw;
        b = b * (1 - gw) + 146 * gw;
        a = Math.min(0.46, a + gw * 0.92);
      }

      const idx = (y * s + x) << 2;
      dd[idx] = Math.max(0, Math.min(255, r | 0));
      dd[idx + 1] = Math.max(0, Math.min(255, g | 0));
      dd[idx + 2] = Math.max(0, Math.min(255, b | 0));
      dd[idx + 3] = Math.max(0, Math.min(255, (a * 255) | 0));

      // Honed marble roughness modulation: slightly more matte inside mineral veins
      const rMod = (94 + grayStrength * 26 + goldStrength * 18 + (cloud - 0.5) * 14) | 0;
      rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(76, Math.min(136, rMod));
      rd[idx + 3] = 96;

      // Ultra-subtle vein micro-relief on height map (honed smooth — never rough/noisy)
      const hMod = (132 - grayStrength * 10 - goldStrength * 6 + (cloud - 0.5) * 8) | 0;
      hd[idx] = hd[idx + 1] = hd[idx + 2] = Math.max(112, Math.min(148, hMod));
      hd[idx + 3] = 84;
    }
  }

  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  return { veinDiffuse: dC, veinRoughness: rC, veinHeight: hC };
}

/**
 * Draws a razor-fine branching Calacatta mineral vein filament at full 2048 resolution
 * inside a clipped marble slab so veins remain sharp even under close camera framing.
 */
function drawFineMarbleFilament(
  dCtx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  length: number,
  angle: number,
  isGold: boolean,
  rand: () => number,
  scale: number,
  depth = 0,
): void {
  let x = x0;
  let y = y0;
  let a = angle;
  const steps = Math.max(6, Math.floor(length / (18 * scale)));
  const lw = Math.max(0.7, (isGold ? 1.35 : 2.1 - depth * 0.7) * scale);

  dCtx.save();
  dCtx.strokeStyle = isGold
    ? `rgba(212, 190, 146, ${0.26 - depth * 0.08})` // #D4BE92 pale antique-gold vein
    : `rgba(199, 190, 176, ${0.32 - depth * 0.10})`; // #C7BEB0 soft warm-gray vein
  dCtx.lineWidth = lw;
  dCtx.lineCap = 'round';
  dCtx.beginPath();
  dCtx.moveTo(x, y);

  for (let i = 0; i < steps; i += 1) {
    a += (rand() - 0.5) * 0.42;
    const seg = (length / steps) * (0.7 + rand() * 0.6);
    x += Math.cos(a) * seg;
    y += Math.sin(a) * seg;
    dCtx.lineTo(x, y);

    if (depth === 0 && i > 1 && i < steps - 1 && rand() < 0.24) {
      drawFineMarbleFilament(
        dCtx,
        x,
        y,
        length * (0.36 + rand() * 0.28),
        a + (rand() < 0.5 ? 0.52 : -0.52),
        rand() < 0.45 ? !isGold : isGold,
        rand,
        scale,
        1,
      );
    }
  }
  dCtx.stroke();
  dCtx.restore();
}

/**
 * Hero Asset Sub-Component 1: Honed Calacatta/Carrara Creamy White Marble Board (2048x2048 PBR).
 * Produces map + subtle beveled normalMap + honed roughnessMap (~0.32-0.42 marble / ~0.88 seams) + aoMap:
 * - Warm alabaster/ivory marble tones (#F1EBE0 / #EAE2D3 / #E5DCCB tuned safely below bloom clip)
 * - Multi-octave domain-warped FBM veining: warm-gray (#C7BEB0) + pale antique-gold (#D4BE92)
 * - Clean architectural masonry (perimeter coping + lane-framing ashlar + 16-block radial ring)
 *   with fine delicate warm stone seams (#C2B8A8) and minimal dust/moss strictly at outer corners.
 */
function createArchitecturalBoardPbr(size: number, anisotropy: number): TemplePbrSet {
  const scale = size / 2048;
  const rand = mulberry32(71053);

  const dCanvas = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  const aCanvas = document.createElement('canvas');
  dCanvas.width = hCanvas.width = rCanvas.width = aCanvas.width = size;
  dCanvas.height = hCanvas.height = rCanvas.height = aCanvas.height = size;

  const dCtx = dCanvas.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const aCtx = aCanvas.getContext('2d')!;

  // Fine delicate warm stone seam base (#C2B8A8 — clean architectural marble joints, NEVER dark mud)
  dCtx.fillStyle = '#c2b8a8';
  dCtx.fillRect(0, 0, size, size);
  // Subtle recessed seam height
  hCtx.fillStyle = 'rgb(112, 112, 112)';
  hCtx.fillRect(0, 0, size, size);
  // Matte stone seams (~0.88 -> 224)
  rCtx.fillStyle = 'rgb(224, 224, 224)';
  rCtx.fillRect(0, 0, size, size);
  // Subtle seam AO
  aCtx.fillStyle = 'rgb(206, 206, 206)';
  aCtx.fillRect(0, 0, size, size);

  // Pre-compute domain-warped Calacatta marble vein sheet once (~20ms) and clip per-slab with unique offsets
  const veinTile = createCalacattaMarbleVeinTile(91421);
  const veinDiffusePat = dCtx.createPattern(veinTile.veinDiffuse, 'repeat');
  const veinRoughPat = rCtx.createPattern(veinTile.veinRoughness, 'repeat');
  const veinHeightPat = hCtx.createPattern(veinTile.veinHeight, 'repeat');

  // Warm creamy alabaster/ivory marble palette (calibrated ~4% below bloom clip for crisp Day card contrast!)
  const paletteRgb: Array<[number, number, number]> = [
    [239, 232, 220], // warm creamy alabaster (~#EFE8DC)
    [234, 226, 211], // #EAE2D3 honed Carrara ivory
    [229, 220, 203], // #E5DCCB warm Calacatta cream
    [236, 229, 216], // soft pearl ivory
    [231, 223, 209], // refined warm alabaster
  ];

  // Exact board aspect (10.26 x 7.16) so radial masonry around r=1.56..2.16 is a true circle in 3D
  const boardW = 10.26;
  const boardD = 7.16;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const medRx = (1.56 / boardW) * size;
  const medRy = (1.56 / boardD) * size;
  const ringOutRx = (2.16 / boardW) * size;
  const ringOutRy = (2.16 / boardD) * size;

  const paintMarbleSlab = (
    poly: Array<[number, number]>,
    bx: number,
    by: number,
    bw: number,
    bh: number,
    isPerimeter: boolean,
  ) => {
    const base = paletteRgb[Math.floor(rand() * paletteRgb.length)];
    const drift = (rand() - 0.5) * 9;
    const lumBias = isPerimeter ? -4 : 0;
    const cr = Math.round(THREE.MathUtils.clamp(base[0] + drift + lumBias, 210, 242));
    const cg = Math.round(THREE.MathUtils.clamp(base[1] + drift * 0.96 + lumBias, 202, 236));
    const cb = Math.round(THREE.MathUtils.clamp(base[2] + drift * 0.92 + lumBias, 188, 225));

    // Warm creamy ivory slab face with gentle sheen gradient
    const grad = dCtx.createLinearGradient(bx, by, bx + bw, by + bh);
    grad.addColorStop(0, `rgb(${Math.min(244, cr + 4)},${Math.min(238, cg + 4)},${Math.min(228, cb + 3)})`);
    grad.addColorStop(0.52, `rgb(${cr},${cg},${cb})`);
    grad.addColorStop(1, `rgb(${Math.max(194, cr - 6)},${Math.max(186, cg - 6)},${Math.max(174, cb - 5)})`);

    tracePolygon(dCtx, poly);
    dCtx.fillStyle = grad;
    dCtx.fill();

    // Stamp unique offset/orientation of the domain-warped FBM Calacatta veins inside this slab!
    const vOx = rand() * 512;
    const vOy = rand() * 512;
    const vAngle = (rand() - 0.5) * 0.75;
    if (veinDiffusePat) {
      dCtx.save();
      tracePolygon(dCtx, poly);
      dCtx.clip();
      dCtx.translate(bx + bw * 0.5, by + bh * 0.5);
      dCtx.rotate(vAngle);
      dCtx.translate(-bx - bw * 0.5 + vOx, -by - bh * 0.5 + vOy);
      dCtx.fillStyle = veinDiffusePat;
      dCtx.fillRect(bx - vOx - 160, by - vOy - 160, bw + 320, bh + 320);
      dCtx.restore();
    }

    // Add 1-2 crisp fine secondary mineral veins (warm-gray & pale antique-gold) clipped inside slab
    dCtx.save();
    tracePolygon(dCtx, poly);
    dCtx.clip();
    const veinCount = rand() < 0.62 ? 2 : 1;
    for (let v = 0; v < veinCount; v += 1) {
      const isGold = v === 1 || rand() < 0.42;
      drawFineMarbleFilament(
        dCtx,
        bx + rand() * bw * 0.85,
        by + rand() * bh * 0.85,
        (75 + rand() * 140) * scale,
        0.35 + (rand() - 0.5) * 0.9,
        isGold,
        rand,
        scale,
      );
    }
    dCtx.restore();

    // Fine warm stone edge lip along joint (#C2B8A8 subtle chamfer transition)
    tracePolygon(dCtx, poly);
    dCtx.strokeStyle = 'rgba(182, 171, 154, 0.42)';
    dCtx.lineWidth = Math.max(1.0, 2.0 * scale);
    dCtx.stroke();

    // Smooth honed height map: clean flat marble face with delicate subtle chamfer bevel
    const hVal = Math.round(196 + (rand() - 0.5) * 10);
    tracePolygon(hCtx, poly);
    hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    hCtx.fill();
    if (veinHeightPat) {
      hCtx.save();
      tracePolygon(hCtx, poly);
      hCtx.clip();
      hCtx.fillStyle = veinHeightPat;
      hCtx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
      hCtx.restore();
    }
    tracePolygon(hCtx, poly);
    hCtx.strokeStyle = 'rgb(148, 148, 148)';
    hCtx.lineWidth = Math.max(2.6, 5.4 * scale);
    hCtx.lineJoin = 'round';
    hCtx.stroke();

    // Honed marble roughness map: semi-polished slab face (~0.32-0.42 -> 82..107), matte edge bevel (~0.72)
    const rVal = Math.round(92 + (rand() - 0.5) * 18); // ~0.32..0.40 honed polish
    tracePolygon(rCtx, poly);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fill();
    if (veinRoughPat) {
      rCtx.save();
      tracePolygon(rCtx, poly);
      rCtx.clip();
      rCtx.fillStyle = veinRoughPat;
      rCtx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
      rCtx.restore();
    }
    tracePolygon(rCtx, poly);
    rCtx.strokeStyle = 'rgb(186, 186, 186)';
    rCtx.lineWidth = Math.max(1.8, 3.6 * scale);
    rCtx.stroke();

    // Clean luminous AO inside slab with delicate edge seam shadow
    tracePolygon(aCtx, poly);
    aCtx.fillStyle = 'rgb(254, 254, 254)';
    aCtx.fill();
    aCtx.strokeStyle = 'rgb(228, 228, 228)';
    aCtx.lineWidth = Math.max(1.5, 3.0 * scale);
    aCtx.stroke();
  };

  // --- Layer 1: Architectural Interior Ashlar Marble Slabs framing playable card lanes ---
  const padX = Math.round(size * 0.068);
  const padY = Math.round(size * 0.078);
  const innerW = size - padX * 2;
  const innerH = size - padY * 2;
  const gap = Math.max(2.0, 3.8 * scale); // Fine, delicate architectural seams
  const jitter = 1.2 * scale; // Refined precision-cut temple marble edges
  const chip = 2.6 * scale;

  const courseFractions = [0.135, 0.125, 0.145, 0.095, 0.095, 0.145, 0.125, 0.135];
  const rowPatterns: number[][] = [
    [0.14, 0.17, 0.13, 0.16, 0.15, 0.13, 0.12],
    [0.11, 0.16, 0.15, 0.12, 0.16, 0.17, 0.13],
    [0.16, 0.13, 0.15, 0.14, 0.14, 0.13, 0.15],
    [0.12, 0.15, 0.14, 0.18, 0.14, 0.15, 0.12],
    [0.15, 0.13, 0.16, 0.14, 0.16, 0.13, 0.13],
    [0.13, 0.16, 0.14, 0.13, 0.15, 0.16, 0.13],
    [0.17, 0.12, 0.15, 0.15, 0.13, 0.15, 0.13],
    [0.13, 0.15, 0.14, 0.16, 0.14, 0.14, 0.14],
  ];

  let curY = padY;
  for (let r = 0; r < courseFractions.length; r += 1) {
    const rh =
      r === courseFractions.length - 1
        ? padY + innerH - curY
        : Math.round(courseFractions[r] * innerH);
    const widths = rowPatterns[r % rowPatterns.length];
    let curX = padX;
    for (let c = 0; c < widths.length; c += 1) {
      const rw =
        c === widths.length - 1
          ? padX + innerW - curX
          : Math.round(widths[c] * innerW);
      const x0 = curX + gap * 0.5;
      const y0 = curY + gap * 0.5;
      const w0 = Math.max(16, rw - gap);
      const h0 = Math.max(16, rh - gap);
      const poly = buildJitteredSlabPolygon(x0, y0, w0, h0, jitter, chip, rand);
      paintMarbleSlab(poly, x0, y0, w0, h0, false);
      curX += rw;
    }
    curY += rh;
  }

  // --- Layer 2: Dressed Perimeter Marble Coping Border lining all 4 inner edges ---
  const topBotCount = 12;
  const sideCount = 8;
  for (const isTop of [true, false]) {
    const yBase = isTop ? 0 : size - padY;
    let cxRun = 0;
    for (let i = 0; i < topBotCount; i += 1) {
      const wSpan =
        i === topBotCount - 1
          ? size - cxRun
          : Math.round((size / topBotCount) * (0.88 + rand() * 0.24));
      const x0 = cxRun + gap * 0.5;
      const y0 = yBase + gap * 0.5;
      const w0 = Math.max(18, wSpan - gap);
      const h0 = Math.max(18, padY - gap);
      const poly = buildJitteredSlabPolygon(x0, y0, w0, h0, jitter * 0.8, chip * 0.85, rand);
      paintMarbleSlab(poly, x0, y0, w0, h0, true);
      cxRun += wSpan;
    }
  }
  for (const isLeft of [true, false]) {
    const xBase = isLeft ? 0 : size - padX;
    let cyRun = padY;
    for (let i = 0; i < sideCount; i += 1) {
      const hSpan =
        i === sideCount - 1
          ? size - padY - cyRun
          : Math.round((innerH / sideCount) * (0.88 + rand() * 0.24));
      const x0 = xBase + gap * 0.5;
      const y0 = cyRun + gap * 0.5;
      const w0 = Math.max(18, padX - gap);
      const h0 = Math.max(18, hSpan - gap);
      const poly = buildJitteredSlabPolygon(x0, y0, w0, h0, jitter * 0.8, chip * 0.85, rand);
      paintMarbleSlab(poly, x0, y0, w0, h0, true);
      cyRun += hSpan;
    }
  }

  // --- Layer 3: Radial Carved Marble Coping Masonry embracing the Central Circular Medallion ---
  const drawEllipsePath = (ctx: CanvasRenderingContext2D, rx: number, ry: number) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.closePath();
  };

  drawEllipsePath(dCtx, ringOutRx + gap * 0.65, ringOutRy + gap * 0.65);
  dCtx.fillStyle = '#c2b8a8';
  dCtx.fill();
  drawEllipsePath(hCtx, ringOutRx + gap * 0.65, ringOutRy + gap * 0.65);
  hCtx.fillStyle = 'rgb(112, 112, 112)';
  hCtx.fill();
  drawEllipsePath(rCtx, ringOutRx + gap * 0.65, ringOutRy + gap * 0.65);
  rCtx.fillStyle = 'rgb(224, 224, 224)';
  rCtx.fill();
  drawEllipsePath(aCtx, ringOutRx + gap * 0.65, ringOutRy + gap * 0.65);
  aCtx.fillStyle = 'rgb(206, 206, 206)';
  aCtx.fill();

  const radialBlocks = 16;
  const angGap = 0.009;
  for (let i = 0; i < radialBlocks; i += 1) {
    const a0 = (i / radialBlocks) * Math.PI * 2 + angGap;
    const a1 = ((i + 1) / radialBlocks) * Math.PI * 2 - angGap;
    const midA = (a0 + a1) * 0.5;

    const poly: Array<[number, number]> = [];
    const arcSteps = 5;
    for (let s = 0; s <= arcSteps; s += 1) {
      const a = a0 + ((a1 - a0) * s) / arcSteps;
      poly.push([cx + Math.cos(a) * ringOutRx * 0.992, cy + Math.sin(a) * ringOutRy * 0.992]);
    }
    for (let s = arcSteps; s >= 0; s -= 1) {
      const a = a0 + ((a1 - a0) * s) / arcSteps;
      poly.push([cx + Math.cos(a) * medRx * 1.008, cy + Math.sin(a) * medRy * 1.008]);
    }

    const bx = cx + Math.cos(midA) * (medRx + ringOutRx) * 0.5 - 80 * scale;
    const by = cy + Math.sin(midA) * (medRy + ringOutRy) * 0.5 - 80 * scale;
    paintMarbleSlab(poly, bx, by, 160 * scale, 160 * scale, false);
  }

  // Pale alabaster central medallion socket seat + clean subtle perimeter groove AO
  drawEllipsePath(dCtx, medRx * 1.005, medRy * 1.005);
  dCtx.fillStyle = '#ddd5c7';
  dCtx.fill();
  drawEllipsePath(hCtx, medRx * 1.005, medRy * 1.005);
  hCtx.fillStyle = 'rgb(160, 160, 160)';
  hCtx.fill();
  drawEllipsePath(aCtx, medRx * 1.022, medRy * 1.022);
  aCtx.strokeStyle = 'rgba(165, 160, 152, 0.55)';
  aCtx.lineWidth = Math.max(6, 16 * scale);
  aCtx.stroke();

  // Delicate carved horizontal dividing groove (left & right of medallion)
  const chanH = Math.max(4, 9 * scale);
  const leftEnd = cx - medRx * 1.005;
  const rightStart = cx + medRx * 1.005;
  for (const [xStart, xSpan] of [
    [padX * 0.55, leftEnd - padX * 0.55],
    [rightStart, size - padX * 0.55 - rightStart],
  ]) {
    dCtx.fillStyle = 'rgba(168, 156, 138, 0.45)';
    dCtx.fillRect(xStart, cy - chanH * 0.5, xSpan, chanH);
    hCtx.fillStyle = 'rgb(118, 118, 118)';
    hCtx.fillRect(xStart, cy - chanH * 0.5, xSpan, chanH);
    rCtx.fillStyle = 'rgb(218, 218, 218)';
    rCtx.fillRect(xStart, cy - chanH * 0.5, xSpan, chanH);
  }

  // --- Layer 4: Minimal Weathering — Ultra-Subtle Dust & Tiny Moss ONLY at Outer Inner-Corner Edges ---
  const paintCornerEdgeWhisper = (mx: number, my: number, radius: number, alpha: number) => {
    const puffs = 3 + Math.floor(rand() * 3);
    for (let i = 0; i < puffs; i += 1) {
      const px = mx + (rand() - 0.5) * radius * 0.9;
      const py = my + (rand() - 0.5) * radius * 0.9;
      const pr = radius * (0.38 + rand() * 0.55);
      const isMoss = rand() < 0.52;
      const col = isMoss ? '92, 112, 66' : '168, 156, 138'; // subtle olive moss / pale marble dust
      const g = dCtx.createRadialGradient(px, py, 2, px, py, pr);
      g.addColorStop(0, `rgba(${col}, ${(isMoss ? 0.36 : 0.28) * alpha})`);
      g.addColorStop(0.55, `rgba(${col}, ${(isMoss ? 0.14 : 0.11) * alpha})`);
      g.addColorStop(1, `rgba(${col}, 0)`);
      dCtx.fillStyle = g;
      dCtx.beginPath();
      dCtx.arc(px, py, pr, 0, Math.PI * 2);
      dCtx.fill();

      // Matte dust/moss roughness (~0.88 -> 224)
      rCtx.fillStyle = `rgba(224, 224, 224, ${0.42 * alpha})`;
      rCtx.beginPath();
      rCtx.arc(px, py, pr * 0.78, 0, Math.PI * 2);
      rCtx.fill();
    }
  };

  // Strictly confined to the 4 outer corners + tight gold-border edge joints (zero smudges in center play lanes!)
  const cornerZones: Array<[number, number]> = [
    [size * 0.025, size * 0.032], [size * 0.068, size * 0.020], [size * 0.020, size * 0.082],
    [size * 0.975, size * 0.032], [size * 0.932, size * 0.020], [size * 0.980, size * 0.082],
    [size * 0.025, size * 0.968], [size * 0.072, size * 0.980], [size * 0.020, size * 0.915],
    [size * 0.975, size * 0.968], [size * 0.928, size * 0.980], [size * 0.980, size * 0.915],
  ];
  for (const [mx, my] of cornerZones) {
    paintCornerEdgeWhisper(mx, my, (18 + rand() * 24) * scale, 0.85);
  }

  // --- Layer 5: Subtle Clean Contact AO Vignette right where Marble meets the Brushed Gold Frame ---
  const aoBand = Math.round(size * 0.038);
  const paintEdgeAo = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
    const ag = aCtx.createLinearGradient(x0, y0, x1, y1);
    ag.addColorStop(0, 'rgba(110, 102, 92, 0.56)');
    ag.addColorStop(0.5, 'rgba(176, 170, 162, 0.22)');
    ag.addColorStop(1, 'rgba(255, 255, 255, 0)');
    aCtx.fillStyle = ag;
    aCtx.fillRect(rx, ry, rw, rh);

    const dg = dCtx.createLinearGradient(x0, y0, x1, y1);
    dg.addColorStop(0, 'rgba(118, 106, 90, 0.16)');
    dg.addColorStop(1, 'rgba(118, 106, 90, 0)');
    dCtx.fillStyle = dg;
    dCtx.fillRect(rx, ry, rw, rh);
  };
  paintEdgeAo(0, 0, 0, aoBand, 0, 0, size, aoBand);
  paintEdgeAo(0, size, 0, size - aoBand, 0, size - aoBand, size, aoBand);
  paintEdgeAo(0, 0, aoBand, 0, 0, 0, aoBand, size);
  paintEdgeAo(size, 0, size - aoBand, 0, size - aoBand, 0, aoBand, size);

  const aoMap = finalizeTexture(aCanvas, false, 1, 1, anisotropy, true);
  aoMap.channel = 0;

  return {
    map: finalizeTexture(dCanvas, true, 1, 1, anisotropy, true),
    normalMap: buildNormalMapFromHeightCanvas(hCanvas, 2.0, 1, 1, anisotropy, true),
    roughnessMap: finalizeTexture(rCanvas, false, 1, 1, anisotropy, true),
    aoMap,
  };
}

/**
 * Hero Asset Sub-Component 2: Luminous Brushed Royal/Antique Gold PBR Texture Set.
 * Raised bevel tones (#E2BC64), brushed satin mid-tone (#B88E38), and subtle recessed patina (#6E511B),
 * paired with fine brushed-metal Sobel normalMap & calibrated roughnessMap (~0.28-0.35) so gold gleams
 * crisply against creamy white marble without blowing out to neon orange near corner braziers.
 */
function createBrushedGoldPbr(size: number, anisotropy: number): TemplePbrSet {
  const scale = size / 512;
  const rand = mulberry32(65107);

  const dCanvas = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  dCanvas.width = hCanvas.width = rCanvas.width = size;
  dCanvas.height = hCanvas.height = rCanvas.height = size;

  const dCtx = dCanvas.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  // Luminous brushed royal gold base (#E2BC64 highlight <-> #B88E38 mid-tone)
  const bg = dCtx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#d8b25a');
  bg.addColorStop(0.32, '#e2bc64');
  bg.addColorStop(0.68, '#b88e38');
  bg.addColorStop(1, '#d3ac54');
  dCtx.fillStyle = bg;
  dCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(154, 154, 154)';
  hCtx.fillRect(0, 0, size, size);
  // Satin-brushed gold roughness (~0.31 -> 79)
  rCtx.fillStyle = 'rgb(79, 79, 79)';
  rCtx.fillRect(0, 0, size, size);

  // Fine horizontal brushed-gold anisotropic micro-striations
  for (let i = 0; i < 340; i += 1) {
    const y = rand() * size;
    const h = (0.65 + rand() * 1.65) * scale;
    const bright = rand() < 0.52;
    dCtx.fillStyle = bright ? 'rgba(248, 226, 160, 0.14)' : 'rgba(110, 81, 27, 0.12)'; // #6E511B micro-grooves
    dCtx.fillRect(0, y, size, h);
    hCtx.fillStyle = bright ? 'rgba(196, 196, 196, 0.14)' : 'rgba(116, 116, 116, 0.14)';
    hCtx.fillRect(0, y, size, h);
    // Keep roughness cleanly inside ~0.28..0.35 (71..90)
    rCtx.fillStyle = bright ? 'rgba(71, 71, 71, 0.25)' : 'rgba(92, 92, 92, 0.25)';
    rCtx.fillRect(0, y, size, h);
  }

  // Subtle aged gold luster variations (no muddy dark blobs)
  for (let i = 0; i < 36; i += 1) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = (16 + rand() * 48) * scale;
    const warm = rand() < 0.55;
    const pg = dCtx.createRadialGradient(px, py, 2, px, py, pr);
    pg.addColorStop(0, warm ? 'rgba(235, 200, 112, 0.14)' : 'rgba(110, 81, 27, 0.14)');
    pg.addColorStop(1, 'rgba(184, 142, 56, 0)');
    dCtx.fillStyle = pg;
    dCtx.beginPath();
    dCtx.arc(px, py, pr, 0, Math.PI * 2);
    dCtx.fill();

    rCtx.fillStyle = warm ? 'rgba(72, 72, 72, 0.22)' : 'rgba(96, 96, 96, 0.22)';
    rCtx.beginPath();
    rCtx.arc(px, py, pr * 0.75, 0, Math.PI * 2);
    rCtx.fill();
  }

  return {
    map: finalizeTexture(dCanvas, true, 2.0, 2.0, anisotropy),
    normalMap: buildNormalMapFromHeightCanvas(hCanvas, 1.5, 2.0, 2.0, anisotropy),
    roughnessMap: finalizeTexture(rCanvas, false, 2.0, 2.0, anisotropy),
  };
}

/**
 * Hero Asset Sub-Component 2: Tarnished Antique Bronze / Gold PBR Material Texture Set.
 * Darker oxidized patina (#4A3820) in recessed grooves, warmer brushed gold (#B88A44) on raised bevels,
 * paired with matching Sobel normalMap & roughnessMap so specular gleams selectively without flat orange blow-out.
 */
function createAntiqueBronzePbr(size: number, anisotropy: number): TemplePbrSet {
  const scale = size / 512;
  const rand = mulberry32(64019);

  const dCanvas = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  dCanvas.width = hCanvas.width = rCanvas.width = size;
  dCanvas.height = hCanvas.height = rCanvas.height = size;

  const dCtx = dCanvas.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  // Base brushed antique bronze gradient (#4A3820 patina -> #B88A44 brushed warm gold)
  const bg = dCtx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#9e7538');
  bg.addColorStop(0.32, '#b88a44');
  bg.addColorStop(0.64, '#8b652e');
  bg.addColorStop(1, '#a97e3e');
  dCtx.fillStyle = bg;
  dCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(154, 154, 154)';
  hCtx.fillRect(0, 0, size, size);
  // Base roughness around ~0.38 (97)
  rCtx.fillStyle = 'rgb(98, 98, 98)';
  rCtx.fillRect(0, 0, size, size);

  // Subtle horizontal brushed-metal lathe striations & cast molding lines
  for (let i = 0; i < 240; i += 1) {
    const y = rand() * size;
    const h = (0.8 + rand() * 2.2) * scale;
    const bright = rand() < 0.48;
    dCtx.fillStyle = bright ? 'rgba(222, 184, 108, 0.14)' : 'rgba(74, 56, 32, 0.18)';
    dCtx.fillRect(0, y, size, h);
    hCtx.fillStyle = bright ? 'rgba(210, 210, 210, 0.16)' : 'rgba(92, 92, 92, 0.20)';
    hCtx.fillRect(0, y, size, h);
    rCtx.fillStyle = bright ? 'rgba(72, 72, 72, 0.22)' : 'rgba(148, 148, 148, 0.22)';
    rCtx.fillRect(0, y, size, h);
  }

  // Oxidized dark patina blotches (#4A3820 & subtle aged verdigris whispers) in recessed spots
  for (let i = 0; i < 68; i += 1) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = (12 + rand() * 44) * scale;
    const patina = rand() < 0.82;
    const pg = dCtx.createRadialGradient(px, py, 2, px, py, pr);
    pg.addColorStop(0, patina ? 'rgba(74, 56, 32, 0.36)' : 'rgba(76, 94, 72, 0.18)');
    pg.addColorStop(1, 'rgba(74, 56, 32, 0)');
    dCtx.fillStyle = pg;
    dCtx.beginPath();
    dCtx.arc(px, py, pr, 0, Math.PI * 2);
    dCtx.fill();

    // Patina patches are recessed & rougher (matte ~0.62 -> 158)
    hCtx.fillStyle = 'rgba(72, 72, 72, 0.20)';
    hCtx.beginPath();
    hCtx.arc(px, py, pr * 0.72, 0, Math.PI * 2);
    hCtx.fill();

    rCtx.fillStyle = 'rgba(164, 164, 164, 0.34)';
    rCtx.beginPath();
    rCtx.arc(px, py, pr * 0.8, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Hand-hammered micro-nicks & forged edge wear
  for (let i = 0; i < 620; i += 1) {
    const nx = rand() * size;
    const ny = rand() * size;
    const nr = (0.9 + rand() * 2.4) * scale;
    const nick = rand() < 0.56;
    dCtx.fillStyle = nick ? 'rgba(66, 48, 24, 0.18)' : 'rgba(232, 198, 126, 0.16)';
    dCtx.fillRect(nx, ny, nr * 1.4, nr);
    hCtx.fillStyle = nick ? 'rgba(54, 54, 54, 0.28)' : 'rgba(220, 220, 220, 0.20)';
    hCtx.fillRect(nx, ny, nr * 1.4, nr);
  }

  return {
    map: finalizeTexture(dCanvas, true, 2.2, 2.2, anisotropy),
    normalMap: buildNormalMapFromHeightCanvas(hCanvas, 2.4, 2.2, 2.2, anisotropy),
    roughnessMap: finalizeTexture(rCanvas, false, 2.2, 2.2, anisotropy),
  };
}

/**
 * Multi-pass organic weathered limestone/flagstone PBR generator:
 * - Jittered chipped polygon flagstones (zero straight grid lines)
 * - Soft dusty mortar (#6B6257) + organic moss bleeding from crevices (#4E663B / #687E48)
 * - Per-slab warm cream / weathered beige / cool gray shifts + pitted speckles + cracks
 * - Matching Sobel tangent-space NormalMap + RoughnessMap directly from height canvas!
 */
function createWeatheredFlagstonePbr(cfg: FlagstoneGenConfig): TemplePbrSet {
  const { size, anisotropy, repeatX, repeatY } = cfg;
  const scale = size / 1024;
  const rand = mulberry32(cfg.seed);

  const dCanvas = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  dCanvas.width = hCanvas.width = rCanvas.width = size;
  dCanvas.height = hCanvas.height = rCanvas.height = size;

  const dCtx = dCanvas.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  // Soft weathered warm-gray mortar base (#6E685F — NEVER harsh dark black!)
  dCtx.fillStyle = cfg.mortarHex;
  dCtx.fillRect(0, 0, size, size);
  // Gentler mortar recess so normalMap doesn't carve harsh black grid trenches
  hCtx.fillStyle = '#7c7c7c';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, size, size);

  const gap = Math.max(2, cfg.gapPx * scale);
  const jitter = cfg.jitterPx * scale;
  const chip = cfg.chipPx * scale;

  let curY = 0;
  for (let r = 0; r < cfg.rowFractions.length; r += 1) {
    const rh =
      r === cfg.rowFractions.length - 1
        ? size - curY
        : Math.round(cfg.rowFractions[r] * size);
    // Stagger each course horizontally so vertical joints never form straight columns
    const stagger = Math.round(((r * 0.41 + 0.13) % 1) * size * 0.24);
    let curX = -stagger;
    let colIdx = 0;

    while (curX < size - 2) {
      const rw = Math.round((0.105 + rand() * 0.145) * size);
      const x0 = curX + gap * 0.5;
      const y0 = curY + gap * 0.5;
      const w0 = Math.max(12, rw - gap);
      const h0 = Math.max(12, rh - gap);

      const poly = buildJitteredSlabPolygon(x0, y0, w0, h0, jitter, chip, rand);

      // Pick base hue (warm cream #D9CEBC, weathered beige #BFB4A0, cool gray #9E9A92) + micro drift
      const base = cfg.paletteRgb[Math.floor(rand() * cfg.paletteRgb.length)];
      const drift = (rand() - 0.5) * 16;
      const cr = Math.round(THREE.MathUtils.clamp(base[0] + drift, 105, 240));
      const cg = Math.round(THREE.MathUtils.clamp(base[1] + drift * 0.95, 100, 234));
      const cb = Math.round(THREE.MathUtils.clamp(base[2] + drift * 0.9, 92, 222));

      // Paint beveled stone slab face with subtle directional weathering gradient
      const grad = dCtx.createLinearGradient(x0, y0, x0 + w0, y0 + h0);
      grad.addColorStop(0, `rgb(${Math.min(246, cr + 9)},${Math.min(240, cg + 8)},${Math.min(228, cb + 7)})`);
      grad.addColorStop(0.55, `rgb(${cr},${cg},${cb})`);
      grad.addColorStop(1, `rgb(${Math.max(88, cr - 11)},${Math.max(84, cg - 10)},${Math.max(78, cb - 9)})`);

      tracePolygon(dCtx, poly);
      dCtx.fillStyle = grad;
      dCtx.fill();

      // Soft bevel rim highlight/shadow (subtle warm-gray seam — NO dark black grid lines!)
      dCtx.strokeStyle = 'rgba(110, 104, 95, 0.20)';
      dCtx.lineWidth = Math.max(1.0, 1.8 * scale);
      dCtx.stroke();

      // Height map: gentle stone plateau + softly sloped bevel edge
      const hVal = Math.round(168 + (rand() - 0.5) * 24);
      tracePolygon(hCtx, poly);
      hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
      hCtx.fill();
      hCtx.strokeStyle = 'rgb(126, 126, 126)';
      hCtx.lineWidth = Math.max(1.8, 3.2 * scale);
      hCtx.stroke();

      // Roughness map: worn smooth centers, rougher chipped edges
      const rVal = Math.round(196 + (rand() - 0.5) * 30);
      tracePolygon(rCtx, poly);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fill();

      // Soft cloudy mineral blotch inside slab
      if (rand() < 0.72) {
        const bx = x0 + (0.25 + rand() * 0.5) * w0;
        const by = y0 + (0.25 + rand() * 0.5) * h0;
        const br = Math.max(w0, h0) * (0.35 + rand() * 0.35);
        const darkPatch = rand() < 0.55;
        const bGrad = dCtx.createRadialGradient(bx, by, 2, bx, by, br);
        bGrad.addColorStop(0, darkPatch ? 'rgba(98, 88, 76, 0.14)' : 'rgba(244, 236, 222, 0.16)');
        bGrad.addColorStop(1, 'rgba(128, 120, 108, 0)');
        dCtx.save();
        tracePolygon(dCtx, poly);
        dCtx.clip();
        dCtx.fillStyle = bGrad;
        dCtx.fillRect(x0, y0, w0, h0);
        dCtx.restore();
      }

      // Hairline branching cracks clipped organically within individual slab
      if (rand() < 0.36) {
        dCtx.save();
        hCtx.save();
        tracePolygon(dCtx, poly);
        dCtx.clip();
        tracePolygon(hCtx, poly);
        hCtx.clip();
        drawBranchingCrack(
          dCtx,
          hCtx,
          x0 + rand() * w0,
          y0 + rand() * h0,
          (34 + rand() * 58) * scale,
          rand() * Math.PI * 2,
          rand,
          scale,
        );
        dCtx.restore();
        hCtx.restore();
      }

      // Organic moss bleeding out of crevices & concentrated near board perimeter
      const nearPerimeter =
        cfg.edgeMossBoost &&
        (r === 0 || r === cfg.rowFractions.length - 1 || colIdx === 0 || curX + rw >= size - 8);
      if ((nearPerimeter && rand() < 0.68) || rand() < cfg.mossChance) {
        const mx = x0 + rand() * w0;
        const my = rand() < 0.5 ? y0 : y0 + h0;
        paintOrganicMossPatch(
          dCtx,
          rCtx,
          mx,
          my,
          (14 + rand() * 24) * scale,
          rand,
          nearPerimeter ? 1.05 : 0.72,
        );
      }

      curX += rw;
      colIdx += 1;
    }
    curY += rh;
  }

  // Multi-frequency limestone micro-grain & pitted surface speckles
  const speckles = Math.round(11500 * scale * scale);
  for (let i = 0; i < speckles; i += 1) {
    const sx = rand() * size;
    const sy = rand() * size;
    const ss = (0.85 + rand() * 2.3) * scale;
    const dark = rand() < 0.54;
    dCtx.fillStyle = dark ? 'rgba(78, 69, 58, 0.11)' : 'rgba(246, 240, 228, 0.12)';
    dCtx.fillRect(sx, sy, ss, ss);
    if (i % 2 === 0) {
      hCtx.fillStyle = dark ? 'rgba(42, 42, 42, 0.22)' : 'rgba(226, 226, 226, 0.16)';
      hCtx.fillRect(sx, sy, ss, ss);
    }
  }

  return {
    map: finalizeTexture(dCanvas, true, repeatX, repeatY, anisotropy),
    normalMap: buildNormalMapFromHeightCanvas(hCanvas, cfg.normalStrength, repeatX, repeatY, anisotropy),
    roughnessMap: finalizeTexture(rCanvas, false, repeatX, repeatY, anisotropy),
  };
}

/**
 * Smooth weathered Greek/Roman travertine limestone texture with subtle horizontal stone
 * masonry courses, porous pitting & rain-weathering streaks for arches, columns & balustrades.
 */
function createTravertineColumnPbr(size: number, anisotropy: number): TemplePbrSet {
  const scale = size / 512;
  const rand = mulberry32(93107);

  const dCanvas = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  dCanvas.width = hCanvas.width = rCanvas.width = size;
  dCanvas.height = hCanvas.height = rCanvas.height = size;

  const dCtx = dCanvas.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  const baseGrad = dCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#d5cbb9');
  baseGrad.addColorStop(0.5, '#e0d8c7');
  baseGrad.addColorStop(1, '#beb4a0');
  dCtx.fillStyle = baseGrad;
  dCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#9c9c9c';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d6d6d6';
  rCtx.fillRect(0, 0, size, size);

  // Weathered horizontal stone masonry courses + staggered vertical ashlar joints on arches/piers
  const courses = 8;
  const courseH = size / courses;
  for (let c = 0; c < courses; c += 1) {
    const y0 = Math.round(c * courseH);
    const y1 = Math.round((c + 1) * courseH);
    // Subtle per-course weathered limestone tint variation
    const courseTint = (rand() - 0.5) * 14;
    dCtx.fillStyle = courseTint > 0
      ? `rgba(245, 238, 224, ${Math.min(0.11, courseTint * 0.012)})`
      : `rgba(108, 98, 84, ${Math.min(0.11, -courseTint * 0.012)})`;
    dCtx.fillRect(0, y0, size, y1 - y0);

    // Horizontal course mortar joint + beveled height catchlight
    dCtx.strokeStyle = 'rgba(98, 89, 76, 0.34)';
    dCtx.lineWidth = Math.max(1.2, 2.1 * scale);
    dCtx.beginPath();
    dCtx.moveTo(0, y0);
    for (let x = 0; x <= size; x += 20) {
      dCtx.lineTo(x, y0 + (rand() - 0.5) * 2.0 * scale);
    }
    dCtx.stroke();

    hCtx.strokeStyle = 'rgba(58, 58, 58, 0.72)';
    hCtx.lineWidth = Math.max(1.6, 3.2 * scale);
    hCtx.beginPath();
    hCtx.moveTo(0, y0);
    hCtx.lineTo(size, y0);
    hCtx.stroke();

    // Subtle sunlit bevel highlight right below each horizontal seam
    hCtx.strokeStyle = 'rgba(204, 204, 204, 0.32)';
    hCtx.lineWidth = Math.max(1.0, 2.0 * scale);
    hCtx.beginPath();
    hCtx.moveTo(0, y0 + 2.4 * scale);
    hCtx.lineTo(size, y0 + 2.4 * scale);
    hCtx.stroke();

    // Staggered vertical stone block joints inside each course
    const blocks = 3;
    const offset = ((c % 2) * 0.5 + 0.18 + (rand() - 0.5) * 0.1) * (size / blocks);
    for (let b = 0; b < blocks; b += 1) {
      const vx = (offset + b * (size / blocks)) % size;
      dCtx.strokeStyle = 'rgba(102, 92, 78, 0.26)';
      dCtx.lineWidth = Math.max(1.0, 1.7 * scale);
      dCtx.beginPath();
      dCtx.moveTo(vx, y0);
      dCtx.lineTo(vx + (rand() - 0.5) * 2.0 * scale, y1);
      dCtx.stroke();

      hCtx.strokeStyle = 'rgba(68, 68, 68, 0.58)';
      hCtx.lineWidth = Math.max(1.2, 2.4 * scale);
      hCtx.beginPath();
      hCtx.moveTo(vx, y0);
      hCtx.lineTo(vx, y1);
      hCtx.stroke();
    }
  }

  // Subtle horizontal travertine sedimentary mineral bands
  for (let i = 0; i < 64; i += 1) {
    const y = rand() * size;
    const h = (2 + rand() * 8) * scale;
    const light = rand() < 0.5;
    dCtx.fillStyle = light ? 'rgba(246, 240, 228, 0.14)' : 'rgba(118, 106, 90, 0.12)';
    dCtx.fillRect(0, y, size, h);
    hCtx.fillStyle = light ? 'rgba(184,184,184,0.16)' : 'rgba(98,98,98,0.16)';
    hCtx.fillRect(0, y, size, h);
  }

  // Vertical rain-weathering streaks & muted moss flecks
  for (let i = 0; i < 48; i += 1) {
    const x = rand() * size;
    const w = (3 + rand() * 14) * scale;
    const h = size * (0.22 + rand() * 0.65);
    const y = rand() * (size - h);
    dCtx.fillStyle = rand() < 0.28 ? 'rgba(84, 106, 62, 0.16)' : 'rgba(102, 92, 78, 0.11)';
    dCtx.fillRect(x, y, w, h);
  }

  const pores = Math.round(4400 * scale * scale);
  for (let i = 0; i < pores; i += 1) {
    const px = rand() * size;
    const py = rand() * size;
    const pw = (1.2 + rand() * 3.8) * scale;
    const ph = (0.8 + rand() * 1.8) * scale;
    const dark = rand() < 0.62;
    dCtx.fillStyle = dark ? 'rgba(86, 76, 64, 0.14)' : 'rgba(250, 245, 234, 0.13)';
    dCtx.fillRect(px, py, pw, ph);
    hCtx.fillStyle = dark ? 'rgba(46,46,46,0.28)' : 'rgba(212,212,212,0.16)';
    hCtx.fillRect(px, py, pw, ph);
  }

  for (let i = 0; i < 11; i += 1) {
    drawBranchingCrack(dCtx, hCtx, rand() * size, rand() * size, (42 + rand() * 80) * scale, rand() * Math.PI * 2, rand, scale);
  }

  return {
    map: finalizeTexture(dCanvas, true, 1, 1, anisotropy),
    normalMap: buildNormalMapFromHeightCanvas(hCanvas, 2.9, 1, 1, anisotropy),
    roughnessMap: finalizeTexture(rCanvas, false, 1, 1, anisotropy),
  };
}

/**
 * Painted sunlit olive/forest-green 3-lobe hanging ivy leaf cluster sprite (`#4B6B3B` to `#88A352`).
 */
function createLushIvyClusterTexture(size = 256): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(50521);

  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = '#3b4a2b';
  ctx.lineWidth = size * 0.018;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.06);
  ctx.quadraticCurveTo(size * 0.44, size * 0.52, size * 0.53, size * 0.92);
  ctx.stroke();

  const palette = ['#4b6b3b', '#5d7c42', '#6e8b45', '#7c984d', '#88a352'];

  const drawIvyLeaf = (cx: number, cy: number, r: number, rot: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    const grad = ctx.createRadialGradient(-r * 0.22, -r * 0.24, r * 0.08, 0, 0, r * 1.15);
    grad.addColorStop(0, '#a6bf66');
    grad.addColorStop(0.42, color);
    grad.addColorStop(1, '#364f2d');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, -r * 0.75);
    ctx.bezierCurveTo(r * 0.45, -r * 0.85, r * 0.95, -r * 0.35, r * 0.72, r * 0.15);
    ctx.bezierCurveTo(r * 0.65, r * 0.55, r * 0.25, r * 0.75, 0, r * 1.0);
    ctx.bezierCurveTo(-r * 0.25, r * 0.75, -r * 0.65, r * 0.55, -r * 0.72, r * 0.15);
    ctx.bezierCurveTo(-r * 0.95, -r * 0.35, -r * 0.45, -r * 0.85, 0, -r * 0.75);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(205, 228, 145, 0.52)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.45);
    ctx.lineTo(0, r * 0.75);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < 16; i += 1) {
    const t = i / 15;
    const spread = Math.sin(t * Math.PI) * size * 0.26 + size * 0.08;
    const lx = size * 0.5 + (rand() - 0.5) * spread * 2;
    const ly = size * (0.10 + t * 0.78) + (rand() - 0.5) * size * 0.07;
    const lr = size * (0.11 + (1 - Math.abs(t - 0.42)) * 0.08 + rand() * 0.04);
    const rot = (rand() - 0.5) * 1.4;
    drawIvyLeaf(lx, ly, lr, rot, palette[Math.floor(rand() * palette.length)]);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTrailingVineTendrilTexture(size = 256): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(60619);

  ctx.clearRect(0, 0, size, size);

  for (let s = 0; s < 2; s += 1) {
    const baseX = size * (s === 0 ? 0.38 : 0.62);
    ctx.strokeStyle = '#4e6336';
    ctx.lineWidth = size * 0.014;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseX, size * 0.02);
    const pts: Array<[number, number]> = [];
    for (let k = 1; k <= 10; k += 1) {
      const ty = k / 10;
      const px = baseX + Math.sin(ty * Math.PI * 2.1 + s * 2.0) * size * 0.07;
      const py = size * (0.04 + ty * 0.90);
      ctx.lineTo(px, py);
      pts.push([px, py]);
    }
    ctx.stroke();

    const colors = ['#5d7c42', '#6e8b45', '#88a352', '#4a6839'];
    for (let k = 0; k < pts.length; k += 1) {
      const [px, py] = pts[k];
      const side = k % 2 === 0 ? 1 : -1;
      const r = size * (0.048 + (1 - k / pts.length) * 0.036);
      ctx.save();
      ctx.translate(px + side * r * 0.75, py);
      ctx.rotate(side * (0.55 + rand() * 0.35));
      ctx.fillStyle = colors[k % colors.length];
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.75, r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Small organic olive-green grass & moss tuft cluster sprite for tucking around debris & seams.
 */
function createMossTuftTexture(size = 128): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(71717);
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const baseY = size * 0.92;
  const shades = ['#4e663b', '#5f7a44', '#6e8b45', '#829c4e'];

  // Soft mossy cushion base
  const mGrad = ctx.createRadialGradient(cx, baseY - 12, 4, cx, baseY - 10, size * 0.34);
  mGrad.addColorStop(0, 'rgba(94, 118, 66, 0.92)');
  mGrad.addColorStop(1, 'rgba(72, 92, 52, 0)');
  ctx.fillStyle = mGrad;
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 10, size * 0.36, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft fanned sunlit grass blades
  for (let i = 0; i < 13; i += 1) {
    const spread = (i / 12 - 0.5) * 1.5;
    const h = size * (0.34 + (1 - Math.abs(spread) * 0.45) * 0.36 + rand() * 0.12);
    const tipX = cx + spread * size * 0.42;
    const tipY = baseY - h;
    ctx.strokeStyle = shades[i % shades.length];
    ctx.lineWidth = Math.max(2, size * 0.032);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + spread * size * 0.12, baseY);
    ctx.quadraticCurveTo(cx + spread * size * 0.24, baseY - h * 0.55, tipX, tipY);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactAoTexture(size = 128): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, size * 0.06, half, half, half);
  grad.addColorStop(0, 'rgba(22, 16, 11, 0.56)');
  grad.addColorStop(0.55, 'rgba(30, 22, 15, 0.26)');
  grad.addColorStop(1, 'rgba(30, 22, 15, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFlameTongueTexture(size = 128): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, size * 0.68, size * 0.04, cx, size * 0.52, size * 0.46);
  grad.addColorStop(0, 'rgba(255, 252, 224, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 198, 72, 0.94)');
  grad.addColorStop(0.62, 'rgba(255, 92, 18, 0.62)');
  grad.addColorStop(1, 'rgba(180, 28, 4, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, size * 0.06);
  ctx.bezierCurveTo(size * 0.72, size * 0.34, size * 0.84, size * 0.66, cx, size * 0.92);
  ctx.bezierCurveTo(size * 0.16, size * 0.66, size * 0.28, size * 0.34, cx, size * 0.06);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftParticleTexture(mode: 'fire' | 'smoke' | 'leaf', size = 64): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;

  if (mode === 'fire') {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,245,1)');
    grad.addColorStop(0.28, 'rgba(255,220,130,0.92)');
    grad.addColorStop(0.65, 'rgba(255,120,30,0.42)');
    grad.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else if (mode === 'smoke') {
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(218,210,202,0.55)');
    grad.addColorStop(0.55, 'rgba(182,174,166,0.24)');
    grad.addColorStop(1, 'rgba(150,144,138,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.translate(half, half);
    ctx.rotate(-0.4);
    const grad = ctx.createLinearGradient(-half * 0.6, 0, half * 0.6, 0);
    grad.addColorStop(0, '#c27b2b');
    grad.addColorStop(0.5, '#e8a846');
    grad.addColorStop(1, '#9c521c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 0.55, half * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTempleTextureBundle(highFx: boolean): TempleTextureBundle {
  if (!canUseCanvas2D()) {
    const fallbackAo = createFallbackTexture(255, 255, 255);
    fallbackAo.channel = 0;
    const boardLimestone = {
      map: createFallbackTexture(214, 203, 184),
      normalMap: createFallbackTexture(128, 128, 255),
      roughnessMap: createFallbackTexture(186, 186, 186),
      aoMap: fallbackAo,
    };
    const courtyardCobble = {
      map: createFallbackTexture(166, 158, 144),
      normalMap: createFallbackTexture(128, 128, 255),
      roughnessMap: createFallbackTexture(224, 224, 224),
    };
    const travertineColumn = {
      map: createFallbackTexture(218, 208, 190),
      normalMap: createFallbackTexture(128, 128, 255),
      roughnessMap: createFallbackTexture(214, 214, 214),
    };
    const tarnishedBronze = {
      map: createFallbackTexture(172, 132, 68),
      normalMap: createFallbackTexture(128, 128, 255),
      roughnessMap: createFallbackTexture(98, 98, 98),
    };
    const brushedGold = {
      map: createFallbackTexture(226, 188, 100),
      normalMap: createFallbackTexture(128, 128, 255),
      roughnessMap: createFallbackTexture(80, 80, 80),
    };
    const ivyLeafCluster = createFallbackTexture(110, 140, 70, 255);
    const ivyTendril = createFallbackTexture(110, 140, 70, 255);
    const mossTuft = createFallbackTexture(95, 122, 66, 255);
    const contactAoDisc = createFallbackTexture(28, 22, 16, 120);
    const flameTongue = createFallbackTexture(255, 190, 80, 255);
    const particleDot = createFallbackTexture(255, 220, 150, 255);
    const smokePuff = createFallbackTexture(200, 195, 190, 140);
    const autumnLeaf = createFallbackTexture(220, 160, 68, 255);

    return {
      boardLimestone,
      courtyardCobble,
      travertineColumn,
      tarnishedBronze,
      brushedGold,
      ivyLeafCluster,
      ivyTendril,
      mossTuft,
      contactAoDisc,
      flameTongue,
      particleDot,
      smokePuff,
      autumnLeaf,
      dispose: () => {
        boardLimestone.map.dispose();
        boardLimestone.normalMap.dispose();
        boardLimestone.roughnessMap.dispose();
        boardLimestone.aoMap.dispose();
        courtyardCobble.map.dispose();
        courtyardCobble.normalMap.dispose();
        courtyardCobble.roughnessMap.dispose();
        travertineColumn.map.dispose();
        travertineColumn.normalMap.dispose();
        travertineColumn.roughnessMap.dispose();
        tarnishedBronze.map.dispose();
        tarnishedBronze.normalMap.dispose();
        tarnishedBronze.roughnessMap.dispose();
        brushedGold.map.dispose();
        brushedGold.normalMap.dispose();
        brushedGold.roughnessMap.dispose();
        ivyLeafCluster.dispose();
        ivyTendril.dispose();
        mossTuft.dispose();
        contactAoDisc.dispose();
        flameTongue.dispose();
        particleDot.dispose();
        smokePuff.dispose();
        autumnLeaf.dispose();
      },
    };
  }

  const aniso = highFx ? 16 : 4;
  const heroBoardSize = highFx ? 2048 : 1024;
  const courtyardSize = highFx ? 1024 : 512;
  const colSize = highFx ? 1024 : 512;

  // 1. Hero Playable Board: 2048x2048 Honed Calacatta White Marble PBR (UNTOUCHED!)
  const boardLimestone = createArchitecturalBoardPbr(heroBoardSize, aniso);

  // 2. Outer Courtyard: softened weathered flagstones with warm-gray mortar (#6E685F) & delicate relief
  const courtyardCobble = createWeatheredFlagstonePbr({
    size: courtyardSize,
    seed: 82219,
    anisotropy: highFx ? 8 : 2,
    repeatX: 1.15,
    repeatY: 1.15,
    rowFractions: [0.155, 0.12, 0.17, 0.135, 0.15, 0.125, 0.145],
    gapPx: 2.5,
    jitterPx: 3.8,
    chipPx: 4.5,
    mortarHex: '#6e685f', // soft weathered warm-gray mortar (zero thick dark-black grid lines!)
    paletteRgb: [
      [186, 178, 164], // warm weathered limestone
      [174, 167, 154], // pale warm-gray stone
      [162, 157, 148], // soft cool-gray limestone
      [179, 171, 157], // dusty sandstone
    ],
    mossChance: 0.24,
    edgeMossBoost: false,
    normalStrength: 1.9,
  });

  const travertineColumn = createTravertineColumnPbr(colSize, highFx ? 8 : 2);
  const tarnishedBronze = createAntiqueBronzePbr(highFx ? 512 : 256, aniso);
  const brushedGold = createBrushedGoldPbr(highFx ? 512 : 256, aniso);

  const ivyLeafCluster = createLushIvyClusterTexture(256);
  const ivyTendril = createTrailingVineTendrilTexture(256);
  const mossTuft = createMossTuftTexture(128);
  const contactAoDisc = createContactAoTexture(128);
  const flameTongue = createFlameTongueTexture(128);
  const particleDot = createSoftParticleTexture('fire', 64);
  const smokePuff = createSoftParticleTexture('smoke', 64);
  const autumnLeaf = createSoftParticleTexture('leaf', 64);

  return {
    boardLimestone,
    courtyardCobble,
    travertineColumn,
    tarnishedBronze,
    brushedGold,
    ivyLeafCluster,
    ivyTendril,
    mossTuft,
    contactAoDisc,
    flameTongue,
    particleDot,
    smokePuff,
    autumnLeaf,
    dispose: () => {
      boardLimestone.map.dispose();
      boardLimestone.normalMap.dispose();
      boardLimestone.roughnessMap?.dispose();
      boardLimestone.aoMap?.dispose();
      courtyardCobble.map.dispose();
      courtyardCobble.normalMap.dispose();
      courtyardCobble.roughnessMap?.dispose();
      travertineColumn.map.dispose();
      travertineColumn.normalMap.dispose();
      travertineColumn.roughnessMap?.dispose();
      tarnishedBronze.map.dispose();
      tarnishedBronze.normalMap.dispose();
      tarnishedBronze.roughnessMap?.dispose();
      brushedGold.map.dispose();
      brushedGold.normalMap.dispose();
      brushedGold.roughnessMap?.dispose();
      ivyLeafCluster.dispose();
      ivyTendril.dispose();
      mossTuft.dispose();
      contactAoDisc.dispose();
      flameTongue.dispose();
      particleDot.dispose();
      smokePuff.dispose();
      autumnLeaf.dispose();
    },
  };
}
