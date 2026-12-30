import * as THREE from 'three';
import type { CardDefinition, CardRarity, ManaColor } from '@/engine/types';
import { CARD_BACK_URL } from '@/assets/mtga';
import { getCardIllustrationUrl } from '../cardArtRegistry';
import { getCardIllustrationFocusY } from '../cardIllustrationFocus';

export interface RarityTrimPalette {
  light: string;
  mid: string;
  deep: string;
  seal: string;
  edgeHex: string;
}

export const RARITY_TRIM_PALETTES: Record<CardRarity, RarityTrimPalette> = {
  COMMON: {
    light: '#ffd0a1',
    mid: '#a96241',
    deep: '#4c281d',
    seal: '#ffb862',
    edgeHex: '#7c4c33',
  },
  RARE: {
    light: '#e3f7ff',
    mid: '#6d899b',
    deep: '#273543',
    seal: '#6bdcff',
    edgeHex: '#4f6d82',
  },
  EPIC: {
    light: '#f3dcff',
    mid: '#a855f7',
    deep: '#3b0764',
    seal: '#d8b4fe',
    edgeHex: '#7e22ce',
  },
  LEGENDARY: {
    light: '#fff0ab',
    mid: '#d89937',
    deep: '#6d3512',
    seal: '#ffcf68',
    edgeHex: '#b47824',
  },
};

const COLOR_ACCENT_HEX: Record<ManaColor | 'MULTI' | 'COLORLESS', string> = {
  YELLOW: '#facc15',
  WHITE: '#f8fafc',
  BLUE: '#38bdf8',
  BLACK: '#a855f7',
  RED: '#ef4444',
  GREEN: '#22c55e',
  GRAY: '#94a3b8',
  MULTI: '#fbbf24',
  COLORLESS: '#cbd5e1',
};

export const CARD_TEX_DESKTOP = { width: 512, height: 660 } as const;
export const CARD_TEX_COMPACT = { width: 384, height: 495 } as const;
const TEX_W = CARD_TEX_DESKTOP.width;
const TEX_H = CARD_TEX_DESKTOP.height;
const FRAME_INSET = 18;
const CORNER_R = 26;
export const MAX_CARD_FRONT_CACHE_ENTRIES = 64;

function resolveCardTexDims(compactGpu: boolean): { width: number; height: number } {
  return compactGpu ? CARD_TEX_COMPACT : CARD_TEX_DESKTOP;
}

interface CachedFrontEntry {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  loaded: boolean;
  listeners: Set<() => void>;
}

const frontCache = new Map<string, CachedFrontEntry>();
let backCache: {
  texture: THREE.CanvasTexture;
  compactGpu: boolean;
  loaded: boolean;
  listeners: Set<() => void>;
} | null = null;
let edgeTextureCache: THREE.CanvasTexture | null = null;

function createHiDpiCanvas(
  w: number,
  h: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  focusY = 0.5,
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = Math.max(0, ih - sh) * focusY;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawProceduralEmblem(
  ctx: CanvasRenderingContext2D,
  card: CardDefinition,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const cx = x + w / 2;
  const cy = y + h / 2 - 12;
  const accent = card.art.accentColor || '#f4cf75';

  const bgGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  bgGrad.addColorStop(0, '#131018');
  bgGrad.addColorStop(0.55, '#1f1826');
  bgGrad.addColorStop(1, '#0d0b10');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(x, y, w, h);

  const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, w * 0.48);
  glow.addColorStop(0, `${accent}77`);
  glow.addColorStop(0.55, `${accent}24`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = `${accent}44`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const rad = i % 2 === 0 ? 74 : 30;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.strokeStyle = '#fff5db';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawCardFrameAndOverlay(
  ctx: CanvasRenderingContext2D,
  card: CardDefinition,
  artImage?: HTMLImageElement | null,
  texW: number = TEX_W,
  texH: number = TEX_H,
): void {
  const palette = RARITY_TRIM_PALETTES[card.rarity ?? 'COMMON'];
  const accentHex = COLOR_ACCENT_HEX[card.color] ?? palette.mid;
  const isToken = !card.collectible;

  ctx.clearRect(0, 0, texW, texH);
  ctx.save();
  if (texW !== TEX_W || texH !== TEX_H) {
    ctx.scale(texW / TEX_W, texH / TEX_H);
  }

  // Outer metallic beveled card shell
  roundedRectPath(ctx, 0, 0, TEX_W, TEX_H, CORNER_R);
  const frameGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  if (isToken) {
    frameGrad.addColorStop(0, '#f8fafc');
    frameGrad.addColorStop(0.5, '#fbbf24');
    frameGrad.addColorStop(1, '#cbd5e1');
  } else {
    frameGrad.addColorStop(0, palette.light);
    frameGrad.addColorStop(0.18, palette.mid);
    frameGrad.addColorStop(0.35, palette.deep);
    frameGrad.addColorStop(0.54, palette.light);
    frameGrad.addColorStop(0.75, palette.mid);
    frameGrad.addColorStop(1, palette.light);
  }
  ctx.fillStyle = frameGrad;
  ctx.fill();

  // Inner dark recessed border
  const innerX = FRAME_INSET;
  const innerY = FRAME_INSET;
  const innerW = TEX_W - FRAME_INSET * 2;
  const innerH = TEX_H - FRAME_INSET * 2;

  ctx.save();
  roundedRectPath(ctx, innerX, innerY, innerW, innerH, CORNER_R - 8);
  ctx.clip();

  if (artImage && artImage.complete && artImage.naturalWidth > 0) {
    drawCoverImage(ctx, artImage, innerX, innerY, innerW, innerH, getCardIllustrationFocusY(card.id));
  } else {
    drawProceduralEmblem(ctx, card, innerX, innerY, innerW, innerH);
  }

  // Current creature stats are outlined by the HUD; art needs no stat backplate.

  // Subtle top-edge highlight
  const topSheen = ctx.createLinearGradient(0, innerY, 0, innerY + 70);
  topSheen.addColorStop(0, 'rgba(255, 244, 214, 0.16)');
  topSheen.addColorStop(1, 'rgba(255, 244, 214, 0)');
  ctx.fillStyle = topSheen;
  ctx.fillRect(innerX, innerY, innerW, 70);

  // Mana color accent strip along the bottom edge of the inner art
  ctx.fillStyle = accentHex;
  ctx.fillRect(innerX, innerY + innerH - 5, innerW, 5);
  ctx.restore();

  // Inner metallic hairline stroke
  roundedRectPath(ctx, innerX, innerY, innerW, innerH, CORNER_R - 8);
  ctx.strokeStyle = palette.deep;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top-right hexagonal rarity seal (except tokens)
  if (!isToken) {
    const sx = TEX_W - 44;
    const sy = 44;
    const sr = 18;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const px = sx + Math.cos(a) * sr;
      const py = sy + Math.sin(a) * sr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#141118';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.seal;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fillStyle = palette.seal;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function configureTexture(
  texture: THREE.CanvasTexture,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function getCardFrontCacheSize(): number {
  return frontCache.size;
}

/**
 * Returns a cached HiDPI CanvasTexture for a card's front face, updating asynchronously once image art finishes loading.
 * Uses bounded LRU eviction (MAX_CARD_FRONT_CACHE_ENTRIES = 64) to prevent unbounded GPU VRAM growth.
 */
export function getCardFrontTexture(
  card: CardDefinition,
  maxAnisotropy: number,
  onReady?: () => void,
  compactGpu = false,
): THREE.CanvasTexture | null {
  const cacheKey = compactGpu ? `${card.id}@compact` : card.id;
  const existing = frontCache.get(cacheKey);
  if (existing) {
    // Refresh LRU recency
    frontCache.delete(cacheKey);
    frontCache.set(cacheKey, existing);
    if (existing.texture.anisotropy !== Math.max(1, maxAnisotropy)) {
      existing.texture.anisotropy = Math.max(1, maxAnisotropy);
      existing.texture.needsUpdate = true;
    }
    if (!existing.loaded && onReady) {
      existing.listeners.add(onReady);
    }
    return existing.texture;
  }

  const { width: texW, height: texH } = resolveCardTexDims(compactGpu);
  const created = createHiDpiCanvas(texW, texH);
  if (!created) return null;

  const { canvas, ctx } = created;
  drawCardFrameAndOverlay(ctx, card, null, texW, texH);
  const texture = configureTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);

  const entry: CachedFrontEntry = {
    texture,
    canvas,
    ctx,
    loaded: false,
    listeners: new Set(onReady ? [onReady] : []),
  };
  frontCache.set(cacheKey, entry);

  // Evict least-recently-used entries if over cap
  while (frontCache.size > MAX_CARD_FRONT_CACHE_ENTRIES) {
    const oldestKey = frontCache.keys().next().value;
    if (oldestKey === undefined) break;
    const evicted = frontCache.get(oldestKey);
    frontCache.delete(oldestKey);
    if (evicted) {
      evicted.listeners.clear();
      evicted.texture.dispose();
    }
  }

  const artUrl = getCardIllustrationUrl(card.id);
  if (artUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Guard against async load completing after LRU eviction
      if (frontCache.get(cacheKey) !== entry) return;
      drawCardFrameAndOverlay(entry.ctx, card, img, texW, texH);
      entry.texture.needsUpdate = true;
      entry.loaded = true;
      for (const cb of entry.listeners) cb();
      entry.listeners.clear();
    };
    img.onerror = () => {
      if (frontCache.get(cacheKey) !== entry) return;
      entry.loaded = true;
      entry.listeners.clear();
    };
    img.src = artUrl;
  } else {
    entry.loaded = true;
    entry.listeners.clear();
  }

  return texture;
}

function drawCardBackFallback(
  ctx: CanvasRenderingContext2D,
  texW: number = TEX_W,
  texH: number = TEX_H,
): void {
  ctx.clearRect(0, 0, texW, texH);
  ctx.save();
  if (texW !== TEX_W || texH !== TEX_H) {
    ctx.scale(texW / TEX_W, texH / TEX_H);
  }
  roundedRectPath(ctx, 0, 0, TEX_W, TEX_H, CORNER_R);
  const borderGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  borderGrad.addColorStop(0, '#f4cf75');
  borderGrad.addColorStop(0.5, '#8f6524');
  borderGrad.addColorStop(1, '#f4cf75');
  ctx.fillStyle = borderGrad;
  ctx.fill();

  roundedRectPath(ctx, 16, 16, TEX_W - 32, TEX_H - 32, CORNER_R - 8);
  const bg = ctx.createRadialGradient(TEX_W / 2, TEX_H / 2, 24, TEX_W / 2, TEX_H / 2, TEX_H * 0.6);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(0.6, '#0f172a');
  bg.addColorStop(1, '#09070d');
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = '#d4a84f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(TEX_W / 2, TEX_H / 2, 118, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(TEX_W / 2, TEX_H / 2, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/**
 * Returns a cached HiDPI CanvasTexture for the card back used by Deck stacks and card undersides.
 */
export function getCardBackTexture(
  maxAnisotropy: number,
  onReady?: () => void,
  compactGpu = false,
): THREE.CanvasTexture | null {
  if (backCache && backCache.compactGpu === compactGpu) {
    if (backCache.texture.anisotropy !== Math.max(1, maxAnisotropy)) {
      backCache.texture.anisotropy = Math.max(1, maxAnisotropy);
      backCache.texture.needsUpdate = true;
    }
    if (!backCache.loaded && onReady) {
      backCache.listeners.add(onReady);
    }
    return backCache.texture;
  }
  if (backCache) {
    backCache.texture.dispose();
    backCache.listeners.clear();
    backCache = null;
  }

  const { width: texW, height: texH } = resolveCardTexDims(compactGpu);
  const created = createHiDpiCanvas(texW, texH);
  if (!created) return null;

  const { canvas, ctx } = created;
  drawCardBackFallback(ctx, texW, texH);
  const texture = configureTexture(new THREE.CanvasTexture(canvas), maxAnisotropy);

  const entry = {
    texture,
    compactGpu,
    loaded: false,
    listeners: new Set(onReady ? [onReady] : []),
  };
  backCache = entry;

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (backCache !== entry) return;
      ctx.clearRect(0, 0, texW, texH);
      ctx.save();
      if (texW !== TEX_W || texH !== TEX_H) {
        ctx.scale(texW / TEX_W, texH / TEX_H);
      }
      roundedRectPath(ctx, 0, 0, TEX_W, TEX_H, CORNER_R);
      ctx.save();
      ctx.clip();
      drawCoverImage(ctx, img, 0, 0, TEX_W, TEX_H);
      ctx.restore();
      roundedRectPath(ctx, 2, 2, TEX_W - 4, TEX_H - 4, CORNER_R);
      ctx.strokeStyle = '#d4a84f';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
      entry.texture.needsUpdate = true;
      entry.loaded = true;
      for (const cb of entry.listeners) cb();
      entry.listeners.clear();
    };
    img.onerror = () => {
      if (backCache !== entry) return;
      entry.loaded = true;
      entry.listeners.clear();
    };
    img.src = CARD_BACK_URL;
  } else {
    entry.loaded = true;
    entry.listeners.clear();
  }

  return texture;
}

/**
 * Returns a tiled horizontal card-edge texture for the sides of 3D Deck and Graveyard stacks.
 */
export function getDeckEdgeTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (edgeTextureCache) {
    return edgeTextureCache;
  }

  const created = createHiDpiCanvas(64, 256);
  if (!created) return null;

  const { canvas, ctx } = created;
  ctx.fillStyle = '#362922';
  ctx.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#d8c29a' : '#8b6f4e';
    ctx.fillRect(0, y, 64, 4);
    ctx.fillStyle = '#1d1512';
    ctx.fillRect(0, y + 4, 64, 4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  edgeTextureCache = texture;
  return texture;
}

/**
 * Disposes all cached Three.js CanvasTextures.
 */
export function disposeCardTextureCache(): void {
  for (const entry of frontCache.values()) {
    entry.texture.dispose();
    entry.listeners.clear();
  }
  frontCache.clear();
  if (backCache) {
    backCache.texture.dispose();
    backCache.listeners.clear();
    backCache = null;
  }
  if (edgeTextureCache) {
    edgeTextureCache.dispose();
    edgeTextureCache = null;
  }
}
