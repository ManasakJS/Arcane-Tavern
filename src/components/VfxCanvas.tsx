import { useEffect, useRef } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { ParticleEngine } from '@/vfx';
import { vfxBus } from '@/vfx';
import type { FxQuality } from '@/vfx';

export function VfxCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const fxQuality = useGameStore((s) => s.settings.fxQuality) ?? 'high';
  const qualityRef = useRef<FxQuality>(fxQuality);

  useEffect(() => {
    qualityRef.current = fxQuality;
    engineRef.current?.setQuality(fxQuality);
  }, [fxQuality]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const engine = new ParticleEngine();
    engine.setQuality(qualityRef.current);
    engine.preloadColorArtwork();
    engineRef.current = engine;

    let viewportW = canvas.clientWidth || window.innerWidth;
    let viewportH = canvas.clientHeight || window.innerHeight;

    const updateViewport = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewportW = canvas.clientWidth || window.innerWidth;
      viewportH = canvas.clientHeight || window.innerHeight;
      const targetW = Math.floor(viewportW * dpr);
      const targetH = Math.floor(viewportH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.setViewport(viewportW, viewportH);
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateViewport();
      });
      resizeObserver.observe(document.documentElement);
      resizeObserver.observe(canvas);
    }

    const unsubscribe = vfxBus.subscribe((cmd) => {
      engine.spawn(cmd);
    });

    let rafId = 0;
    let lastTime = performance.now();
    let hadActiveFrame = false;

    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      const isActive =
        engine.getActiveCount() > 0 || qualityRef.current === 'high';

      if (isActive) {
        engine.step(dtSec, nowMs);
        ctx.clearRect(0, 0, viewportW, viewportH);
        engine.render(ctx);
        hadActiveFrame = true;
      } else if (hadActiveFrame) {
        ctx.clearRect(0, 0, viewportW, viewportH);
        hadActiveFrame = false;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateViewport);
      resizeObserver?.disconnect();
      unsubscribe();
      engine.clear();
      engineRef.current = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 w-screen h-screen z-40"
    />
  );
}
