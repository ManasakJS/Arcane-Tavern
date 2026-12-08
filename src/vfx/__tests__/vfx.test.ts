import { createElement } from 'react';
import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VfxCanvas } from '@/components/VfxCanvas';
import {
  getAttackVector,
  getBoardSideCenter,
  getHeroPowerCenter,
  getTargetCenter,
  ParticleEngine,
  resolveCardVfxElement,
  vfxBus,
  type VfxCommand,
} from '@/vfx';

describe('VFX Bus, Element Mapping, DOM Coords, ParticleEngine & VfxCanvas', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('vfxBus supports subscribe, emit, and unsubscribe cleanly', () => {
    // Arrange
    const received: VfxCommand[] = [];
    const unsubscribe = vfxBus.subscribe((cmd) => {
      received.push(cmd);
    });
    const burst: VfxCommand = {
      type: 'IMPACT_BURST',
      at: { x: 100, y: 200 },
      element: 'fire',
      intensity: 'medium',
    };

    // Act
    vfxBus.emit(burst);
    unsubscribe();
    vfxBus.emit({ type: 'CLEAR_ALL' });

    // Assert
    expect(received).toEqual([burst]);
  });

  it('resolveCardVfxElement maps elemental cards accurately and falls back cleanly', () => {
    // Fire
    expect(resolveCardVfxElement('fireball')).toBe('fire');
    expect(resolveCardVfxElement('flame_wave')).toBe('fire');
    expect(resolveCardVfxElement('inferno_dragon')).toBe('fire');

    // Lightning
    expect(resolveCardVfxElement('storm_lancer')).toBe('lightning');
    expect(resolveCardVfxElement('arcane_spark')).toBe('lightning');
    expect(resolveCardVfxElement('arcane_tempest')).toBe('lightning');

    // Frost
    expect(resolveCardVfxElement('frost_bolt')).toBe('frost');

    // Holy
    expect(resolveCardVfxElement('holy_restoration')).toBe('holy');
    expect(resolveCardVfxElement('sun_guardian')).toBe('holy');

    // Nature
    expect(resolveCardVfxElement('pack_leader')).toBe('nature');

    // Gold
    expect(resolveCardVfxElement('war_banner')).toBe('gold');
    expect(resolveCardVfxElement('the_coin')).toBe('gold');
    expect(resolveCardVfxElement('iron_colossus')).toBe('gold');

    // Stage 2 Class Signatures & Legendaries
    expect(resolveCardVfxElement('pyro_apprentice')).toBe('fire');
    expect(resolveCardVfxElement('archmage_solaris')).toBe('fire');
    expect(resolveCardVfxElement('warlord_strike')).toBe('iron');
    expect(resolveCardVfxElement('iron_bulwark')).toBe('iron');
    expect(resolveCardVfxElement('shield_maiden')).toBe('iron');
    expect(resolveCardVfxElement('radiant_cleric')).toBe('holy');
    expect(resolveCardVfxElement('divine_blessing')).toBe('holy');
    expect(resolveCardVfxElement('seraphina_dawn')).toBe('holy');

    // Fallbacks
    expect(resolveCardVfxElement('obsidian_titan')).toBe('shadow');
    expect(resolveCardVfxElement('nonexistent_card')).toBe('arcane');
    expect(resolveCardVfxElement(undefined)).toBe('arcane');
  });

  it('domCoords returns null when DOM elements are absent and computes exact centers & attack vector when present', () => {
    // Arrange & Assert 1: Missing DOM nodes
    expect(getTargetCenter({ kind: 'HERO', playerId: 'ai' })).toBeNull();
    expect(getTargetCenter({ kind: 'MINION', instanceId: 'm_1' })).toBeNull();
    expect(getHeroPowerCenter('player')).toBeNull();
    expect(getBoardSideCenter('ai')).toBeNull();
    expect(getAttackVector('m_1', { kind: 'HERO', playerId: 'ai' })).toBeNull();

    // Arrange 2: Mount matching DOM nodes with mocked getBoundingClientRect
    const attackerEl = document.createElement('div');
    attackerEl.setAttribute('data-target-kind', 'MINION');
    attackerEl.setAttribute('data-target-id', 'att_1');
    vi.spyOn(attackerEl, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 400,
      width: 80,
      height: 100,
      right: 180,
      bottom: 500,
      x: 100,
      y: 400,
      toJSON: () => ({}),
    });

    const heroEl = document.createElement('div');
    heroEl.setAttribute('data-target-kind', 'HERO');
    heroEl.setAttribute('data-target-id', 'ai');
    vi.spyOn(heroEl, 'getBoundingClientRect').mockReturnValue({
      left: 500,
      top: 40,
      width: 120,
      height: 80,
      right: 620,
      bottom: 120,
      x: 500,
      y: 40,
      toJSON: () => ({}),
    });

    const hpEl = document.createElement('button');
    hpEl.setAttribute('data-hero-power-owner', 'player');
    vi.spyOn(hpEl, 'getBoundingClientRect').mockReturnValue({
      left: 700,
      top: 600,
      width: 60,
      height: 60,
      right: 760,
      bottom: 660,
      x: 700,
      y: 600,
      toJSON: () => ({}),
    });

    const boardEl = document.createElement('div');
    boardEl.setAttribute('data-board-side', 'ai');
    vi.spyOn(boardEl, 'getBoundingClientRect').mockReturnValue({
      left: 200,
      top: 150,
      width: 800,
      height: 120,
      right: 1000,
      bottom: 270,
      x: 200,
      y: 150,
      toJSON: () => ({}),
    });

    document.body.append(attackerEl, heroEl, hpEl, boardEl);

    // Act & Assert 2
    expect(getTargetCenter({ kind: 'MINION', instanceId: 'att_1' })).toEqual({ x: 140, y: 450 });
    expect(getTargetCenter({ kind: 'HERO', playerId: 'ai' })).toEqual({ x: 560, y: 80 });
    expect(getHeroPowerCenter('player')).toEqual({ x: 730, y: 630 });
    expect(getBoardSideCenter('ai')).toEqual({ x: 600, y: 210 });
    expect(getAttackVector('att_1', { kind: 'HERO', playerId: 'ai' })).toEqual({
      dx: 420,
      dy: -370,
    });
  });

  it('ParticleEngine spawns all VfxCommand types, steps & expires cleanly, scales by quality, enforces cap, and clears on CLEAR_ALL', () => {
    // Arrange
    const engine = new ParticleEngine();
    engine.setViewport(1280, 800);
    engine.setQuality('high');

    const commands: VfxCommand[] = [
      { type: 'PROJECTILE', from: { x: 100, y: 600 }, to: { x: 600, y: 120 }, element: 'fire' },
      { type: 'LIGHTNING_BOLT', from: { x: 300, y: 600 }, to: { x: 600, y: 120 }, branches: 3 },
      { type: 'IMPACT_BURST', at: { x: 600, y: 120 }, element: 'frost', intensity: 'heavy' },
      { type: 'SLASH_ARC', at: { x: 600, y: 240 }, angleRad: 0.7, element: 'iron' },
      { type: 'AOE_WAVE', origin: { x: 640, y: 400 }, side: 'ai', element: 'arcane' },
      { type: 'HEAL_MOTES', at: { x: 640, y: 680 }, count: 14 },
      { type: 'BUFF_RING', at: { x: 400, y: 450 }, element: 'gold' },
      { type: 'DEATH_SHATTER', at: { x: 500, y: 250 }, element: 'shadow' },
      { type: 'CARD_BURN', at: { x: 900, y: 700 } },
      { type: 'DRAG_TRAIL', at: { x: 420, y: 510 }, vx: 12, vy: -40, element: 'nature' },
    ];

    // Act 1: Spawn every command on high quality
    for (const cmd of commands) {
      engine.spawn(cmd);
    }
    const highActive = engine.getActiveCount();
    expect(highActive).toBeGreaterThan(100);

    // Step through enough time to expire all combat VFX (while switching to low first so ambient embers don't spawn)
    engine.setQuality('low');
    for (let i = 0; i < 60; i++) {
      engine.step(0.05, i * 50);
    }
    expect(engine.getActiveCount()).toBe(0);

    // Act 2: Compare high vs low particle counts for heavy IMPACT_BURST
    const highEngine = new ParticleEngine();
    highEngine.setQuality('high');
    highEngine.spawn({
      type: 'IMPACT_BURST',
      at: { x: 300, y: 300 },
      element: 'fire',
      intensity: 'heavy',
    });

    const lowEngine = new ParticleEngine();
    lowEngine.setQuality('low');
    lowEngine.spawn({
      type: 'IMPACT_BURST',
      at: { x: 300, y: 300 },
      element: 'fire',
      intensity: 'heavy',
    });

    expect(lowEngine.getActiveCount()).toBeLessThan(highEngine.getActiveCount());

    // Act 3: Enforce particle cap under massive burst spam (MAX_PARTICLES = 600 + small ring count)
    const capEngine = new ParticleEngine();
    capEngine.setQuality('high');
    for (let i = 0; i < 50; i++) {
      capEngine.spawn({
        type: 'IMPACT_BURST',
        at: { x: 500, y: 300 },
        element: 'fire',
        intensity: 'heavy',
      });
    }
    // 50 bursts * 2 rings = 100 rings + at most 600 particles <= 700
    expect(capEngine.getActiveCount()).toBeLessThanOrEqual(700);

    // Act 4: CLEAR_ALL resets active count to 0
    capEngine.spawn({ type: 'CLEAR_ALL' });
    expect(capEngine.getActiveCount()).toBe(0);
  });

  it('VfxCanvas mounts and unmounts cleanly in jsdom without 2D canvas context errors', () => {
    // Arrange & Act
    const { container, unmount } = render(createElement(VfxCanvas));
    const canvas = container.querySelector('canvas');

    // Assert
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');

    // Emit while mounted -> must not throw
    vfxBus.emit({ type: 'CARD_BURN', at: { x: 100, y: 100 } });

    expect(() => unmount()).not.toThrow();
  });
});
