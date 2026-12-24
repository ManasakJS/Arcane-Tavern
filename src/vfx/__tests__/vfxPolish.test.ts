import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearStatBadges,
  invalidateVfxRectCache,
  ParticleEngine,
  reactToHeroHit,
  vfxClock,
} from '@/vfx';
import { useGameStore } from '@/store/useGameStore';
import {
  ENABLE_3D_COMBAT_EMBLEMS,
  ENABLE_LEGACY_3D_COMBAT_VFX,
} from '@/components/arena3d/arenaVfxFlags';

afterEach(() => {
  vfxClock.reset();
  vfxClock.setPreferences({ preset: 'balanced', reduceFlashes: false, reduceShake: false });
  invalidateVfxRectCache();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('VFX Polish Plan — Phases 1 to 4 verification', () => {
  it('R1: ParticleEngine deduplicates IMPACT_BURST within 40px/520ms after COLOR_STRIKE on desktop', () => {
    const engine = new ParticleEngine();
    engine.setQuality('high');
    engine.setCompactCombat(false);

    engine.spawn({
      type: 'COLOR_STRIKE',
      color: 'RED',
      from: { x: 200, y: 500 },
      to: { x: 400, y: 300 },
      damage: 4,
    });
    // Same-spot follow-up IMPACT_BURST from DAMAGE_DEALT
    engine.spawn({
      type: 'IMPACT_BURST',
      at: { x: 410, y: 305 },
      element: 'fire',
      intensity: 'heavy',
    });

    // Zero redundant shockwave rings, only 6 accent sparks + 1 colorStrike
    expect(engine.getRingCount()).toBe(0);
    expect(engine.getActiveCount()).toBe(7);

    // Separate target > 40px away spawns normal ring + particles
    engine.spawn({
      type: 'IMPACT_BURST',
      at: { x: 600, y: 300 },
      element: 'frost',
      intensity: 'medium',
    });
    expect(engine.getRingCount()).toBe(1);
  });

  it('R4: AOE_WAVE with hasAtmosphere=true skips redundant 2D wave & ring while keeping light sparks', () => {
    const engine = new ParticleEngine();
    engine.setQuality('high');
    engine.setViewport(1280, 720);

    engine.spawn({
      type: 'AOE_WAVE',
      origin: { x: 640, y: 500 },
      side: 'ai',
      element: 'fire',
      hasAtmosphere: true,
    });

    expect(engine.getRingCount()).toBe(0);
    expect(engine.getActiveCount()).toBeLessThanOrEqual(12);
  });

  it('A1: vfxClock hit-stop & slow-mo share one deadline, restore cleanly, and respect minimal/reduced-motion', () => {
    vfxClock.triggerHitStop(70, 0.05, 1000);
    expect(vfxClock.getTimeScale(1020)).toBeCloseTo(0.05, 4);

    // Overlapping milder slow-mo extends deadline but never speeds up active hit-stop
    vfxClock.triggerSlowMo(200, 0.4, 1030);
    expect(vfxClock.getTimeScale(1050)).toBeCloseTo(0.05, 4);
    expect(vfxClock.getTimeScale(1240)).toBe(1);

    // Minimal preset disables hit-stop
    vfxClock.setPreferences({ preset: 'minimal' });
    vfxClock.triggerHitStop(70, 0.05, 2000);
    expect(vfxClock.getTimeScale(2010)).toBe(1);
  });

  it('A2: vfxClock trauma shake decays to exact rest (0,0) and respects reduceShake', () => {
    vfxClock.addBoardTrauma(0.5, 1000);
    expect(vfxClock.getTrauma()).toBeCloseTo(0.5, 4);

    const mid = vfxClock.sampleBoardShake(1030);
    expect(Math.hypot(mid.x, mid.y)).toBeGreaterThan(0);

    // Step forward past decay horizon -> strictly snaps to (0, 0)
    let settled = mid;
    for (let ts = 1060; ts <= 2000; ts += 30) {
      settled = vfxClock.sampleBoardShake(ts);
    }
    expect(settled).toEqual({ x: 0, y: 0 });
    expect(vfxClock.getTrauma()).toBe(0);

    // reduceShake prevents any trauma accumulation
    vfxClock.setPreferences({ reduceShake: true });
    vfxClock.addBoardTrauma(0.8, 3000);
    expect(vfxClock.getTrauma()).toBe(0);
    expect(vfxClock.sampleBoardShake(3020)).toEqual({ x: 0, y: 0 });
  });

  it('R5: vfxClock flash governor enforces WCAG 2.3.1 (<= 3 large flashes per 1000ms) & reduceFlashes', () => {
    expect(vfxClock.canEmitFlash(1000)).toBe(true);
    expect(vfxClock.canEmitFlash(1200)).toBe(true);
    expect(vfxClock.canEmitFlash(1400)).toBe(true);
    // 4th flash within 1000ms blocked
    expect(vfxClock.canEmitFlash(1600)).toBe(false);
    // Once first flash leaves the 1000ms window, allowed again
    expect(vfxClock.canEmitFlash(2050)).toBe(true);

    vfxClock.setPreferences({ reduceFlashes: true });
    expect(vfxClock.canEmitFlash(4000)).toBe(false);
  });

  it('R6: clearStatBadges protects only .board-creature-stats rectangles without clearing whole cards', () => {
    const card = document.createElement('div');
    card.dataset.targetKind = 'MINION';
    card.dataset.targetId = 'm1';
    const stat = document.createElement('div');
    stat.className = 'board-creature-stats';
    card.appendChild(stat);
    document.body.appendChild(card);

    vi.spyOn(stat, 'getBoundingClientRect').mockReturnValue({
      left: 120, top: 210, right: 168, bottom: 232, width: 48, height: 22,
    } as DOMRect);

    const clearRect = vi.fn();
    clearStatBadges(
      { clearRect } as unknown as CanvasRenderingContext2D,
      { left: 0, top: 0, width: 1280, height: 720 },
      500,
    );
    expect(clearRect).toHaveBeenCalledTimes(1);
    expect(clearRect).toHaveBeenCalledWith(118, 208, 52, 26);
  });

  it('A3: reactToHeroHit applies portrait recoil + crimson rim flash and respects reduceShake', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
    const hero = document.createElement('div');
    hero.dataset.targetKind = 'HERO';
    hero.dataset.targetId = 'ai';
    const animate = vi.fn().mockReturnValue({ cancel: vi.fn() });
    hero.animate = animate;
    document.body.appendChild(hero);

    reactToHeroHit({ kind: 'HERO', playerId: 'ai' }, 6);
    expect(animate).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          translate: '5px 2px',
          filter: expect.stringContaining('rgba(239, 68, 68'),
        }),
      ]),
      expect.objectContaining({ duration: 240 }),
    );

    vfxClock.setPreferences({ reduceShake: true });
    reactToHeroHit({ kind: 'HERO', playerId: 'ai' }, 6);
    expect(animate).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.objectContaining({ translate: '0px 0px' })]),
      expect.objectContaining({ duration: 240 }),
    );
  });

  it('A4/A5/A6: ParticleEngine handles MANA_SPEND, SPELL_ORIGIN, and LETHAL_CLIMAX cleanly', () => {
    const engine = new ParticleEngine();
    engine.setViewport(1280, 720);
    engine.setQuality('high');

    engine.spawn({
      type: 'MANA_SPEND',
      from: { x: 800, y: 650 },
      to: { x: 640, y: 450 },
      color: 'RED',
    });
    expect(engine.getActiveCount()).toBeGreaterThanOrEqual(4);

    engine.clear();
    engine.spawn({ type: 'SPELL_ORIGIN', at: { x: 640, y: 620 }, element: 'arcane' });
    expect(engine.getRingCount()).toBe(1);
    expect(engine.getActiveCount()).toBeGreaterThanOrEqual(5);

    engine.clear();
    engine.spawn({ type: 'LETHAL_CLIMAX', at: { x: 640, y: 120 }, winner: 'PLAYER_WIN' });
    expect(engine.getRingCount()).toBe(2);
    expect(engine.getActiveCount()).toBeGreaterThan(20);
  });

  it('A7: useGameStore.updateSettings persists & syncs vfxPreset, reduceFlashes, and reduceShake to vfxClock', () => {
    const prev = useGameStore.getState().settings;
    useGameStore.getState().updateSettings({
      vfxPreset: 'cinematic',
      reduceFlashes: true,
      reduceShake: true,
    });
    expect(useGameStore.getState().settings.vfxPreset).toBe('cinematic');
    expect(vfxClock.getPreferences()).toEqual({
      preset: 'cinematic',
      reduceFlashes: true,
      reduceShake: true,
    });
    // Restore original settings
    useGameStore.getState().updateSettings({
      vfxPreset: prev.vfxPreset,
      reduceFlashes: prev.reduceFlashes,
      reduceShake: prev.reduceShake,
    });
  });

  it('Legacy 2D fallback keeps general combat VFX active while handing polished 3D Status + RED fire to 3D pipelines', () => {
    expect(ENABLE_LEGACY_3D_COMBAT_VFX).toBe(false);
    expect(ENABLE_3D_COMBAT_EMBLEMS).toBe(false);

    const engine = new ParticleEngine();
    engine.setViewport(1280, 720);
    engine.setQuality('high');
    engine.setHybrid3d(false);
    engine.setPolished3dStatus(true);

    // Non-polished 2D combat effects still spawn at full legacy strength
    engine.spawn({
      type: 'PROJECTILE',
      from: { x: 300, y: 500 },
      to: { x: 700, y: 260 },
      element: 'frost',
    });
    engine.spawn({ type: 'BUFF_RING', at: { x: 500, y: 400 }, element: 'gold' });
    engine.spawn({ type: 'STATUS_PROC', at: { x: 500, y: 300 }, status: 'poison' });
    expect(engine.getActiveCount()).toBeGreaterThan(10);

    // Polished 3D pipelines (Freeze/Wet/Burn + RED fire spells) do not duplicate 2D particles/waves
    engine.clear();
    engine.spawn({
      type: 'PROJECTILE',
      from: { x: 300, y: 500 },
      to: { x: 700, y: 260 },
      element: 'fire',
    });
    engine.spawn({ type: 'AOE_WAVE', origin: { x: 640, y: 500 }, side: 'ai', element: 'fire' });
    engine.spawn({ type: 'STATUS_PROC', at: { x: 500, y: 300 }, status: 'burn' });
    engine.spawn({ type: 'STATUS_PROC', at: { x: 500, y: 300 }, status: 'freeze' });
    engine.spawn({ type: 'STATUS_PROC', at: { x: 500, y: 300 }, status: 'wet' });
    expect(engine.getActiveCount()).toBe(0);
    expect(engine.getRingCount()).toBe(0);

    // Full-board 3D status AoEs & combustion emit at most the subtle WCAG flash (no 2D waves/rings)
    engine.spawn({ type: 'BLIZZARD_FREEZE', side: 'ai' });
    engine.spawn({ type: 'DELUGE_WET', side: 'ai' });
    engine.spawn({ type: 'INFERNO_BURN', side: 'ai' });
    engine.spawn({ type: 'BURN_COMBUSTION', at: { x: 500, y: 300 } });
    expect(engine.getRingCount()).toBe(0);
    expect(engine.getActiveCount()).toBeLessThanOrEqual(1);
  });
});
