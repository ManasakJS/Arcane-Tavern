import type { ManaColor, PlayerId, StatusKind, TimeOfDay } from '@/engine';
import type { FxQuality, Point, VfxCommand, VfxElement } from './types';
import { vfxClock } from './vfxClock';

import { COLOR_EFFECT_MS, drawColorStrike } from './colorCombat';
const colorAtlasUrl = new URL('./color-strikes.webp', import.meta.url).href;
const clawAtlasUrl = new URL('./sharp-claws.webp', import.meta.url).href;

const flameArtUrl = new URL('./flame-bolt.webp', import.meta.url).href;

const flameRingUrl = new URL('./flame-ring.webp', import.meta.url).href;

type ColorStrikeFx = Extract<VfxCommand, {type:'COLOR_STRIKE'}> & { elapsed: number };

interface ElementPalette {
  core: string;
  mid: string;
  glow: string;
  dark: string;
}

const ELEMENT_PALETTES: Record<VfxElement, ElementPalette> = {
  fire: { core: '#fff7ed', mid: '#fb923c', glow: '#ea580c', dark: '#7c2d12' },
  lightning: { core: '#f0fdff', mid: '#38bdf8', glow: '#818cf8', dark: '#1e3a8a' },
  frost: { core: '#f0f9ff', mid: '#7dd3fc', glow: '#0284c7', dark: '#0c4a6e' },
  arcane: { core: '#f5f3ff', mid: '#a78bfa', glow: '#6366f1', dark: '#312e81' },
  holy: { core: '#fefce8', mid: '#fde047', glow: '#eab308', dark: '#713f12' },
  nature: { core: '#ecfdf5', mid: '#34d399', glow: '#10b981', dark: '#064e3b' },
  iron: { core: '#f8fafc', mid: '#cbd5e1', glow: '#64748b', dark: '#1e293b' },
  shadow: { core: '#faf5ff', mid: '#c084fc', glow: '#7e22ce', dark: '#3b0764' },
  gold: { core: '#fffbeb', mid: '#fbbf24', glow: '#d97706', dark: '#78350f' },
  divine: { core: '#fffdf5', mid: '#fef08a', glow: '#f59e0b', dark: '#78350f' },
  temporal: { core: '#f0f9ff', mid: '#cbd5e1', glow: '#6366f1', dark: '#1e1b4b' },
};

const MANA_COLOR_PALETTES: Record<ManaColor, ElementPalette> = {
  YELLOW: ELEMENT_PALETTES.gold,
  WHITE: ELEMENT_PALETTES.holy,
  BLUE: ELEMENT_PALETTES.frost,
  BLACK: ELEMENT_PALETTES.shadow,
  RED: ELEMENT_PALETTES.fire,
  GREEN: ELEMENT_PALETTES.nature,
  GRAY: ELEMENT_PALETTES.temporal,
};

const MAX_PARTICLES = 600;
const MAX_AMBIENT_PARTICLES = 28;

interface Particle {
  kind: 'spark' | 'ember' | 'shard' | 'mote' | 'ash' | 'orb' | 'ambient';
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  size: number;
  endSize: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  coreColor: string;
  drag: number;
  rotation: number;
  vRot: number;
  swayPhase: number;
  additive: boolean;
}

interface ProjectileFx {
  from: Point;
  ctrl: Point;
  to: Point;
  element: VfxElement;
  elapsedMs: number;
  durationMs: number;
  lastX: number;
  lastY: number;
}

interface BoltSegment {
  points: Point[];
  width: number;
  alphaScale: number;
}

interface LightningBoltFx {
  segments: BoltSegment[];
  glowColor: string;
  coreColor: string;
  life: number;
  maxLife: number;
  flickerSeed: number;
}

interface RingFx {
  x: number;
  y: number;
  startR: number;
  endR: number;
  lineWidth: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
}

interface SlashArcFx {
  x: number;
  y: number;
  angleRad: number;
  radius: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
}

interface AoeWaveFx {
  origin: Point;
  side: PlayerId | 'ALL_ENEMIES';
  element: VfxElement;
  life: number;
  maxLife: number;
}

interface RisingSymbolFx {
  kind: 'chevron' | 'plus';
  x: number;
  y: number;
  vy: number;
  size: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  delay: number;
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function quadBezier(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function subdivideBolt(
  a: Point,
  b: Point,
  displacement: number,
  depth: number,
  out: Point[]
): void {
  if (depth <= 0) {
    out.push(b);
    return;
  }

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const offset = (Math.random() - 0.5) * 2 * displacement;
  const mid: Point = {
    x: (a.x + b.x) * 0.5 + nx * offset,
    y: (a.y + b.y) * 0.5 + ny * offset,
  };

  subdivideBolt(a, mid, displacement * 0.55, depth - 1, out);
  subdivideBolt(mid, b, displacement * 0.55, depth - 1, out);
}

function buildBoltPath(from: Point, to: Point, displacement: number, depth: number): Point[] {
  const pts: Point[] = [from];
  subdivideBolt(from, to, displacement, depth, pts);
  return pts;
}

export class ParticleEngine {
  private quality: FxQuality = 'high';
  private compactCombat = false;
  private timeOfDay: TimeOfDay = 'DAY';
  private viewportW = 1280;
  private viewportH = 800;

  private particles: Particle[] = [];
  private colorStrikes: ColorStrikeFx[] = [];
  private attackAtlas: HTMLImageElement | null = null;
  private clawAtlas: HTMLImageElement | null = null;
  private flameArt: HTMLImageElement | null = null;
  private flameRing: HTMLImageElement | null = null;

  preloadColorArtwork(): void {
    if (this.attackAtlas || typeof Image === 'undefined') return;
    const img = new Image();
    img.decoding = 'async';
    img.src = colorAtlasUrl;
    this.attackAtlas = img;
    const claw = new Image();
    claw.decoding = 'async';
    claw.src = clawAtlasUrl;
    this.clawAtlas = claw;
    const flame = new Image();
    flame.decoding = 'async';
    flame.src = flameArtUrl;
    this.flameArt = flame;
    const ring = new Image();
    ring.decoding = 'async';
    ring.src = flameRingUrl;
    this.flameRing = ring;
  }

  private projectiles: ProjectileFx[] = [];
  private bolts: LightningBoltFx[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashArcFx[] = [];
  private waves: AoeWaveFx[] = [];
  private symbols: RisingSymbolFx[] = [];

  private ambientCount = 0;
  private ambientSpawnAcc = 0;
  private hybrid3d = false;
  private polished3dStatus = false;
  // R5 / A4: Optional soft screen flash governed by WCAG 2.3.1 rate limiter
  private flashAlpha = 0;
  private flashColor = '#ffffff';
  private flashLife = 0;
  private flashMaxLife = 0.36;
  // R9: Pre-rendered radial glow sprites cached by (coreColor, midColor) to eliminate per-particle createRadialGradient
  private glowSpriteCache = new Map<string, HTMLCanvasElement>();

  setHybrid3d(enabled: boolean): void {
    this.hybrid3d = enabled;
    if (enabled && this.ambientCount > 0) {
      // R8: 3D arena already renders 160 motes; drop redundant 2D ambient loop so VfxCanvas sleeps at 0% idle CPU
      this.particles = this.particles.filter((p) => p.kind !== 'ambient');
      this.ambientCount = 0;
      this.ambientSpawnAcc = 0;
    }
  }

  isHybrid3d(): boolean {
    return this.hybrid3d;
  }

  /**
   * Marks that the polished 4-stage 3D Status VFX pipelines (Freeze / Wet / Burn + RED fire)
   * are active on Desktop High FX, without suppressing legacy 2D general combat VFX.
   */
  setPolished3dStatus(enabled: boolean): void {
    this.polished3dStatus = enabled;
    if (enabled && this.ambientCount > 0) {
      this.particles = this.particles.filter((p) => p.kind !== 'ambient');
      this.ambientCount = 0;
      this.ambientSpawnAcc = 0;
    }
  }

  isPolished3dStatus(): boolean {
    return this.polished3dStatus;
  }

  setQuality(q: FxQuality): void {
    this.quality = q;
    if (q === 'low') {
      // Remove ambient particles immediately when switching to low FX
      this.particles = this.particles.filter((p) => p.kind !== 'ambient');
      this.ambientCount = 0;
    }
  }

  setCompactCombat(compact: boolean): void {
    if (this.compactCombat === compact) return;
    this.compactCombat = compact;
    if (compact) {
      this.particles = this.particles.filter((p) => p.kind !== 'ambient');
      this.ambientCount = 0;
      this.ambientSpawnAcc = 0;
    }
  }

  isAmbientEnabled(): boolean {
    return (
      this.quality === 'high' &&
      !this.compactCombat &&
      !this.hybrid3d &&
      !this.polished3dStatus &&
      vfxClock.getPreset() !== 'minimal'
    );
  }

  setTimeOfDay(timeOfDay: TimeOfDay): void {
    if (this.timeOfDay === timeOfDay) return;
    this.timeOfDay = timeOfDay;
    // Clear stale ambient motes so new Day/Night atmosphere settles cleanly
    this.particles = this.particles.filter((p) => p.kind !== 'ambient');
    this.ambientCount = 0;
  }

  getTimeOfDay(): TimeOfDay {
    return this.timeOfDay;
  }

  setViewport(w: number, h: number): void {
    if (w > 0 && h > 0) {
      this.viewportW = w;
      this.viewportH = h;
    }
  }

  clear(): void {
    this.particles.length = 0;
    this.projectiles.length = 0;
    this.colorStrikes.length = 0;
    this.bolts.length = 0;
    this.rings.length = 0;
    this.slashes.length = 0;
    this.waves.length = 0;
    this.symbols.length = 0;
    this.ambientCount = 0;
    this.flashAlpha = 0;
    this.flashLife = 0;
    this.timeOfDay = 'DAY';
  }

  getActiveCount(): number {
    return (
      this.particles.length +
      this.projectiles.length +
      this.colorStrikes.length +
      this.bolts.length +
      this.rings.length +
      this.slashes.length +
      this.waves.length +
      this.symbols.length +
      (this.flashAlpha > 0.005 ? 1 : 0)
    );
  }

  getRingCount(): number {
    return this.rings.length;
  }

  getSymbolCount(): number {
    return this.symbols.length;
  }

  private scaleCount(highCount: number): number {
    if (this.quality === 'high') {
      return highCount;
    }
    return Math.max(1, Math.round(highCount * 0.35));
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      if (p.kind === 'ambient') {
        return;
      }
      // Evict an ambient particle if present so combat VFX stay crisp
      const ambientIdx = this.particles.findIndex((item) => item.kind === 'ambient');
      if (ambientIdx !== -1) {
        this.particles.splice(ambientIdx, 1);
        this.ambientCount = Math.max(0, this.ambientCount - 1);
      } else {
        return;
      }
    }
    if (p.kind === 'ambient') {
      this.ambientCount += 1;
    }
    this.particles.push(p);
  }

  spawn(cmd: VfxCommand): void {
    switch (cmd.type) {
      case 'CLEAR_ALL':
        this.clear();
        break;
      case 'COLOR_STRIKE':
        if (this.colorStrikes.length >= (this.compactCombat ? 2 : 4)) this.colorStrikes.shift();
        this.colorStrikes.push({ ...cmd, elapsed: 0 });
        break;
      case 'PROJECTILE':
        if (this.polished3dStatus && cmd.element === 'fire') break;
        this.spawnProjectile(cmd.from, cmd.to, cmd.element, cmd.durationMs ?? 210);
        break;
      case 'LIGHTNING_BOLT':
        this.spawnLightningBolt(cmd.from, cmd.to, cmd.color, cmd.branches);
        break;
      case 'IMPACT_BURST': {
        // R1: Deduplicate IMPACT_BURST arriving within 40px / 520ms of a COLOR_STRIKE across both Mobile and Desktop
        const isDuplicate = this.colorStrikes.some(({ to, elapsed }) =>
          elapsed < 520 && (to.x - cmd.at.x) ** 2 + (to.y - cmd.at.y) ** 2 <= 40 ** 2,
        );
        if (isDuplicate) {
          if (!this.compactCombat) {
            this.spawnAccentSparks(cmd.at, cmd.element, 6);
          }
          break;
        }
        this.spawnImpactBurst(cmd.at, cmd.element, this.compactCombat ? 'light' : cmd.intensity ?? 'medium');
        break;
      }
      case 'SLASH_ARC':
        this.spawnSlashArc(cmd.at, cmd.angleRad, cmd.element);
        break;
      case 'AOE_WAVE':
        if (this.polished3dStatus && cmd.element === 'fire') break;
        this.spawnAoeWave(cmd.origin, cmd.side, cmd.element, Boolean(cmd.hasAtmosphere));
        break;
      case 'HEAL_MOTES':
        this.spawnHealMotes(cmd.at, cmd.count ?? 14);
        break;
      case 'BUFF_RING':
        this.spawnBuffRing(cmd.at, cmd.element ?? 'gold');
        break;
      case 'DEATH_SHATTER':
        this.spawnDeathShatter(cmd.at, cmd.element);
        break;
      case 'CARD_BURN':
        this.spawnCardBurn(cmd.at);
        break;
      case 'DRAG_TRAIL':
        this.spawnDragTrail(cmd.at, cmd.vx, cmd.vy, cmd.element);
        break;
      case 'ARMOR_SHIELD':
        this.spawnArmorShield(cmd.at, cmd.amount ?? 1);
        break;
      case 'STATUS_PROC':
        if (
          this.polished3dStatus &&
          (cmd.status === 'freeze' || cmd.status === 'wet' || cmd.status === 'burn')
        ) {
          break;
        }
        this.spawnStatusProc(cmd.at, cmd.status);
        break;
      case 'BLIZZARD_FREEZE': {
        if (!this.polished3dStatus && !this.hybrid3d) {
          // 2D fallback on Low FX / mobile: crisp frost wave sweep
          this.spawnAoeWave(
            { x: this.viewportW * 0.15, y: this.viewportH * (cmd.side === 'player' ? 0.65 : 0.35) },
            cmd.side === 'BOTH' ? 'ALL_ENEMIES' : cmd.side,
            'frost',
            false,
          );
        } else if (vfxClock.canEmitFlash()) {
          // Subtle cold frost pulse complementing 3D Full-Board Blizzard (WCAG rate-limited)
          this.flashAlpha = 0.14;
          this.flashColor = '#38bdf8';
          this.flashLife = 0;
          this.flashMaxLife = 0.48;
        }
        break;
      }
      case 'DELUGE_WET': {
        if (!this.polished3dStatus && !this.hybrid3d) {
          // 2D fallback on Low FX / mobile: sweeping aqua deluge wave
          this.spawnAoeWave(
            { x: this.viewportW * 0.15, y: this.viewportH * (cmd.side === 'player' ? 0.65 : 0.35) },
            cmd.side === 'BOTH' ? 'ALL_ENEMIES' : cmd.side,
            'frost',
            false,
          );
        } else if (vfxClock.canEmitFlash()) {
          this.flashAlpha = 0.12;
          this.flashColor = '#22d3ee';
          this.flashLife = 0;
          this.flashMaxLife = 0.44;
        }
        break;
      }
      case 'INFERNO_BURN': {
        if (!this.polished3dStatus && !this.hybrid3d) {
          // 2D fallback on Low FX / mobile: sweeping firestorm wave
          this.spawnAoeWave(
            { x: this.viewportW * 0.15, y: this.viewportH * (cmd.side === 'player' ? 0.65 : 0.35) },
            cmd.side === 'BOTH' ? 'ALL_ENEMIES' : cmd.side,
            'fire',
            false,
          );
        } else if (vfxClock.canEmitFlash()) {
          this.flashAlpha = 0.14;
          this.flashColor = '#f97316';
          this.flashLife = 0;
          this.flashMaxLife = 0.46;
        }
        break;
      }
      case 'BURN_COMBUSTION': {
        if (!this.polished3dStatus && !this.hybrid3d) {
          this.spawnImpactBurst(cmd.at, 'fire', 'heavy');
        } else if (vfxClock.canEmitFlash()) {
          this.flashAlpha = 0.16;
          this.flashColor = '#fb923c';
          this.flashLife = 0;
          this.flashMaxLife = 0.36;
        }
        break;
      }
      case 'REANIMATE_RISE':
        this.spawnReanimateRise(cmd.at, cmd.element ?? 'shadow');
        break;
      case 'DAY_NIGHT_SHIFT':
        this.spawnDayNightShift(cmd.to);
        break;
      case 'LAND_TAP_SHIMMER':
        this.spawnLandTapShimmer(cmd.at, cmd.color);
        break;
      case 'MANA_SPEND':
        this.spawnManaSpend(cmd.from, cmd.to, cmd.color);
        break;
      case 'SPELL_ORIGIN':
        this.spawnSpellOrigin(cmd.at, cmd.element);
        break;
      case 'LETHAL_CLIMAX':
        this.spawnLethalClimax(cmd.at, cmd.winner);
        break;
    }
  }

  private spawnProjectile(
    from: Point,
    to: Point,
    element: VfxElement,
    durationMs: number
  ): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const arcOffset = clamp(dist * 0.14, 18, 72) * (dx >= 0 ? -1 : 1);

    const ctrl: Point = {
      x: (from.x + to.x) * 0.5 + nx * arcOffset,
      y: (from.y + to.y) * 0.5 + ny * arcOffset,
    };

    this.projectiles.push({
      from,
      ctrl,
      to,
      element,
      elapsedMs: 0,
      durationMs: Math.max(80, durationMs),
      lastX: from.x,
      lastY: from.y,
    });

    const palette = ELEMENT_PALETTES[element];
    const launchCount = this.scaleCount(8);
    for (let i = 0; i < launchCount; i++) {
      const ang = Math.atan2(dy, dx) + randRange(-0.8, 0.8);
      const speed = randRange(55, 160);
      this.pushParticle({
        kind: 'spark',
        x: from.x,
        y: from.y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        ax: 0,
        ay: 0,
        size: randRange(2.5, 4.5),
        endSize: 0.4,
        alpha: 0.9,
        life: 0,
        maxLife: randRange(0.16, 0.28),
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.92,
        rotation: ang,
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnLightningBolt(
    from: Point,
    to: Point,
    customColor?: string,
    requestedBranches?: number
  ): void {
    const palette = ELEMENT_PALETTES.lightning;
    const glowColor = customColor ?? palette.mid;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const displacement = clamp(dist * 0.16, 16, 56);
    const depth = this.quality === 'high' ? 4 : 3;

    const mainPoints = buildBoltPath(from, to, displacement, depth);
    const segments: BoltSegment[] = [
      {
        points: mainPoints,
        width: 3.4,
        alphaScale: 1,
      },
    ];

    const branchCount =
      this.quality === 'high'
        ? (requestedBranches ?? 3)
        : Math.min(1, requestedBranches ?? 1);

    for (let i = 0; i < branchCount; i++) {
      const startIdx = Math.floor(
        randRange(Math.max(1, mainPoints.length * 0.2), Math.max(2, mainPoints.length * 0.75))
      );
      const anchor = mainPoints[clamp(startIdx, 0, mainPoints.length - 1)];
      const baseAngle = Math.atan2(to.y - from.y, to.x - from.x);
      const forkAngle = baseAngle + (i % 2 === 0 ? 1 : -1) * randRange(0.35, 0.95);
      const forkLen = clamp(dist * randRange(0.18, 0.36), 28, 120);
      const forkEnd: Point = {
        x: anchor.x + Math.cos(forkAngle) * forkLen,
        y: anchor.y + Math.sin(forkAngle) * forkLen,
      };
      segments.push({
        points: buildBoltPath(anchor, forkEnd, displacement * 0.45, 3),
        width: 1.7,
        alphaScale: 0.72,
      });
    }

    this.bolts.push({
      segments,
      glowColor,
      coreColor: '#ffffff',
      life: 0,
      maxLife: 0.26,
      flickerSeed: Math.random() * 100,
    });

    // Endpoint discharge ring & sparks
    this.rings.push({
      x: to.x,
      y: to.y,
      startR: 6,
      endR: 46,
      lineWidth: 3,
      color: glowColor,
      coreColor: '#ffffff',
      life: 0,
      maxLife: 0.22,
    });

    const sparkCount = this.scaleCount(14);
    for (let i = 0; i < sparkCount; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(90, 290);
      this.pushParticle({
        kind: 'spark',
        x: to.x,
        y: to.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: 0,
        ay: 60,
        size: randRange(2, 4),
        endSize: 0.2,
        alpha: 1,
        life: 0,
        maxLife: randRange(0.14, 0.28),
        color: glowColor,
        coreColor: '#ffffff',
        drag: 0.88,
        rotation: ang,
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnAccentSparks(at: Point, element: VfxElement, count: number): void {
    const palette = ELEMENT_PALETTES[element];
    const particleKind =
      element === 'frost' ? 'shard' : element === 'fire' ? 'ember' : 'spark';
    for (let i = 0; i < count; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(80, 210);
      this.pushParticle({
        kind: particleKind,
        x: at.x + randRange(-4, 4),
        y: at.y + randRange(-4, 4),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: 0,
        ay: element === 'fire' ? -70 : 100,
        size: randRange(2.4, 4.4),
        endSize: 0.4,
        alpha: 0.9,
        life: 0,
        maxLife: randRange(0.18, 0.34),
        color: i % 2 === 0 ? palette.mid : palette.glow,
        coreColor: palette.core,
        drag: 0.91,
        rotation: ang,
        vRot: randRange(-5, 5),
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnImpactBurst(
    at: Point,
    element: VfxElement,
    intensity: 'light' | 'medium' | 'heavy'
  ): void {
    const palette = ELEMENT_PALETTES[element];
    const baseCount = intensity === 'heavy' ? 34 : intensity === 'medium' ? 20 : 11;
    const count = this.compactCombat ? Math.min(6, this.scaleCount(baseCount)) : this.scaleCount(baseCount);

    const maxR = intensity === 'heavy' ? 88 : intensity === 'medium' ? 62 : 42;
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 8,
      endR: maxR,
      lineWidth: intensity === 'heavy' ? 4.5 : 3,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: intensity === 'heavy' ? 0.36 : 0.26,
    });

    if (intensity === 'heavy' && this.quality === 'high') {
      this.rings.push({
        x: at.x,
        y: at.y,
        startR: 12,
        endR: maxR * 1.35,
        lineWidth: 2.5,
        color: palette.glow,
        coreColor: palette.core,
        life: 0,
        maxLife: 0.44,
      });
    }

    const particleKind =
      element === 'frost' ? 'shard' : element === 'fire' ? 'ember' : 'spark';
    const speedScale = intensity === 'heavy' ? 1.35 : intensity === 'medium' ? 1.0 : 0.78;

    for (let i = 0; i < count; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(80, 290) * speedScale;
      this.pushParticle({
        kind: particleKind,
        x: at.x + randRange(-6, 6),
        y: at.y + randRange(-6, 6),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: 0,
        ay: element === 'fire' ? -90 : 120,
        size: randRange(3, intensity === 'heavy' ? 7 : 5.5),
        endSize: 0.4,
        alpha: 0.95,
        life: 0,
        maxLife: randRange(0.22, 0.45),
        color: i % 3 === 0 ? palette.glow : palette.mid,
        coreColor: palette.core,
        drag: 0.91,
        rotation: ang,
        vRot: randRange(-6, 6),
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnSlashArc(at: Point, angleRad: number, element: VfxElement): void {
    const palette = ELEMENT_PALETTES[element];
    this.slashes.push({
      x: at.x,
      y: at.y,
      angleRad,
      radius: this.quality === 'high' ? 62 : 52,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.24,
    });

    const sparkCount = this.scaleCount(12);
    for (let i = 0; i < sparkCount; i++) {
      const spread = angleRad + randRange(-1.1, 1.1);
      const spd = randRange(110, 280);
      this.pushParticle({
        kind: 'spark',
        x: at.x + Math.cos(angleRad) * randRange(-14, 14),
        y: at.y + Math.sin(angleRad) * randRange(-14, 14),
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd,
        ax: 0,
        ay: 60,
        size: randRange(2.2, 4.2),
        endSize: 0.3,
        alpha: 0.95,
        life: 0,
        maxLife: randRange(0.16, 0.32),
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.89,
        rotation: spread,
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnAoeWave(
    origin: Point,
    side: PlayerId | 'ALL_ENEMIES',
    element: VfxElement,
    hasAtmosphere = false,
  ): void {
    const palette = ELEMENT_PALETTES[element];
    // R4: When AtmosphereFx + 3D wave already own this AoE, skip redundant 2D wave & ring layers
    if (!hasAtmosphere) {
      this.waves.push({
        origin,
        side,
        element,
        life: 0,
        maxLife: 0.52,
      });

      this.rings.push({
        x: origin.x,
        y: origin.y,
        startR: 24,
        endR: Math.max(this.viewportW, this.viewportH) * 0.55,
        lineWidth: 6,
        color: palette.mid,
        coreColor: palette.core,
        life: 0,
        maxLife: 0.48,
      });
    }

    const count = this.scaleCount(hasAtmosphere ? 12 : this.hybrid3d ? 18 : 38);
    const targetYMin = side === 'player' ? this.viewportH * 0.48 : this.viewportH * 0.12;
    const targetYMax = side === 'player' ? this.viewportH * 0.78 : this.viewportH * 0.46;

    for (let i = 0; i < count; i++) {
      const targetX = randRange(this.viewportW * 0.16, this.viewportW * 0.84);
      const targetY = randRange(targetYMin, targetYMax);
      const dx = targetX - origin.x;
      const dy = targetY - origin.y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = randRange(360, 740);
      this.pushParticle({
        kind: element === 'fire' ? 'ember' : 'spark',
        x: origin.x + randRange(-24, 24),
        y: origin.y + randRange(-16, 16),
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        ax: 0,
        ay: element === 'fire' ? -70 : 0,
        size: randRange(3.5, 7),
        endSize: 0.5,
        alpha: 0.92,
        life: 0,
        maxLife: randRange(0.32, 0.58),
        color: i % 2 === 0 ? palette.mid : palette.glow,
        coreColor: palette.core,
        drag: 0.95,
        rotation: Math.atan2(dy, dx),
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnHealMotes(at: Point, count: number): void {
    const palette = ELEMENT_PALETTES.holy;
    const nature = ELEMENT_PALETTES.nature;

    // R2: On Desktop 3D Hybrid, 3D floor cross + optional 3D emblem own iconography; preserve 100% 2D fallback when !hybrid3d
    if (!this.hybrid3d) {
      const plusOffsets = [-22, 0, 22];
      for (let i = 0; i < plusOffsets.length; i++) {
        this.symbols.push({
          kind: 'plus',
          x: at.x + plusOffsets[i],
          y: at.y + 16 - i * 4,
          vy: -56 - i * 8,
          size: i === 1 ? 10 : 7.5,
          color: nature.mid,
          coreColor: '#f0fff6',
          life: 0,
          maxLife: 0.72,
          delay: i * 0.07,
        });
      }
    }

    const actual = this.hybrid3d ? Math.min(6, this.scaleCount(count)) : this.scaleCount(count);
    for (let i = 0; i < actual; i++) {
      const useNature = i % 3 === 0;
      this.pushParticle({
        kind: 'mote',
        x: at.x + randRange(-34, 34),
        y: at.y + randRange(-10, 26),
        vx: randRange(-22, 22),
        vy: randRange(-115, -55),
        ax: 0,
        ay: -25,
        size: randRange(3.2, 6),
        endSize: 0.8,
        alpha: 0.92,
        life: 0,
        maxLife: randRange(0.45, 0.85),
        color: useNature ? nature.mid : palette.mid,
        coreColor: palette.core,
        drag: 0.98,
        rotation: 0,
        vRot: 0,
        swayPhase: randRange(0, Math.PI * 2),
        additive: true,
      });
    }
  }

  private spawnBuffRing(at: Point, element: VfxElement): void {
    const palette = ELEMENT_PALETTES[element];
    const isIron = element === 'iron';
    const isGold = element === 'gold';

    // R2: On Desktop 3D Hybrid, 3D floor ring/pillar + optional 3D emblem own BUFF iconography; preserve 100% 2D fallback when !hybrid3d
    if (!this.hybrid3d) {
      const chevronColor = isIron ? '#93c5fd' : '#ffd84d';
      const chevronOffsets = [-24, 0, 24];
      for (let i = 0; i < chevronOffsets.length; i++) {
        this.symbols.push({
          kind: 'chevron',
          x: at.x + chevronOffsets[i],
          y: at.y + 22 - (i === 1 ? 10 : 0),
          vy: -68 - (i === 1 ? 14 : 0),
          size: i === 1 ? 13 : 9.5,
          color: chevronColor,
          coreColor: '#fffbe6',
          life: 0,
          maxLife: 0.68,
          delay: i === 1 ? 0 : 0.08,
        });
      }

      // Subtle soft aura ring only (distinct from sharp double damage shockwaves)
      this.rings.push({
        x: at.x,
        y: at.y,
        startR: 22,
        endR: isGold ? 64 : 54,
        lineWidth: 2.2,
        color: isIron ? '#93c5fd' : '#ffd84d',
        coreColor: '#fffbe6',
        life: 0,
        maxLife: 0.44,
      });
    }

    if (isIron) {
      // Crisp metallic silver-blue shield shards + sparks
      const shardCount = this.hybrid3d ? 6 : this.scaleCount(12);
      for (let i = 0; i < shardCount; i++) {
        const ang = (i / shardCount) * Math.PI * 2 + randRange(-0.15, 0.15);
        const spd = randRange(85, 195);
        this.pushParticle({
          kind: i % 2 === 0 ? 'shard' : 'spark',
          x: at.x + Math.cos(ang) * 14,
          y: at.y + Math.sin(ang) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 18,
          ax: 0,
          ay: 40,
          size: randRange(3, 5.4),
          endSize: 0.4,
          alpha: 0.96,
          life: 0,
          maxLife: randRange(0.24, 0.44),
          color: i % 3 === 0 ? '#93c5fd' : '#e2e8f0',
          coreColor: '#ffffff',
          drag: 0.9,
          rotation: ang,
          vRot: randRange(-5, 5),
          swayPhase: 0,
          additive: true,
        });
      }
      return;
    }

    if (isGold && !this.hybrid3d) {
      // Radiant golden legendary burst + ascending motes
      const burstCount = this.scaleCount(14);
      for (let i = 0; i < burstCount; i++) {
        const ang = (i / burstCount) * Math.PI * 2 + randRange(-0.18, 0.18);
        const spd = randRange(95, 230);
        this.pushParticle({
          kind: 'spark',
          x: at.x + Math.cos(ang) * 12,
          y: at.y + Math.sin(ang) * 12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 24,
          ax: 0,
          ay: 30,
          size: randRange(3, 5.2),
          endSize: 0.4,
          alpha: 0.98,
          life: 0,
          maxLife: randRange(0.26, 0.48),
          color: i % 2 === 0 ? '#fbbf24' : '#fde047',
          coreColor: '#fffbeb',
          drag: 0.9,
          rotation: ang,
          vRot: 0,
          swayPhase: 0,
          additive: true,
        });
      }
    }

    const count = this.hybrid3d ? 5 : this.scaleCount(14);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const r = randRange(12, 26);
      this.pushParticle({
        kind: 'mote',
        x: at.x + Math.cos(ang) * r,
        y: at.y + Math.sin(ang) * r * 0.6,
        vx: Math.cos(ang) * 28,
        vy: randRange(-110, -60),
        ax: 0,
        ay: -20,
        size: randRange(2.5, 4.8),
        endSize: 0.4,
        alpha: 0.95,
        life: 0,
        maxLife: randRange(0.32, 0.55),
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.96,
        rotation: 0,
        vRot: 0,
        swayPhase: ang,
        additive: true,
      });
    }
  }

  private spawnDeathShatter(at: Point, element: VfxElement): void {
    const palette = ELEMENT_PALETTES[element];
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 14,
      endR: 74,
      lineWidth: 4,
      color: palette.glow,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.34,
    });

    const emberCount = this.scaleCount(18);
    for (let i = 0; i < emberCount; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(70, 240);
      this.pushParticle({
        kind: 'shard',
        x: at.x + randRange(-14, 14),
        y: at.y + randRange(-14, 14),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        ax: 0,
        ay: 180,
        size: randRange(3.5, 7),
        endSize: 0.5,
        alpha: 0.95,
        life: 0,
        maxLife: randRange(0.28, 0.55),
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.92,
        rotation: ang,
        vRot: randRange(-8, 8),
        swayPhase: 0,
        additive: true,
      });
    }

    const ashCount = this.scaleCount(12);
    for (let i = 0; i < ashCount; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(35, 120);
      this.pushParticle({
        kind: 'ash',
        x: at.x + randRange(-16, 16),
        y: at.y + randRange(-16, 16),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 50,
        ax: 0,
        ay: -30,
        size: randRange(4, 9),
        endSize: 1.5,
        alpha: 0.7,
        life: 0,
        maxLife: randRange(0.4, 0.72),
        color: '#334155',
        coreColor: '#64748b',
        drag: 0.94,
        rotation: ang,
        vRot: randRange(-4, 4),
        swayPhase: 0,
        additive: false,
      });
    }
  }

  private spawnCardBurn(at: Point): void {
    const fire = ELEMENT_PALETTES.fire;
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 12,
      endR: 68,
      lineWidth: 3.5,
      color: fire.glow,
      coreColor: fire.core,
      life: 0,
      maxLife: 0.4,
    });

    const count = this.scaleCount(24);
    for (let i = 0; i < count; i++) {
      const isAsh = i % 3 === 0;
      this.pushParticle({
        kind: isAsh ? 'ash' : 'ember',
        x: at.x + randRange(-26, 26),
        y: at.y + randRange(-18, 18),
        vx: randRange(-65, 65),
        vy: randRange(-180, -60),
        ax: 0,
        ay: -40,
        size: randRange(3, 6.5),
        endSize: 0.5,
        alpha: isAsh ? 0.75 : 0.95,
        life: 0,
        maxLife: randRange(0.35, 0.72),
        color: isAsh ? '#1f2937' : fire.mid,
        coreColor: isAsh ? '#475569' : fire.core,
        drag: 0.94,
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-5, 5),
        swayPhase: randRange(0, Math.PI * 2),
        additive: !isAsh,
      });
    }
  }

  private spawnDragTrail(at: Point, vx: number, vy: number, element: VfxElement): void {
    const palette = ELEMENT_PALETTES[element];
    const count = this.quality === 'high' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      this.pushParticle({
        kind: 'orb',
        x: at.x + randRange(-7, 7),
        y: at.y + randRange(-7, 7),
        vx: clamp(-vx * 0.18 + randRange(-24, 24), -140, 140),
        vy: clamp(-vy * 0.18 + randRange(-24, 24), -140, 140),
        ax: 0,
        ay: -18,
        size: randRange(2.8, 5.2),
        endSize: 0.4,
        alpha: 0.78,
        life: 0,
        maxLife: randRange(0.2, 0.36),
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.9,
        rotation: 0,
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnArmorShield(at: Point, amount: number): void {
    const isHeavy = amount >= 3;
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 12,
      endR: isHeavy ? 72 : 56,
      lineWidth: isHeavy ? 4.4 : 3.4,
      color: '#cbd5e1',
      coreColor: '#fffbeb',
      life: 0,
      maxLife: 0.4,
    });
    if (this.quality === 'high') {
      this.rings.push({
        x: at.x,
        y: at.y,
        startR: 8,
        endR: isHeavy ? 88 : 68,
        lineWidth: 2.2,
        color: '#fbbf24',
        coreColor: '#ffffff',
        life: 0,
        maxLife: 0.48,
      });
    }
    const shardCount = this.scaleCount(isHeavy ? 16 : 10);
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + randRange(-0.15, 0.15);
      const spd = randRange(65, 165);
      this.pushParticle({
        kind: 'shard',
        x: at.x + Math.cos(ang) * 16,
        y: at.y + Math.sin(ang) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 16,
        ax: 0,
        ay: 24,
        size: randRange(3, 5.4),
        endSize: 0.5,
        alpha: 0.94,
        life: 0,
        maxLife: randRange(0.28, 0.46),
        color: i % 3 === 0 ? '#fbbf24' : '#cbd5e1',
        coreColor: '#ffffff',
        drag: 0.9,
        rotation: ang,
        vRot: randRange(-4, 4),
        swayPhase: 0,
        additive: true,
      });
    }
  }

  private spawnStatusProc(
    at: Point,
    status: StatusKind
  ): void {
    const colorMap: Record<StatusKind, { mid: string; glow: string; core: string }> = {
      poison: { mid: '#4ade80', glow: '#16a34a', core: '#ecfdf5' },
      bleeding: { mid: '#f87171', glow: '#b91c1c', core: '#fef2f2' },
      laceration: { mid: '#fb7185', glow: '#9f1239', core: '#fff1f2' },
      burn: { mid: '#fb923c', glow: '#ea580c', core: '#fff7ed' },
      wet: { mid: '#38bdf8', glow: '#0284c7', core: '#f0f9ff' },
      freeze: { mid: '#bae6fd', glow: '#0ea5e9', core: '#ffffff' },
      sleep: { mid: '#a78bfa', glow: '#6366f1', core: '#f5f3ff' },
      vulnerable: { mid: '#fda4af', glow: '#be123c', core: '#fff1f2' },
      bloodMark: { mid:'#fb7185', glow:'#a40e58',core:'#ffe2ef' },
      moltenArmor: { mid: '#c44220', glow: '#ff7034', core: '#ffd8ad' },
      spore: { mid: '#78aa39', glow: '#a5f36b', core: '#e8ffbe' },
      weakened: { mid: '#c4b5fd', glow: '#7c3aed', core: '#f5f3ff' },
    };
    const palette = colorMap[status];

    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 10,
      endR: 54,
      lineWidth: 3.2,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.34,
    });

    if (status === 'bleeding' || status === 'laceration') {
      this.slashes.push({
        x: at.x,
        y: at.y,
        angleRad: status === 'bleeding' ? -0.55 : 0.65,
        radius: this.quality === 'high' ? 46 : 36,
        color: palette.mid,
        coreColor: palette.core,
        life: 0,
        maxLife: 0.24,
      });
    }

    const isRising = status === 'poison' || status === 'burn' || status === 'sleep';
    const count = this.scaleCount(14);
    for (let i = 0; i < count; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = isRising ? randRange(25, 85) : randRange(75, 200);
      this.pushParticle({
        kind: status === 'freeze' ? 'shard' : status === 'burn' ? 'ember' : isRising ? 'mote' : 'spark',
        x: at.x + randRange(-14, 14),
        y: at.y + randRange(-12, 12),
        vx: Math.cos(ang) * spd,
        vy: isRising ? randRange(-95, -35) : Math.sin(ang) * spd + 25,
        ax: 0,
        ay: isRising ? -18 : 130,
        size: randRange(2.8, 5.2),
        endSize: 0.4,
        alpha: 0.92,
        life: 0,
        maxLife: randRange(0.28, 0.54),
        color: i % 2 === 0 ? palette.mid : palette.glow,
        coreColor: palette.core,
        drag: 0.92,
        rotation: ang,
        vRot: randRange(-5, 5),
        swayPhase: randRange(0, Math.PI * 2),
        additive: true,
      });
    }
  }

  private spawnReanimateRise(at: Point, element: VfxElement): void {
    const palette = ELEMENT_PALETTES[element];
    this.rings.push({
      x: at.x,
      y: at.y + 8,
      startR: 12,
      endR: 72,
      lineWidth: 4,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.5,
    });
    if (this.quality === 'high') {
      this.rings.push({
        x: at.x,
        y: at.y + 8,
        startR: 22,
        endR: 92,
        lineWidth: 2.2,
        color: '#6d28d9',
        coreColor: '#e9d5ff',
        life: 0,
        maxLife: 0.6,
      });
    }

    const count = this.scaleCount(22);
    for (let i = 0; i < count; i++) {
      this.pushParticle({
        kind: i % 3 === 0 ? 'ash' : 'mote',
        x: at.x + randRange(-28, 28),
        y: at.y + randRange(6, 28),
        vx: randRange(-18, 18),
        vy: randRange(-150, -70),
        ax: 0,
        ay: -22,
        size: randRange(3, 6.2),
        endSize: 0.6,
        alpha: 0.92,
        life: 0,
        maxLife: randRange(0.45, 0.85),
        color: i % 2 === 0 ? palette.mid : '#7e22ce',
        coreColor: palette.core,
        drag: 0.96,
        rotation: randRange(0, Math.PI * 2),
        vRot: randRange(-3, 3),
        swayPhase: randRange(0, Math.PI * 2),
        additive: i % 3 !== 0,
      });
    }
  }

  private spawnDayNightShift(to: TimeOfDay): void {
    this.setTimeOfDay(to);
    const origin: Point = { x: this.viewportW * 0.5, y: this.viewportH * 0.18 };
    const element: VfxElement = to === 'DAY' ? 'gold' : 'arcane';
    const palette = ELEMENT_PALETTES[element];

    this.waves.push({
      origin,
      side: 'ALL_ENEMIES',
      element,
      life: 0,
      maxLife: 0.62,
    });
    this.rings.push({
      x: origin.x,
      y: origin.y,
      startR: 20,
      endR: Math.max(this.viewportW, this.viewportH) * 0.65,
      lineWidth: 4.5,
      color: to === 'DAY' ? '#fbbf24' : '#818cf8',
      coreColor: to === 'DAY' ? '#fffbeb' : '#e0e7ff',
      life: 0,
      maxLife: 0.55,
    });

    const count = this.scaleCount(28);
    for (let i = 0; i < count; i++) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(70, 260);
      this.pushParticle({
        kind: 'mote',
        x: randRange(this.viewportW * 0.15, this.viewportW * 0.85),
        y: randRange(this.viewportH * 0.08, this.viewportH * 0.55),
        vx: Math.cos(ang) * spd * 0.45,
        vy: to === 'DAY' ? randRange(25, 85) : randRange(-75, -20),
        ax: 0,
        ay: 0,
        size: randRange(2.5, 5.5),
        endSize: 0.5,
        alpha: 0.85,
        life: 0,
        maxLife: randRange(0.55, 1.05),
        color: to === 'DAY' ? palette.mid : '#818cf8',
        coreColor: palette.core,
        drag: 0.97,
        rotation: 0,
        vRot: 0,
        swayPhase: randRange(0, Math.PI * 2),
        additive: true,
      });
    }
  }

  private spawnLandTapShimmer(at: Point, color: ManaColor): void {
    const palette = MANA_COLOR_PALETTES[color] ?? ELEMENT_PALETTES.gold;
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 6,
      endR: 38,
      lineWidth: 2.6,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.34,
    });

    const count = this.scaleCount(9);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      this.pushParticle({
        kind: 'mote',
        x: at.x + Math.cos(ang) * 8,
        y: at.y + Math.sin(ang) * 8,
        vx: Math.cos(ang) * 32,
        vy: randRange(-90, -40),
        ax: 0,
        ay: -16,
        size: randRange(2.2, 4.2),
        endSize: 0.3,
        alpha: 0.92,
        life: 0,
        maxLife: randRange(0.28, 0.52),
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.94,
        rotation: 0,
        vRot: 0,
        swayPhase: ang,
        additive: true,
      });
    }
  }

  /** A5: Subtle mana-spend wisps traveling from spent mana crystal to played card (<= 300ms, 2D only). */
  private spawnManaSpend(from: Point, to: Point, color: ManaColor): void {
    const palette = MANA_COLOR_PALETTES[color] ?? ELEMENT_PALETTES.arcane;
    this.rings.push({
      x: from.x,
      y: from.y,
      startR: 4,
      endR: 22,
      lineWidth: 2,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.24,
    });
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const count = this.quality === 'high' ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const life = 0.22 + i * 0.025;
      const spreadX = randRange(-26, 26);
      const spreadY = randRange(-18, 18);
      this.pushParticle({
        kind: 'orb',
        x: from.x + randRange(-6, 6),
        y: from.y + randRange(-6, 6),
        vx: (dx + spreadX) / life,
        vy: (dy + spreadY) / life,
        ax: 0,
        ay: -40,
        size: randRange(2.4, 4.0),
        endSize: 0.5,
        alpha: 0.88,
        life: 0,
        maxLife: life,
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.98,
        rotation: 0,
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  /** A6: Crisp 250ms elemental sigil glint when casting a non-showcase spell from hand. */
  private spawnSpellOrigin(at: Point, element: VfxElement): void {
    const palette = ELEMENT_PALETTES[element];
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 8,
      endR: 40,
      lineWidth: 2.4,
      color: palette.mid,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.25,
    });
    const count = this.scaleCount(5);
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + randRange(-0.2, 0.2);
      const spd = randRange(55, 130);
      this.pushParticle({
        kind: 'spark',
        x: at.x,
        y: at.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: 0,
        ay: 0,
        size: randRange(2.2, 3.8),
        endSize: 0.3,
        alpha: 0.92,
        life: 0,
        maxLife: 0.24,
        color: palette.mid,
        coreColor: palette.core,
        drag: 0.9,
        rotation: ang,
        vRot: 0,
        swayPhase: 0,
        additive: true,
      });
    }
  }

  /** A4: Hero-shatter climax burst + single soft white flash (WCAG rate-limited). */
  private spawnLethalClimax(at: Point, winner: 'PLAYER_WIN' | 'AI_WIN' | 'DRAW'): void {
    const palette = winner === 'PLAYER_WIN' ? ELEMENT_PALETTES.gold : ELEMENT_PALETTES.fire;
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 16,
      endR: 135,
      lineWidth: 5.5,
      color: palette.mid,
      coreColor: '#ffffff',
      life: 0,
      maxLife: 0.52,
    });
    this.rings.push({
      x: at.x,
      y: at.y,
      startR: 8,
      endR: 92,
      lineWidth: 3.5,
      color: palette.glow,
      coreColor: palette.core,
      life: 0,
      maxLife: 0.38,
    });
    const shardCount = this.scaleCount(26);
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / Math.max(1, shardCount)) * Math.PI * 2 + randRange(-0.18, 0.18);
      const spd = randRange(120, 380);
      this.pushParticle({
        kind: i % 3 === 0 ? 'spark' : 'shard',
        x: at.x + randRange(-14, 14),
        y: at.y + randRange(-14, 14),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        ax: 0,
        ay: 140,
        size: randRange(4.2, 8.2),
        endSize: 0.6,
        alpha: 0.96,
        life: 0,
        maxLife: randRange(0.45, 0.85),
        color: i % 2 === 0 ? palette.mid : palette.glow,
        coreColor: '#ffffff',
        drag: 0.92,
        rotation: ang,
        vRot: randRange(-10, 10),
        swayPhase: 0,
        additive: true,
      });
    }
    if (vfxClock.canEmitFlash()) {
      this.flashAlpha = 0.34;
      this.flashColor = '#ffffff';
      this.flashLife = 0;
      this.flashMaxLife = 0.36;
    }
  }

  private getRadialSprite(coreColor: string, midColor: string): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${coreColor}|${midColor}`;
    const cached = this.glowSpriteCache.get(key);
    if (cached) return cached;
    try {
      const size = 64;
      const half = size / 2;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const gCtx = off.getContext('2d');
      if (!gCtx) return null;
      const grad = gCtx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, coreColor);
      grad.addColorStop(0.35, midColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, size, size);
      if (this.glowSpriteCache.size >= 48) {
        const firstKey = this.glowSpriteCache.keys().next().value;
        if (firstKey !== undefined) this.glowSpriteCache.delete(firstKey);
      }
      this.glowSpriteCache.set(key, off);
      return off;
    } catch {
      return null;
    }
  }

  private spawnAmbientEmber(): void {
    if (this.ambientCount >= MAX_AMBIENT_PARTICLES || this.viewportW <= 0 || this.viewportH <= 0) {
      return;
    }
    const leftSide = Math.random() < 0.5;
    const edgeBand = Math.max(48, this.viewportW * 0.085);
    const x = leftSide
      ? randRange(8, edgeBand)
      : randRange(this.viewportW - edgeBand, this.viewportW - 8);
    const isNight = this.timeOfDay === 'NIGHT';
    const y = isNight
      ? randRange(this.viewportH * 0.14, this.viewportH * 0.88)
      : randRange(this.viewportH * 0.55, this.viewportH - 12);
    const palette = isNight
      ? Math.random() < 0.5
        ? ELEMENT_PALETTES.arcane
        : ELEMENT_PALETTES.frost
      : Math.random() < 0.55
        ? ELEMENT_PALETTES.gold
        : ELEMENT_PALETTES.holy;

    this.pushParticle({
      kind: 'ambient',
      x,
      y,
      vx: randRange(-12, 12),
      vy: isNight ? randRange(-18, 12) : randRange(-48, -22),
      ax: 0,
      ay: isNight ? -1 : -4,
      size: randRange(1.8, 3.4),
      endSize: 0.6,
      alpha: randRange(0.25, 0.52),
      life: 0,
      maxLife: randRange(2.2, 4.2),
      color: isNight ? '#818cf8' : palette.mid,
      coreColor: isNight ? '#e0e7ff' : palette.core,
      drag: 0.995,
      rotation: 0,
      vRot: 0,
      swayPhase: randRange(0, Math.PI * 2),
      additive: true,
    });
  }

  step(dtSec: number, nowMs: number): void {
    const rawDt = clamp(dtSec, 0, 0.05);
    if (rawDt <= 0) return;
    // A1: Visual-only hit-stop / slow-mo (never stalls game state or input)
    const dt = rawDt * vfxClock.getTimeScale(nowMs);

    if (this.flashAlpha > 0.005) {
      this.flashLife += rawDt;
      if (this.flashLife >= this.flashMaxLife) {
        this.flashAlpha = 0;
      }
    }

    // Ambient tavern fireplace embers in desktop high 2D-fallback quality only.
    if (this.isAmbientEnabled()) {
      this.ambientSpawnAcc += dt;
      while (this.ambientSpawnAcc >= 0.16) {
        this.ambientSpawnAcc -= 0.16;
        this.spawnAmbientEmber();
      }
    }

    for (let i = this.colorStrikes.length - 1; i >= 0; i--) {
      const strike = this.colorStrikes[i];
      strike.elapsed += dt * 1000;
      if (strike.elapsed >= COLOR_EFFECT_MS) {
        this.colorStrikes.splice(i, 1);
      }
    }

    // Step projectiles & emit trail particles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.elapsedMs += dt * 1000;
      const t = clamp(proj.elapsedMs / proj.durationMs, 0, 1);
      const pos = quadBezier(proj.from, proj.ctrl, proj.to, t);
      const palette = ELEMENT_PALETTES[proj.element];

      const trailCount = this.quality === 'high' ? 2 : 1;
      const trailKind: Particle['kind'] =
        proj.element === 'frost'
          ? 'shard'
          : proj.element === 'holy'
            ? 'mote'
            : proj.element === 'fire' && Math.random() < 0.4
              ? 'spark'
              : 'ember';
      for (let k = 0; k < trailCount; k++) {
        this.pushParticle({
          kind: trailKind,
          x: pos.x + randRange(-4, 4),
          y: pos.y + randRange(-4, 4),
          vx: (pos.x - proj.lastX) * -12 + randRange(-35, 35),
          vy: (pos.y - proj.lastY) * -12 + randRange(-35, 35),
          ax: 0,
          ay: 0,
          size: randRange(3.2, 6),
          endSize: 0.5,
          alpha: 0.9,
          life: 0,
          maxLife: randRange(0.15, 0.28),
          color: palette.mid,
          coreColor: palette.core,
          drag: 0.9,
          rotation: Math.atan2(pos.y - proj.lastY, pos.x - proj.lastX),
          vRot: randRange(-4, 4),
          swayPhase: 0,
          additive: true,
        });
      }

      proj.lastX = pos.x;
      proj.lastY = pos.y;

      if (t >= 1) {
        this.projectiles.splice(i, 1);
      }
    }

    // Step bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      bolt.life += dt;
      if (bolt.life >= bolt.maxLife) {
        this.bolts.splice(i, 1);
      }
    }

    // Step rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.life += dt;
      if (ring.life >= ring.maxLife) {
        this.rings.splice(i, 1);
      }
    }

    // Step slashes
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const slash = this.slashes[i];
      slash.life += dt;
      if (slash.life >= slash.maxLife) {
        this.slashes.splice(i, 1);
      }
    }

    // Step AoE waves
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i];
      wave.life += dt;
      if (wave.life >= wave.maxLife) {
        this.waves.splice(i, 1);
      }
    }

    // Step rising buff chevrons & heal crosses
    for (let i = this.symbols.length - 1; i >= 0; i--) {
      const sym = this.symbols[i];
      if (sym.delay > 0) {
        sym.delay -= dt;
        continue;
      }
      sym.life += dt;
      sym.y += sym.vy * dt;
      if (sym.life >= sym.maxLife) {
        this.symbols.splice(i, 1);
      }
    }

    // Step particles
    const frameDragPow = dt * 60;
    const timeSec = nowMs * 0.001;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        if (p.kind === 'ambient') {
          this.ambientCount = Math.max(0, this.ambientCount - 1);
        }
        this.particles.splice(i, 1);
        continue;
      }

      const dragFactor = Math.pow(p.drag, frameDragPow);
      p.vx = p.vx * dragFactor + p.ax * dt;
      p.vy = p.vy * dragFactor + p.ay * dt;

      if (p.kind === 'mote' || p.kind === 'ambient') {
        p.x += (p.vx + Math.sin(timeSec * 3.2 + p.swayPhase) * 16) * dt;
      } else {
        p.x += p.vx * dt;
      }
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Pass 1: Non-additive particles (ash / smoke)
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.additive) {
        this.drawParticle(ctx, p);
      }
    }

    // Pass 2: Additive luminous effects (R5: crowd brightness governor + reduceFlashes cap)
    ctx.globalCompositeOperation = 'lighter';
    const brightOverlap =
      this.colorStrikes.length + this.rings.length + this.waves.length + this.bolts.length;
    const crowdAlpha =
      brightOverlap <= 2 ? 1.0 : brightOverlap === 3 ? 0.9 : brightOverlap === 4 ? 0.8 : 0.72;
    const additiveCap = vfxClock.isReduceFlashes() ? Math.min(0.74, crowdAlpha) : crowdAlpha;
    if (additiveCap < 0.99) {
      ctx.globalAlpha = additiveCap;
    }

    const readyImage = (img: HTMLImageElement | null): HTMLImageElement | null =>
      img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null;
    const atlas = readyImage(this.attackAtlas);
    const claws = readyImage(this.clawAtlas);
    const flameArt = readyImage(this.flameArt);
    const flameRing = readyImage(this.flameRing);
    for (const strike of this.colorStrikes) {
      drawColorStrike(ctx, { ...strike, ms: strike.elapsed, light: this.compactCombat || this.quality === 'low', art: atlas, clawArt: claws, flameArt, flameRing });
    }

    // AoE wave sweeps (soften 2D sweep when 3D ground wave owns depth on High FX)
    if (this.waves.length > 0) {
      if (this.hybrid3d) {
        ctx.save();
        ctx.globalAlpha = 0.42;
      }
      for (let i = 0; i < this.waves.length; i++) {
        this.drawAoeWave(ctx, this.waves[i]);
      }
      if (this.hybrid3d) ctx.restore();
    }

    // Shockwave & buff rings (soften 2D floor ring when 3D shockwave/rune ring is active)
    if (this.rings.length > 0) {
      if (this.hybrid3d) {
        ctx.save();
        ctx.globalAlpha = 0.48;
      }
      for (let i = 0; i < this.rings.length; i++) {
        this.drawRing(ctx, this.rings[i]);
      }
      if (this.hybrid3d) ctx.restore();
    }

    // Slash arcs
    for (let i = 0; i < this.slashes.length; i++) {
      this.drawSlashArc(ctx, this.slashes[i]);
    }

    // Additive particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.additive) {
        this.drawParticle(ctx, p);
      }
    }

    // Projectiles
    for (let i = 0; i < this.projectiles.length; i++) {
      this.drawProjectile(ctx, this.projectiles[i]);
    }

    // Branching lightning bolts
    for (let i = 0; i < this.bolts.length; i++) {
      this.drawLightningBolt(ctx, this.bolts[i]);
    }

    // Rising buff chevrons (▲) & healing crosses (+) — crisp source-over with dark backing for readability
    if (this.symbols.length > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      for (let i = 0; i < this.symbols.length; i++) {
        this.drawRisingSymbol(ctx, this.symbols[i]);
      }
    }

    // A4: Single soft lethal flash (WCAG rate-limited)
    if (this.flashAlpha > 0.005 && this.viewportW > 0 && this.viewportH > 0) {
      const ft = clamp(this.flashLife / this.flashMaxLife, 0, 1);
      const a = this.flashAlpha * (1 - ft) * (1 - ft);
      if (a > 0.005) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a;
        ctx.fillStyle = this.flashColor;
        ctx.fillRect(0, 0, this.viewportW, this.viewportH);
      }
    }

    ctx.restore();
  }

  private drawRisingSymbol(ctx: CanvasRenderingContext2D, sym: RisingSymbolFx): void {
    if (sym.delay > 0) return;
    const t = clamp(sym.life / sym.maxLife, 0, 1);
    const fadeIn = Math.min(1, t * 5);
    const fadeOut = 1 - Math.pow(t, 1.8);
    const alpha = fadeIn * fadeOut;
    if (alpha <= 0.02) return;

    const s = sym.size * (0.85 + 0.25 * Math.sin(t * Math.PI));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sym.x, sym.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const trace = () => {
      ctx.beginPath();
      if (sym.kind === 'chevron') {
        // Double upward chevron ▲▲
        ctx.moveTo(-s, s * 0.25);
        ctx.lineTo(0, -s * 0.65);
        ctx.lineTo(s, s * 0.25);
        ctx.moveTo(-s * 0.72, s * 0.85);
        ctx.lineTo(0, s * 0.12);
        ctx.lineTo(s * 0.72, s * 0.85);
      } else {
        // Crisp healing plus '+'
        ctx.moveTo(-s * 0.75, 0);
        ctx.lineTo(s * 0.75, 0);
        ctx.moveTo(0, -s * 0.75);
        ctx.lineTo(0, s * 0.75);
      }
    };

    // Dark contrast outline so it pops on bright snowy/marble cards
    trace();
    ctx.strokeStyle = 'rgba(18, 12, 4, 0.75)';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Colored aura stroke
    trace();
    ctx.strokeStyle = sym.color;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Hot luminous inner core
    trace();
    ctx.strokeStyle = sym.coreColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();
  }

  private drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
    const t = clamp(p.life / p.maxLife, 0, 1);
    const fadeIn = p.kind === 'ambient' ? Math.min(1, t * 5) : 1;
    const alpha = p.alpha * fadeIn * (1 - t);
    if (alpha <= 0.01) return;

    const r = Math.max(0.2, p.size + (p.endSize - p.size) * t);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);

    if (p.kind === 'spark') {
      const speed = Math.hypot(p.vx, p.vy);
      const streak = clamp(speed * 0.045, r * 1.4, 22);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.strokeStyle = p.color;
      ctx.lineWidth = r * 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-streak, 0);
      ctx.lineTo(streak * 0.4, 0);
      ctx.stroke();

      ctx.strokeStyle = p.coreColor;
      ctx.lineWidth = Math.max(0.8, r * 0.45);
      ctx.beginPath();
      ctx.moveTo(-streak * 0.55, 0);
      ctx.lineTo(streak * 0.35, 0);
      ctx.stroke();
    } else if (p.kind === 'shard') {
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(r * 1.5, 0);
      ctx.lineTo(0, r * 0.72);
      ctx.lineTo(-r * 1.2, 0);
      ctx.lineTo(0, -r * 0.72);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = p.coreColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ash') {
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-r * 0.7, -r * 0.45, r * 1.4, r * 0.9);
    } else {
      // R9: Pre-rendered radial glow sprite (falls back to radial gradient in headless/jsdom)
      const rad = r * 2.2;
      const sprite = this.getRadialSprite(p.coreColor, p.color);
      if (sprite) {
        ctx.drawImage(sprite, -rad, -rad, rad * 2, rad * 2);
      } else {
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        grad.addColorStop(0, p.coreColor);
        grad.addColorStop(0.35, p.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileFx): void {
    const t = clamp(proj.elapsedMs / proj.durationMs, 0, 1);
    const pos = quadBezier(proj.from, proj.ctrl, proj.to, t);
    const palette = ELEMENT_PALETTES[proj.element];
    const isVibrant = proj.element === 'fire' || proj.element === 'holy';

    ctx.save();
    // Outer radial aura (R9 cached sprite)
    const auraR = isVibrant ? 35 : 28;
    const sprite = this.getRadialSprite(palette.core, palette.mid);
    if (sprite) {
      ctx.drawImage(sprite, pos.x - auraR, pos.y - auraR, auraR * 2, auraR * 2);
    } else {
      const grad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, auraR);
      grad.addColorStop(0, palette.core);
      grad.addColorStop(0.32, palette.mid);
      grad.addColorStop(0.68, palette.glow);
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Radiant star-flare glint for Holy projectiles
    if (proj.element === 'holy') {
      ctx.strokeStyle = palette.core;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pos.x - 16, pos.y);
      ctx.lineTo(pos.x + 16, pos.y);
      ctx.moveTo(pos.x, pos.y - 16);
      ctx.lineTo(pos.x, pos.y + 16);
      ctx.stroke();
    }

    // Hot white core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, isVibrant ? 7.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawLightningBolt(ctx: CanvasRenderingContext2D, bolt: LightningBoltFx): void {
    const t = clamp(bolt.life / bolt.maxLife, 0, 1);
    const flicker = 0.72 + 0.28 * Math.sin(t * 42 + bolt.flickerSeed);
    const baseAlpha = (1 - t * t) * flicker;
    if (baseAlpha <= 0.02) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let s = 0; s < bolt.segments.length; s++) {
      const seg = bolt.segments[s];
      if (seg.points.length < 2) continue;

      const tracePath = () => {
        ctx.beginPath();
        ctx.moveTo(seg.points[0].x, seg.points[0].y);
        for (let i = 1; i < seg.points.length; i++) {
          ctx.lineTo(seg.points[i].x, seg.points[i].y);
        }
      };

      // Wide outer glow
      ctx.globalAlpha = baseAlpha * 0.28 * seg.alphaScale;
      ctx.strokeStyle = bolt.glowColor;
      ctx.lineWidth = seg.width * 3.4;
      tracePath();
      ctx.stroke();

      // Mid colored stroke
      ctx.globalAlpha = baseAlpha * 0.72 * seg.alphaScale;
      ctx.strokeStyle = bolt.glowColor;
      ctx.lineWidth = seg.width * 1.65;
      tracePath();
      ctx.stroke();

      // Bright white core
      ctx.globalAlpha = baseAlpha * 0.96 * seg.alphaScale;
      ctx.strokeStyle = bolt.coreColor;
      ctx.lineWidth = Math.max(1, seg.width * 0.58);
      tracePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawRing(ctx: CanvasRenderingContext2D, ring: RingFx): void {
    const t = clamp(ring.life / ring.maxLife, 0, 1);
    const eased = easeOutCubic(t);
    const r = Math.max(1, ring.startR + (ring.endR - ring.startR) * eased);
    const alpha = (1 - t) * 0.9;
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = Math.max(0.8, ring.lineWidth * (1 - t * 0.55) * 2.1);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.95;
    ctx.strokeStyle = ring.coreColor;
    ctx.lineWidth = Math.max(0.5, ring.lineWidth * (1 - t * 0.65) * 0.75);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSlashArc(ctx: CanvasRenderingContext2D, slash: SlashArcFx): void {
    const t = clamp(slash.life / slash.maxLife, 0, 1);
    const alpha = Math.sin(Math.min(1, t * 2.4) * (Math.PI * 0.5)) * (1 - t);
    if (alpha <= 0.01) return;

    const r = slash.radius * (0.75 + 0.35 * easeOutCubic(t));
    const sweep = 1.45;
    const startA = -sweep * 0.5;
    const endA = sweep * 0.5;

    ctx.save();
    ctx.translate(slash.x, slash.y);
    ctx.rotate(slash.angleRad);
    ctx.lineCap = 'round';

    // Outer elemental glow arc
    ctx.globalAlpha = alpha * 0.65;
    ctx.strokeStyle = slash.color;
    ctx.lineWidth = 14 * (1 - t * 0.6);
    ctx.beginPath();
    ctx.arc(-r * 0.35, 0, r, startA, endA);
    ctx.stroke();

    // Inner razor white arc
    ctx.globalAlpha = alpha * 0.95;
    ctx.strokeStyle = slash.coreColor;
    ctx.lineWidth = 4.2 * (1 - t * 0.5);
    ctx.beginPath();
    ctx.arc(-r * 0.35, 0, r, startA + 0.12, endA - 0.12);
    ctx.stroke();

    ctx.restore();
  }

  private drawAoeWave(ctx: CanvasRenderingContext2D, wave: AoeWaveFx): void {
    const t = clamp(wave.life / wave.maxLife, 0, 1);
    const alpha = (1 - t) * 0.42;
    if (alpha <= 0.01) return;

    const palette = ELEMENT_PALETTES[wave.element];
    const maxR = Math.max(this.viewportW, this.viewportH) * 0.62;
    const r = Math.max(12, maxR * easeOutCubic(t));

    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(
      wave.origin.x,
      wave.origin.y,
      r * 0.45,
      wave.origin.x,
      wave.origin.y,
      r
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.75, palette.glow);
    grad.addColorStop(0.92, palette.mid);
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(wave.origin.x, wave.origin.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
