import React, { useEffect, useRef, useState } from 'react';
import type { ArenaBiome, ArenaFxQuality, ArenaTimeOfDay } from './FieldBiomeTerrain3D';
import { CHRISTMAS_ARENA_THEME } from './christmasArenaConfig';
import { PAINTERLY_ARENA_URLS } from './painterlyAssets';

export type BiomeToyId = 'banner' | 'wildflowers-left' | 'wildflowers-right' | 'column-right';

export interface Biome25DStageConfig {
  daySrc: string;
  nightSrc: string;
  hasLivingWindAndToys: boolean;
}

export const BIOME_25D_STAGES: Partial<Record<ArenaBiome, Biome25DStageConfig>> = {
  STONE: {
    daySrc: PAINTERLY_ARENA_URLS.sunlitTempleBackdropDay,
    nightSrc: PAINTERLY_ARENA_URLS.sunlitTempleBackdropNight,
    hasLivingWindAndToys: true,
  },
};

type ToyListener = (id: BiomeToyId) => void;
const toyListeners = new Set<ToyListener>();

export function triggerBiomeToy(id: BiomeToyId): void {
  toyListeners.forEach((listener) => listener(id));
}

export function subscribeBiomeToy(listener: (id: BiomeToyId) => void): () => void {
  toyListeners.add(listener);
  return () => {
    toyListeners.delete(listener);
  };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

interface FloatingButterfly {
  baseX: number;
  baseY: number;
  radiusX: number;
  radiusY: number;
  speed: number;
  phase: number;
  wingSpeed: number;
  size: number;
  life: number;
  maxLife: number;
  driftVx: number;
  driftVy: number;
  ephemeral: boolean;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  kind: 'spark' | 'petal' | 'rune';
  phase: number;
}

interface RunePulse {
  x: number;
  y: number;
  age: number;
  duration: number;
}

function createAmbientButterflies(): FloatingButterfly[] {
  return [
    {
      baseX: 0.105,
      baseY: 0.56,
      radiusX: 0.045,
      radiusY: 0.055,
      speed: 0.55,
      phase: 0.4,
      wingSpeed: 9.5,
      size: 7.2,
      life: 0,
      maxLife: Infinity,
      driftVx: 0,
      driftVy: 0,
      ephemeral: false,
    },
    {
      baseX: 0.885,
      baseY: 0.62,
      radiusX: 0.048,
      radiusY: 0.05,
      speed: 0.48,
      phase: 2.6,
      wingSpeed: 8.8,
      size: 6.8,
      life: 0,
      maxLife: Infinity,
      driftVx: 0,
      driftVy: 0,
      ephemeral: false,
    },
    {
      baseX: 0.145,
      baseY: 0.34,
      radiusX: 0.036,
      radiusY: 0.042,
      speed: 0.42,
      phase: 4.8,
      wingSpeed: 10.2,
      size: 6.2,
      life: 0,
      maxLife: Infinity,
      driftVx: 0,
      driftVy: 0,
      ephemeral: false,
    },
  ];
}

export interface BiomeStage25DProps {
  biome: ArenaBiome;
  timeOfDay: ArenaTimeOfDay;
  fxQuality: ArenaFxQuality;
  skyOnly?: boolean;
}

const BANNER_MASK =
  'radial-gradient(ellipse 9% 28% at 13.5% 22%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 88%)';
const LEFT_FLOWERS_MASK =
  'radial-gradient(ellipse 13% 18% at 10% 56%, rgba(0,0,0,1) 44%, rgba(0,0,0,0) 88%)';
const RIGHT_FLOWERS_MASK =
  'radial-gradient(ellipse 12% 17% at 88% 63%, rgba(0,0,0,1) 44%, rgba(0,0,0,0) 88%)';
const FOREGROUND_MASK =
  'radial-gradient(ellipse 16% 24% at 7% 84%, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 90%), radial-gradient(ellipse 18% 26% at 92% 84%, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 90%)';

export const BiomeStage25D: React.FC<BiomeStage25DProps> = ({
  biome,
  timeOfDay,
  fxQuality,
  skyOnly = false,
}) => {
  const stageConfig = BIOME_25D_STAGES[biome];
  const baseLayerRef = useRef<HTMLDivElement>(null);
  const fgLayerRef = useRef<HTMLDivElement>(null);
  const bannerLayerRef = useRef<HTMLDivElement>(null);
  const leftFlowerLayerRef = useRef<HTMLDivElement>(null);
  const rightFlowerLayerRef = useRef<HTMLDivElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  const toyBoostUntilRef = useRef<Record<BiomeToyId, number>>({
    banner: 0,
    'wildflowers-left': 0,
    'wildflowers-right': 0,
    'column-right': 0,
  });
  const butterfliesRef = useRef<FloatingButterfly[]>(createAmbientButterflies());
  const particlesRef = useRef<BurstParticle[]>([]);
  const runePulsesRef = useRef<RunePulse[]>([]);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerCurrentRef = useRef({ x: 0, y: 0 });
  const timeOfDayRef = useRef<ArenaTimeOfDay>(timeOfDay);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);

  useEffect(() => {
    timeOfDayRef.current = timeOfDay;
  }, [timeOfDay]);

  useEffect(() => {
    setReducedMotion(prefersReducedMotion());
  }, []);

  useEffect(() => {
    const handleToy = (id: BiomeToyId) => {
      const now = performance.now();
      toyBoostUntilRef.current[id] = now + 1700;

      if (id === 'banner') {
        for (let i = 0; i < 22; i += 1) {
          const ang = (Math.random() - 0.15) * Math.PI * 1.1;
          const spd = 0.045 + Math.random() * 0.095;
          particlesRef.current.push({
            x: 0.132 + (Math.random() - 0.5) * 0.04,
            y: 0.23 + (Math.random() - 0.5) * 0.12,
            vx: Math.cos(ang) * spd,
            vy: -0.02 + Math.sin(ang) * spd * 0.7,
            life: 0,
            maxLife: 1.0 + Math.random() * 0.65,
            size: 2.5 + Math.random() * 3.2,
            kind: 'spark',
            phase: Math.random() * Math.PI * 2,
          });
        }
      } else if (id === 'wildflowers-left' || id === 'wildflowers-right') {
        const cx = id === 'wildflowers-left' ? 0.1 : 0.88;
        const cy = id === 'wildflowers-left' ? 0.55 : 0.62;
        const dir = id === 'wildflowers-left' ? 1 : -1;
        for (let i = 0; i < 5; i += 1) {
          butterfliesRef.current.push({
            baseX: cx + (Math.random() - 0.5) * 0.04,
            baseY: cy + (Math.random() - 0.5) * 0.05,
            radiusX: 0.028 + Math.random() * 0.02,
            radiusY: 0.025 + Math.random() * 0.02,
            speed: 1.1 + Math.random() * 0.6,
            phase: Math.random() * Math.PI * 2,
            wingSpeed: 13 + Math.random() * 4,
            size: 6.4 + Math.random() * 2.2,
            life: 0,
            maxLife: 3.4 + Math.random() * 1.1,
            driftVx: dir * (0.018 + Math.random() * 0.022),
            driftVy: -(0.028 + Math.random() * 0.024),
            ephemeral: true,
          });
        }
        for (let i = 0; i < 16; i += 1) {
          particlesRef.current.push({
            x: cx + (Math.random() - 0.5) * 0.06,
            y: cy + (Math.random() - 0.5) * 0.05,
            vx: dir * (0.02 + Math.random() * 0.045) + (Math.random() - 0.5) * 0.03,
            vy: -(0.035 + Math.random() * 0.055),
            life: 0,
            maxLife: 1.4 + Math.random() * 0.8,
            size: 3.4 + Math.random() * 2.4,
            kind: 'petal',
            phase: Math.random() * Math.PI * 2,
          });
        }
      } else if (id === 'column-right') {
        runePulsesRef.current.push({
          x: 0.92,
          y: 0.78,
          age: 0,
          duration: 1.85,
        });
        for (let i = 0; i < 16; i += 1) {
          particlesRef.current.push({
            x: 0.915 + (Math.random() - 0.5) * 0.055,
            y: 0.84 - Math.random() * 0.12,
            vx: (Math.random() - 0.5) * 0.018,
            vy: -(0.04 + Math.random() * 0.05),
            life: 0,
            maxLife: 1.3 + Math.random() * 0.7,
            size: 2.8 + Math.random() * 2.6,
            kind: 'rune',
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    };

    return subscribeBiomeToy(handleToy);
  }, []);

  useEffect(() => {
    if (!stageConfig || fxQuality === 'low' || reducedMotion) return;

    const handlePointerMove = (e: PointerEvent) => {
      const vw = Math.max(window.innerWidth || 1, 1);
      const vh = Math.max(window.innerHeight || 1, 1);
      pointerTargetRef.current.x = (e.clientX / vw - 0.5) * 2;
      pointerTargetRef.current.y = (e.clientY / vh - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const t = now * 0.001;

      const pc = pointerCurrentRef.current;
      const pt = pointerTargetRef.current;
      const damp = 1 - Math.exp(-5.5 * dt);
      pc.x += (pt.x - pc.x) * damp;
      pc.y += (pt.y - pc.y) * damp;

      if (baseLayerRef.current) {
        baseLayerRef.current.style.transform = `translate3d(${(-pc.x * 5).toFixed(2)}px, ${(-pc.y * 3.5).toFixed(2)}px, 0) scale(1.032)`;
      }
      if (fgLayerRef.current) {
        fgLayerRef.current.style.transform = `translate3d(${(pc.x * 9).toFixed(2)}px, ${(pc.y * 6).toFixed(2)}px, 0) scale(1.04)`;
      }

      const bannerBoost = now < toyBoostUntilRef.current.banner ? 1 : 0;
      const bannerAmp = bannerBoost ? 2.6 : 0.75;
      const bannerSkew = Math.sin(t * (bannerBoost ? 5.6 : 1.7)) * bannerAmp;
      const bannerShiftX = Math.cos(t * (bannerBoost ? 4.8 : 1.3)) * (bannerBoost ? 4.2 : 1.1);
      if (bannerLayerRef.current) {
        bannerLayerRef.current.style.transform = `translate3d(${(bannerShiftX - pc.x * 4).toFixed(2)}px, ${(-pc.y * 3).toFixed(2)}px, 0) skewX(${bannerSkew.toFixed(2)}deg) scale(1.032)`;
      }

      const lfBoost = now < toyBoostUntilRef.current['wildflowers-left'] ? 1 : 0;
      const lfRot = Math.sin(t * (lfBoost ? 6.4 : 1.5)) * (lfBoost ? 1.8 : 0.45);
      if (leftFlowerLayerRef.current) {
        leftFlowerLayerRef.current.style.transform = `translate3d(${(-pc.x * 4.5).toFixed(2)}px, ${(-pc.y * 3).toFixed(2)}px, 0) rotate(${lfRot.toFixed(2)}deg) scale(1.032)`;
      }

      const rfBoost = now < toyBoostUntilRef.current['wildflowers-right'] ? 1 : 0;
      const rfRot = Math.cos(t * (rfBoost ? 6.2 : 1.45)) * (rfBoost ? 1.8 : 0.45);
      if (rightFlowerLayerRef.current) {
        rightFlowerLayerRef.current.style.transform = `translate3d(${(-pc.x * 4.5).toFixed(2)}px, ${(-pc.y * 3).toFixed(2)}px, 0) rotate(${rfRot.toFixed(2)}deg) scale(1.032)`;
      }

      const canvas = overlayCanvasRef.current;
      const ctx = canvas?.getContext('2d') ?? null;
      if (canvas && ctx) {
        const w = canvas.clientWidth || window.innerWidth || 1280;
        const h = canvas.clientHeight || window.innerHeight || 720;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.clearRect(0, 0, w, h);

        const isDay = timeOfDayRef.current === 'DAY';

        // 1. Drifting upper-right sunlit wisps / night starlight haze
        for (let i = 0; i < 3; i += 1) {
          const cx = w * (0.64 + i * 0.13 + Math.sin(t * 0.14 + i * 2.1) * 0.04);
          const cy = h * (0.09 + i * 0.065 + Math.cos(t * 0.18 + i) * 0.02);
          const r = w * (0.14 + i * 0.03);
          const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
          if (isDay) {
            grad.addColorStop(0, 'rgba(255, 246, 214, 0.16)');
            grad.addColorStop(1, 'rgba(255, 246, 214, 0)');
          } else {
            grad.addColorStop(0, 'rgba(130, 178, 255, 0.11)');
            grad.addColorStop(1, 'rgba(130, 178, 255, 0)');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2. Column ancient rune pulse (triggered by clicking bottom-right foreground column)
        runePulsesRef.current = runePulsesRef.current.filter((rp) => {
          rp.age += dt;
          if (rp.age >= rp.duration) return false;
          const p = rp.age / rp.duration;
          const env = Math.sin(p * Math.PI);
          const rx = rp.x * w;
          const ry = (rp.y - p * 0.08) * h;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.strokeStyle = isDay
            ? `rgba(255, 226, 128, ${(0.88 * env).toFixed(3)})`
            : `rgba(125, 211, 252, ${(0.92 * env).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.shadowColor = isDay ? '#fbbf24' : '#38bdf8';
          ctx.shadowBlur = 14;
          const rad = 16 + p * 26;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.stroke();

          ctx.rotate(t * 1.4);
          ctx.beginPath();
          for (let k = 0; k < 4; k += 1) {
            const a = (k / 4) * Math.PI * 2;
            ctx.moveTo(Math.cos(a) * rad * 0.45, Math.sin(a) * rad * 0.45);
            ctx.lineTo(Math.cos(a) * rad * 1.25, Math.sin(a) * rad * 1.25);
          }
          ctx.stroke();
          ctx.restore();
          return true;
        });

        // 3. Autonomous + burst butterflies / lunar moths
        butterfliesRef.current = butterfliesRef.current.filter((b) => {
          b.life += dt;
          if (b.life >= b.maxLife) return false;
          b.baseX += b.driftVx * dt;
          b.baseY += b.driftVy * dt;

          const px = (b.baseX + Math.sin(t * b.speed + b.phase) * b.radiusX) * w;
          const py = (b.baseY + Math.cos(t * b.speed * 1.35 + b.phase) * b.radiusY) * h;
          const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * b.wingSpeed + b.phase));
          const fade = b.ephemeral
            ? Math.sin(Math.min(1, b.life / b.maxLife) * Math.PI)
            : 0.92;

          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.sin(t * 2.1 + b.phase) * 0.35);
          ctx.globalAlpha = Math.max(0, fade);
          ctx.fillStyle = isDay ? '#fff1b8' : '#a5f3fc';
          ctx.shadowColor = isDay ? 'rgba(251, 191, 36, 0.75)' : 'rgba(139, 92, 246, 0.85)';
          ctx.shadowBlur = isDay ? 6 : 10;

          // Left & right fluttering wings
          const ws = b.size;
          ctx.beginPath();
          ctx.ellipse(-ws * 0.45 * flap, 0, ws * 0.55 * flap, ws * 0.42, -0.3, 0, Math.PI * 2);
          ctx.ellipse(ws * 0.45 * flap, 0, ws * 0.55 * flap, ws * 0.42, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return true;
        });

        // 4. Toy burst sparks, petals & arcane rune motes
        particlesRef.current = particlesRef.current.filter((ptItem) => {
          ptItem.life += dt;
          if (ptItem.life >= ptItem.maxLife) return false;
          const progress = ptItem.life / ptItem.maxLife;
          const alpha = 1 - progress;
          ptItem.x += (ptItem.vx + Math.sin(t * 4 + ptItem.phase) * 0.012) * dt;
          ptItem.y += ptItem.vy * dt;
          if (ptItem.kind === 'petal') {
            ptItem.vy += 0.025 * dt;
          }

          ctx.save();
          ctx.translate(ptItem.x * w, ptItem.y * h);
          ctx.globalAlpha = alpha;
          if (ptItem.kind === 'petal') {
            ctx.rotate(t * 3 + ptItem.phase);
            ctx.fillStyle = isDay ? '#fff8dc' : '#ddd6fe';
            ctx.beginPath();
            ctx.ellipse(0, 0, ptItem.size * 1.1, ptItem.size * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (ptItem.kind === 'rune') {
            ctx.fillStyle = isDay ? '#fde047' : '#7dd3fc';
            ctx.shadowColor = isDay ? '#f59e0b' : '#38bdf8';
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(0, 0, ptItem.size * 0.75, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = isDay ? '#fef08a' : '#93c5fd';
            ctx.shadowColor = '#fbbf24';
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(0, 0, ptItem.size * 0.7, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          return true;
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [fxQuality, reducedMotion, stageConfig]);

  if (!stageConfig) {
    return null;
  }

  const isDay = timeOfDay === 'DAY';
  const showAnimatedPatches = stageConfig.hasLivingWindAndToys && fxQuality !== 'low' && !reducedMotion;

  const renderDualBackdropImgs = () => (
    <>
      <img
        src={stageConfig.nightSrc}
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <img
        src={stageConfig.daySrc}
        alt=""
        className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ${
          isDay ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </>
  );

  return (
    <div
      data-biome-stage-25d={biome}
      data-sky-only={skyOnly ? 'true' : undefined}
      className="absolute inset-0 pointer-events-none select-none overflow-hidden"
    >
      {skyOnly ? (
        biome === 'STONE' && CHRISTMAS_ARENA_THEME ? (
          <div
            className="absolute inset-0"
            style={{
              background: isDay
                ? 'linear-gradient(180deg, #6baee8 0%, #b7daf5 32%, #d8ecfa 100%)'
                : 'linear-gradient(180deg, #060f28 0%, #10244e 34%, #18305c 100%)',
            }}
          >
            {/* Focus on the cozy Christmas village, bridge & glacial lake inside the carved upper window */}
            <div className="absolute top-0 left-0 right-0 h-[42%] sm:h-[46%] overflow-hidden">
              <img
                data-biome-sky="christmas-night"
                src={PAINTERLY_ARENA_URLS.christmasVistaNight}
                alt=""
                className="absolute inset-0 w-full h-full object-cover object-[50%_74%] brightness-[1.04] contrast-[1.07] saturate-[1.08] pointer-events-none select-none"
              />
              <img
                data-biome-sky="christmas-day"
                src={PAINTERLY_ARENA_URLS.christmasVistaDay}
                alt=""
                className={`absolute inset-0 w-full h-full object-cover object-[50%_74%] brightness-[1.04] contrast-[1.07] saturate-[1.08] transition-opacity duration-700 pointer-events-none select-none ${
                  isDay ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          </div>
        ) : (
          <>
            <div
              data-biome-sky="night"
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 85% 65% at 78% 12%, rgba(167, 139, 250, 0.25), transparent 62%), linear-gradient(180deg, #060d26 0%, #101d47 52%, #1d2d63 100%)',
              }}
            />
            <div
              data-biome-sky="day"
              className={`absolute inset-0 transition-opacity duration-700 ${
                isDay ? 'opacity-100' : 'opacity-0'
              }`}
              style={{
                background:
                  'radial-gradient(ellipse 85% 65% at 80% 10%, rgba(255, 248, 214, 0.92) 0%, rgba(254, 232, 178, 0.55) 38%, transparent 70%), linear-gradient(180deg, #8ec5f5 0%, #d4eafc 48%, #f2e2c2 100%)',
              }}
            />
          </>
        )
      ) : (
        <>
          {/* Plane 1 (Far / Base): Full-bleed temple courtyard painting */}
          <div
            ref={baseLayerRef}
            data-parallax-plane="base"
            className="absolute inset-0 will-change-transform"
            style={{ transform: 'scale(1.032)' }}
          >
            {renderDualBackdropImgs()}
          </div>

          {/* Plane 2 (Midground Living Wind Patches): Banner + Left/Right Wildflower clusters */}
          {showAnimatedPatches && (
            <>
              <div
                ref={bannerLayerRef}
                data-parallax-plane="banner"
                className="absolute inset-0 will-change-transform"
                style={{
                  transform: 'scale(1.032)',
                  maskImage: BANNER_MASK,
                  WebkitMaskImage: BANNER_MASK,
                }}
              >
                {renderDualBackdropImgs()}
              </div>
              <div
                ref={leftFlowerLayerRef}
                data-parallax-plane="wildflowers-left"
                className="absolute inset-0 will-change-transform"
                style={{
                  transform: 'scale(1.032)',
                  maskImage: LEFT_FLOWERS_MASK,
                  WebkitMaskImage: LEFT_FLOWERS_MASK,
                }}
              >
                {renderDualBackdropImgs()}
              </div>
              <div
                ref={rightFlowerLayerRef}
                data-parallax-plane="wildflowers-right"
                className="absolute inset-0 will-change-transform"
                style={{
                  transform: 'scale(1.032)',
                  maskImage: RIGHT_FLOWERS_MASK,
                  WebkitMaskImage: RIGHT_FLOWERS_MASK,
                }}
              >
                {renderDualBackdropImgs()}
              </div>
            </>
          )}

          {/* Plane 3 (Foreground Frame): Lower-left column & lower-right fluted temple column */}
          {showAnimatedPatches && (
            <div
              ref={fgLayerRef}
              data-parallax-plane="foreground"
              className="absolute inset-0 will-change-transform"
              style={{
                transform: 'scale(1.04)',
                maskImage: FOREGROUND_MASK,
                WebkitMaskImage: FOREGROUND_MASK,
              }}
            >
              {renderDualBackdropImgs()}
            </div>
          )}
        </>
      )}

      {/* Ambient sky wisps, autonomous butterflies, and interactive toy bursts (skip summer butterflies on Christmas vista) */}
      {fxQuality !== 'low' && !(skyOnly && biome === 'STONE' && CHRISTMAS_ARENA_THEME) && (
        <canvas
          ref={overlayCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      )}
    </div>
  );
};
