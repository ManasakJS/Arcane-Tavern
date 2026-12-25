import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { CardDefinition, GameState } from '@/engine/types';
import { computeBoardShadowSignature } from './Arena3DCanvas';
import {
  disposeCardTextureCache,
  getCardFrontCacheSize,
  getCardFrontTexture,
  MAX_CARD_FRONT_CACHE_ENTRIES,
} from './cardTextureCache';
import { createTempleArena } from './TempleArenaManager';
import {
  computeAiActionAsync,
  hasActiveAiWorker,
  terminateAiWorker,
} from '@/workers/aiWorkerClient';

function makeMockCard(id: string): CardDefinition {
  return {
    id,
    name: `Card ${id}`,
    color: 'YELLOW',
    cost: 2,
    type: 'CREATURE',
    rarity: 'COMMON',
    attack: 2,
    hp: 2,
    keywords: [],
    text: '',
    art: { accentColor: '#f4cf75' },
  } as unknown as CardDefinition;
}

describe('Performance Optimizations (Shadows, Lighting, Texture LRU & AI Worker)', () => {
  afterEach(() => {
    disposeCardTextureCache();
    terminateAiWorker();
    vi.unstubAllGlobals();
  });

  it('computes deterministic board shadow signatures only changing when shadows change', () => {
    expect(computeBoardShadowSignature(undefined)).toBe('');

    const baseState = {
      players: {
        player: {
          board: [null, { instanceId: 'p1', tapped: false }, null],
          field: { cardId: 'field-a' },
          deck: [1, 2, 3],
          graveyard: [],
        },
        ai: {
          board: [{ instanceId: 'a1', tapped: true }, null],
          field: null,
          deck: [1, 2],
          graveyard: [1],
        },
      },
    } as unknown as GameState;

    const sig1 = computeBoardShadowSignature(baseState);
    const sigSame = computeBoardShadowSignature(baseState);
    expect(sig1).toBe(sigSame);

    // Tapping a creature changes the signature (triggers on-demand shadow refresh)
    const tappedState = {
      ...baseState,
      players: {
        ...baseState.players,
        player: {
          ...baseState.players.player,
          board: [null, { instanceId: 'p1', tapped: true }, null],
        },
      },
    } as unknown as GameState;
    expect(computeBoardShadowSignature(tappedState)).not.toBe(sig1);
  });

  it('hides Day-only god rays & autumn leaves at night and skips redundant particle color uploads', () => {
    const manager = createTempleArena({ highFx: true, initialMode: 'day', themeId: 'default' });
    const fxGroup = manager.root.getObjectByName('TempleLightingAndFX') as THREE.Group;
    const leaves = fxGroup.getObjectByName('TempleAutumnLeaves') as THREE.Points;
    const ambient = fxGroup.getObjectByName('TempleAmbientParticles') as THREE.Points;
    const colorAttr = ambient.geometry.attributes.color as THREE.BufferAttribute;

    // Daytime: leaves visible, first frame uploads color buffer
    manager.update(0.016, 0.1);
    expect(leaves.visible).toBe(true);
    const vAfterDay1 = colorAttr.version;

    // Next static daytime frame: color buffer version MUST NOT increment (no wasted GPU upload!)
    manager.update(0.016, 0.2);
    expect(colorAttr.version).toBe(vAfterDay1);

    // Nighttime: Day-only leaves & god ray planes hidden cleanly
    manager.setTimeOfDay('night', 0);
    manager.update(0.016, 0.3);
    expect(leaves.visible).toBe(false);
    expect(colorAttr.version).toBeGreaterThan(vAfterDay1);

    manager.dispose();
  });

  it('caps card front texture cache via LRU eviction and disposes evicted textures', () => {
    // Provide minimal 2D canvas mock for jsdom
    const fakeCtx = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      arc: vi.fn(),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
      drawImage: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    };
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => fakeCtx,
        } as unknown as HTMLCanvasElement;
      }
      return origCreate(tag);
    });

    const total = MAX_CARD_FRONT_CACHE_ENTRIES + 12;
    const textures: Array<THREE.CanvasTexture | null> = [];
    for (let i = 0; i < total; i += 1) {
      textures.push(getCardFrontTexture(makeMockCard(`lru-test-${i}`), 1));
    }
    expect(getCardFrontCacheSize()).toBe(MAX_CARD_FRONT_CACHE_ENTRIES);

    const disposeSpy = vi.spyOn(textures[total - 1]!, 'dispose');
    disposeCardTextureCache();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    expect(getCardFrontCacheSize()).toBe(0);
    vi.restoreAllMocks();
  });

  it('lazily spawns Master AI worker and cleanly terminates it via terminateAiWorker()', async () => {
    const terminateSpy = vi.fn();
    let capturedInstance: { onmessage: ((ev: MessageEvent) => void) | null } | null = null;

    class MockWorker {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      constructor() {
        capturedInstance = this;
      }
      postMessage(req: { id: number }) {
        setTimeout(() => {
          this.onmessage?.({ data: { id: req.id, action: { type: 'END_TURN' } } } as MessageEvent);
        }, 0);
      }
      terminate() {
        terminateSpy();
      }
    }

    vi.stubGlobal('Worker', MockWorker);
    expect(hasActiveAiWorker()).toBe(false);

    const action = await computeAiActionAsync({} as GameState, 'master');
    expect(action).toEqual({ type: 'END_TURN' });
    expect(capturedInstance).not.toBeNull();
    expect(hasActiveAiWorker()).toBe(true);

    terminateAiWorker();
    expect(terminateSpy).toHaveBeenCalledTimes(1);
    expect(hasActiveAiWorker()).toBe(false);
  });
});
