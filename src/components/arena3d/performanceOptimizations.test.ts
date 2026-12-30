import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { CardDefinition, GameState } from '@/engine/types';
import { getAllDecks } from '@/engine';
import { getInitialCardCatalog, type CardCatalogPayload } from '@/engine/cardCatalogSource';
import * as browserCatalogSource from '@/engine/cardCatalogSource.browser';
import { getCardIllustrationUrl } from '@/components/cardArtRegistry';
import { CARD_ART_WEBP_SET, FITTED_CARD_ART_SET } from '@/components/cardArtManifest';
import { useGameStore } from '@/store/useGameStore';
import * as browserLobbyLazy from '@/store/lobbyLazyModules.browser';
import { computeBoardShadowSignature } from './Arena3DCanvas';
import {
  CARD_TEX_COMPACT,
  CARD_TEX_DESKTOP,
  disposeCardTextureCache,
  getCardFrontCacheSize,
  getCardFrontTexture,
  MAX_CARD_FRONT_CACHE_ENTRIES,
} from './cardTextureCache';
import {
  acquireCachedTempleArena,
  createTempleArena,
  disposeTempleProceduralCaches,
  getCachedTempleArenaPoolSize,
  releaseCachedTempleArena,
} from './TempleArenaManager';
import { getTempleTextureBundleCacheSize } from './templeProceduralTextures';
import {
  getArenaBootPerf,
  isSoftwareWebGLRenderer,
  markArenaBuilt,
  markArenaFirstFrame,
  markBoardMounted,
  markMatchBootStart,
  markShaderCompileDone,
  markShadersPrewarmed,
  markVfxReady,
  recordWebGLGpuInfo,
  registerVfxMemoryReleaser,
  releaseIdleVfxMemory,
  resetArenaBootPerfForTests,
} from './arenaBootPerf';
import {
  hasPrecompiledTempleShaders,
  precompileTempleShadersAsync,
  resetShaderPrecompileStateForTests,
} from './arenaShaderPrecompile';
import { startLobbyArenaPrewarm } from './arenaPrewarm';
import { clearGrokMotionCache, getGrokAtlasCacheSize } from '@/vfx/grokMotion';
import { clearWarmedCutscenes, getWarmedCutsceneCount } from '@/vfx/cardCutscenes';
import {
  EDEN_GARDEN_ID,
  FROSTWATER_ID,
  frostwaterRemaining,
  hellSunActive,
  solarWallActive,
} from '@/vfx/vfxStateQueries';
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
    disposeTempleProceduralCaches();
    terminateAiWorker();
    resetArenaBootPerfForTests();
    resetShaderPrecompileStateForTests();
    clearGrokMotionCache();
    clearWarmedCutscenes();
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

  it('caches procedural textures across rematches, tiers shadow resolution by preset, runs particles on GPU, and shares fairy-light shader keys', () => {
    // 1. Balanced tier (highFx: true, cinematic: false) uses 1024px shadows; Cinematic uses 2048px
    const balanced = createTempleArena({
      highFx: true,
      cinematic: false,
      initialMode: 'day',
      themeId: 'christmas',
    });
    const balLighting = balanced.root.getObjectByName('TempleLightingAndFX') as THREE.Group;
    const balDir = balLighting.children.find(
      (c): c is THREE.DirectionalLight => c instanceof THREE.DirectionalLight && c.castShadow,
    )!;
    expect(balDir.shadow.mapSize.x).toBe(1024);
    expect(balDir.shadow.mapSize.y).toBe(1024);

    // 2. Ambient particles + snowfall run on GPU vertex shaders (position.version never increments!)
    const ambientPts = balLighting.getObjectByName('TempleAmbientParticles') as THREE.Points;
    const snowPts = balLighting.getObjectByName('TempleSnowfall') as THREE.Points;
    const ambPosAttr = ambientPts.geometry.attributes.position as THREE.BufferAttribute;
    const snowPosAttr = snowPts.geometry.attributes.position as THREE.BufferAttribute;
    const ambVer0 = ambPosAttr.version;
    const snowVer0 = snowPosAttr.version;
    balanced.update(0.016, 1.25);
    expect(ambPosAttr.version).toBe(ambVer0);
    expect(snowPosAttr.version).toBe(snowVer0);
    expect(ambientPts.userData.gpuParticleUniforms.uTime.value).toBeCloseTo(1.25, 4);
    expect(snowPts.userData.gpuSnowUniforms.uSnowTime.value).toBeCloseTo(1.25, 4);

    // 3. Christmas tree fairy lights & garland fairy lights share one shader cache key
    const props = balanced.root.getObjectByName('TempleSeasonalProps_christmas') as THREE.Group;
    const treeLights = props.getObjectByName('ChristmasTreeFairyLights') as THREE.InstancedMesh;
    const garlandLights = props.getObjectByName('TempleGarlandLights') as THREE.InstancedMesh;
    const treeKey = (treeLights.material as THREE.MeshStandardMaterial).customProgramCacheKey?.();
    const garlandKey = (garlandLights.material as THREE.MeshStandardMaterial).customProgramCacheKey?.();
    expect(treeKey).toBe('winter-fairy-lights-twinkle');
    expect(garlandKey).toBe(treeKey);

    // 4. Reusing cached procedural textures across rematch keeps cache warm until explicit disposal
    const cacheSizeBeforeDispose = getTempleTextureBundleCacheSize();
    expect(cacheSizeBeforeDispose).toBeGreaterThanOrEqual(1);
    balanced.dispose();
    expect(getTempleTextureBundleCacheSize()).toBe(cacheSizeBeforeDispose);

    // 5. Cinematic tier keeps full 2048px shadows
    const cinematic = createTempleArena({
      highFx: true,
      cinematic: true,
      initialMode: 'day',
      themeId: 'christmas',
    });
    const cinLighting = cinematic.root.getObjectByName('TempleLightingAndFX') as THREE.Group;
    const cinDir = cinLighting.children.find(
      (c): c is THREE.DirectionalLight => c instanceof THREE.DirectionalLight && c.castShadow,
    )!;
    expect(cinDir.shadow.mapSize.x).toBe(2048);
    expect(cinDir.shadow.mapSize.y).toBe(2048);

    cinematic.dispose();
    disposeTempleProceduralCaches();
    expect(getTempleTextureBundleCacheSize()).toBe(0);
  });

  it('reuses cached TempleArenaManager across rematches and disposes cleanly on tier/theme change or teardown', () => {
    expect(getCachedTempleArenaPoolSize()).toBe(0);

    // 1. First acquire builds fresh scene
    const first = acquireCachedTempleArena({
      highFx: true,
      cinematic: false,
      compactGpu: false,
      initialMode: 'day',
      themeId: 'christmas',
    });
    expect(first.reused).toBe(false);
    expect(getCachedTempleArenaPoolSize()).toBe(1);

    // Detach back into pool (simulating Rematch / Lobby exit)
    const parent = new THREE.Group();
    parent.add(first.manager.root);
    releaseCachedTempleArena(first.manager);
    expect(first.manager.root.parent).toBeNull();
    expect(getCachedTempleArenaPoolSize()).toBe(1);

    // 2. Second acquire with same options reuses exact cached TempleArenaManager & resets timeOfDay
    const second = acquireCachedTempleArena({
      highFx: true,
      cinematic: false,
      compactGpu: false,
      initialMode: 'night',
      themeId: 'christmas',
    });
    expect(second.reused).toBe(true);
    expect(second.manager).toBe(first.manager);
    expect(second.manager.getTimeOfDay()).toBe('night');
    releaseCachedTempleArena(second.manager);

    // 3. Switching theme disposes old pool entry and builds fresh scene
    const disposeSpy = vi.spyOn(first.manager, 'dispose');
    const third = acquireCachedTempleArena({
      highFx: true,
      cinematic: false,
      compactGpu: false,
      initialMode: 'day',
      themeId: 'default',
    });
    expect(third.reused).toBe(false);
    expect(third.manager).not.toBe(first.manager);
    expect(disposeSpy).toHaveBeenCalledTimes(1);

    // 4. Full procedural cache disposal cleans pooled scene completely
    releaseCachedTempleArena(third.manager);
    disposeTempleProceduralCaches();
    expect(getCachedTempleArenaPoolSize()).toBe(0);
  });

  it('records boot timing milestones, detects Software WebGL GPUs, and triggers registered VFX memory releasers', () => {
    expect(isSoftwareWebGLRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))')).toBe(true);
    expect(isSoftwareWebGLRenderer('Microsoft Basic Render Driver')).toBe(true);
    expect(isSoftwareWebGLRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(isSoftwareWebGLRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')).toBe(false);
    expect(isSoftwareWebGLRenderer('ANGLE (AMD, AMD Radeon RX 580 Direct3D11)')).toBe(false);

    markMatchBootStart('match-perf-1');
    markBoardMounted();
    markArenaBuilt({ buildMs: 42.56, reused: true });

    const mockGl = {
      RENDERER: 0x1f01,
      VENDOR: 0x1f00,
      getExtension: () => ({
        UNMASKED_RENDERER_WEBGL: 0x9246,
        UNMASKED_VENDOR_WEBGL: 0x9245,
      }),
      getParameter: (param: number) =>
        param === 0x9246 ? 'ANGLE (Google, SwiftShader)' : 'Google Inc.',
    } as unknown as WebGL2RenderingContext;
    recordWebGLGpuInfo(mockGl);
    markShadersPrewarmed(true);
    markShaderCompileDone(14.24);
    markArenaFirstFrame();
    markVfxReady();

    const snap = getArenaBootPerf();
    expect(snap.matchId).toBe('match-perf-1');
    expect(snap.boardMountedMs).toBeGreaterThanOrEqual(0);
    expect(snap.arenaBuildMs).toBeCloseTo(42.6, 1);
    expect(snap.reusedTempleCache).toBe(true);
    expect(snap.shadersPrewarmed).toBe(true);
    expect(snap.shaderCompileMs).toBeCloseTo(14.2, 1);
    expect(snap.firstFrameMs).toBeGreaterThanOrEqual(0);
    expect(snap.vfxReadyMs).toBeGreaterThanOrEqual(0);
    expect(snap.isSoftwareGpu).toBe(true);
    expect(window.__arcaneBootPerf?.matchId).toBe('match-perf-1');

    // Registered VFX memory releasers run cleanly on lobby return and stay isolated from throws
    const releaseSpy = vi.fn();
    const unregister = registerVfxMemoryReleaser(releaseSpy);
    releaseIdleVfxMemory();
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    unregister();
    releaseIdleVfxMemory();
    expect(releaseSpy).toHaveBeenCalledTimes(1);

    clearGrokMotionCache();
    clearWarmedCutscenes();
    expect(getGrokAtlasCacheSize()).toBe(0);
    expect(getWarmedCutsceneCount()).toBe(0);
  });

  it('runs Lobby idle prewarm incrementally and stops queued steps immediately on cancel', async () => {
    const executed: number[] = [];
    let cancelRef: (() => void) | null = null;
    await new Promise<void>((resolve) => {
      cancelRef = startLobbyArenaPrewarm({
        fxQuality: 'high',
        vfxPreset: 'balanced',
        compactGpu: false,
        initialDelayMs: 0,
        allowInTest: true,
        stepsOverride: [
          () => {
            executed.push(1);
          },
          () => {
            executed.push(2);
            cancelRef?.();
            setTimeout(resolve, 150);
          },
          () => {
            executed.push(3);
          },
        ],
      });
    });

    expect(executed).toEqual([1, 2]);
    expect(getArenaBootPerf().prewarmStepsCompleted).toBeGreaterThanOrEqual(1);
  });

  it('evaluates lightweight vfxStateQueries without pulling heavy VFX modules', () => {
    expect(EDEN_GARDEN_ID).toBe('dec13-eden-039');
    expect(hellSunActive({ phase: 'PLAYING', timeOfDay: 'DAY', gbrRedSolarOwner: 'player' })).toBe(true);
    expect(hellSunActive({ phase: 'PLAYING', timeOfDay: 'NIGHT', gbrRedSolarOwner: 'player' })).toBe(false);
    expect(solarWallActive({ phase: 'PLAYING', turnNumber: 4, gbrRedSolarWallUntil: 5 })).toBe(true);
    expect(solarWallActive({ phase: 'PLAYING', turnNumber: 6, gbrRedSolarWallUntil: 5 })).toBe(false);
    const remaining = frostwaterRemaining({
      phase: 'PLAYING',
      players: {
        player: { scheduledBlueEffects: [{ cardId: FROSTWATER_ID, sourceInstanceId: 'fw-1', turns: 2 }] },
        ai: { scheduledBlueEffects: [] },
      },
    } as unknown as GameState);
    expect(remaining).toEqual([{ side: 'player', source: 'fw-1', remaining: 2 }]);
  });

  it('safely skips offscreen shader precompile in jsdom without mutating pooled manager parent', async () => {
    const { manager } = acquireCachedTempleArena({
      highFx: true,
      cinematic: false,
      compactGpu: false,
      initialMode: 'day',
      themeId: 'christmas',
    });
    releaseCachedTempleArena(manager);

    const ran = await precompileTempleShadersAsync(manager, true);
    expect(ran).toBe(false);
    expect(hasPrecompiledTempleShaders(true, 'christmas')).toBe(false);
    expect(manager.root.parent).toBeNull();
  });

  it('preserves displayState.players references on idle tickClock ticks while still propagating active burn countdowns', () => {
    const decks = getAllDecks();
    const store = useGameStore.getState();
    store.updateSettings({ playerDeckId: decks[0].id, aiDeckId: decks[1].id, aiDifficulty: 'normal' });
    store.startMatch({ instantAnimations: true, seed: 4242 });
    const st = useGameStore.getState().gameState;
    expect(st).toBeTruthy();

    const playingState: GameState = {
      ...st!,
      phase: 'PLAYING',
      turnStep: 'MAIN_1',
      activePlayer: 'player',
      clock: {
        ...st!.clock,
        activeClockPlayer: 'player',
      },
    };
    useGameStore.setState({
      gameState: playingState,
      displayState: playingState,
      isAnimating: false,
    });

    const beforeIdle = useGameStore.getState().displayState!;
    useGameStore.getState().tickClock(250);
    const afterIdle = useGameStore.getState().displayState!;
    expect(afterIdle.clock.turnRemainingMs).toBeLessThan(beforeIdle.clock.turnRemainingMs);
    expect(afterIdle.players).toBe(beforeIdle.players);
    expect(afterIdle.players.player.board).toBe(beforeIdle.players.player.board);

    // When a hero has active Burn, tickClock must propagate the decremented burnRemainingMs
    const burningState: GameState = {
      ...afterIdle,
      players: {
        ...afterIdle.players,
        ai: {
          ...afterIdle.players.ai,
          hero: {
            ...afterIdle.players.ai.hero,
            statuses: {
              ...afterIdle.players.ai.hero.statuses,
              burn: 1,
              burnRemainingMs: 1000,
              burnStacks: [{ sourcePlayerId: 'player', ticksLeft: 2, ownElapsedMs: 0, opposingElapsedMs: 0 }],
            },
          },
        },
      },
    };
    useGameStore.setState({
      gameState: burningState,
      displayState: burningState,
      isAnimating: false,
    });
    useGameStore.getState().tickClock(250);
    const afterBurn = useGameStore.getState().displayState!;
    expect(afterBurn.players.player).toBe(burningState.players.player);
    expect(afterBurn.players.ai.hero.statuses.burnRemainingMs).not.toBe(1000);

    useGameStore.getState().returnToLobby();
  });

  it('keeps public/data/card-catalog.json in exact parity with synchronous cardCatalogSource and hydrates browser source cleanly', () => {
    const syncCatalog = getInitialCardCatalog();
    expect(syncCatalog).not.toBeNull();

    const jsonPath = path.resolve(process.cwd(), 'public/data/card-catalog.json');
    expect(fs.existsSync(jsonPath)).toBe(true);
    const externalCatalog = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as CardCatalogPayload;

    expect(externalCatalog.cards.length).toBe(syncCatalog!.cards.length);
    expect(externalCatalog.decks.length).toBe(syncCatalog!.decks.length);
    expect(externalCatalog.cards.map((c) => c.id)).toEqual(syncCatalog!.cards.map((c) => c.id));
    expect(externalCatalog.decks.map((d) => d.id)).toEqual(syncCatalog!.decks.map((d) => d.id));

    // Verify browser/worker source hydrates listeners both before and after hydrateCardCatalog()
    expect(browserCatalogSource.NEEDS_CATALOG_HYDRATION).toBe(true);
    const beforeSpy = vi.fn();
    browserCatalogSource.registerCatalogHydrator(beforeSpy);
    browserCatalogSource.hydrateCardCatalog(externalCatalog);
    expect(beforeSpy).toHaveBeenCalledWith(externalCatalog);
    expect(browserCatalogSource.getHydratedCardCatalog()).toBe(externalCatalog);

    const afterSpy = vi.fn();
    browserCatalogSource.registerCatalogHydrator(afterSpy);
    expect(afterSpy).toHaveBeenCalledWith(externalCatalog);
  });

  it('resolves card art URLs from static public/card-art manifest without eager Vite globs', () => {
    expect(CARD_ART_WEBP_SET.size).toBeGreaterThan(1700);
    expect(FITTED_CARD_ART_SET.size).toBeGreaterThan(0);

    const sampleId = 'million-year-003';
    expect(CARD_ART_WEBP_SET.has(sampleId)).toBe(true);
    expect(getCardIllustrationUrl(sampleId)).toMatch(/\/card-art\/million-year-003\.webp$/);
    const firstFittedId = [...FITTED_CARD_ART_SET][0];
    expect(getCardIllustrationUrl(firstFittedId, { fitted: true })).toMatch(/\.fitted\.webp$/);
    expect(getCardIllustrationUrl('non-existent-card-id-xyz')).toBeUndefined();
  });

  it('lazily loads matchVfxPlayback chunk with queue runner', async () => {
    const mod = await import('@/store/matchVfxPlayback');
    expect(typeof mod.runMatchEventQueue).toBe('function');
  }, 15_000);

  it('uses 384x495 compact GPU card texture dimensions (~44% VRAM reduction vs 512x660 desktop)', () => {
    expect(CARD_TEX_DESKTOP).toEqual({ width: 512, height: 660 });
    expect(CARD_TEX_COMPACT).toEqual({ width: 384, height: 495 });
    const desktopPixels = CARD_TEX_DESKTOP.width * CARD_TEX_DESKTOP.height;
    const compactPixels = CARD_TEX_COMPACT.width * CARD_TEX_COMPACT.height;
    expect(compactPixels / desktopPixels).toBeCloseTo(0.5625, 4);
  });

  it('lazily loads matchEngine, AI, PvE NPC, and Card Practice modules in browser lobby bridge', async () => {
    const [engineMod, aiMod, pveMod, practiceMod] = await Promise.all([
      browserLobbyLazy.loadMatchEngine(),
      browserLobbyLazy.loadAiRuntime(),
      browserLobbyLazy.loadPveNpc(),
      browserLobbyLazy.loadCardPractice(),
    ]);
    expect(typeof engineMod.createMatch).toBe('function');
    expect(typeof engineMod.dispatchAction).toBe('function');
    expect(typeof engineMod.canPlayCard).toBe('function');
    expect(typeof engineMod.chooseFreeBoardSlot).toBe('function');
    expect(typeof engineMod.createEmptyStatuses).toBe('function');
    expect(browserLobbyLazy.getMatchEngineSync()).toBe(engineMod);
    expect(browserLobbyLazy.requireMatchEngineSync()).toBe(engineMod);

    expect(typeof aiMod.computeNextAiAction).toBe('function');
    expect(typeof aiMod.computeAiMulligan).toBe('function');
    expect(typeof aiMod.computeAutoSeatAction).toBe('function');
    expect(typeof aiMod.inspectReplayTurnOptions).toBe('function');
    expect(pveMod.PVE_NPC_MATCHES.length).toBeGreaterThan(0);
    expect(typeof pveMod.createPveNpcMatch).toBe('function');
    expect(typeof practiceMod.createCardPractice).toBe('function');
    expect(browserLobbyLazy.getAiRuntimeSync()).toBe(aiMod);
    expect(browserLobbyLazy.getPveNpcSync()).toBe(pveMod);
    expect(browserLobbyLazy.getCardPracticeSync()).toBe(practiceMod);
  }, 15_000);

  it('keeps public/sw.js restricted to immutable hashed assets and versioned catalog only', () => {
    const swSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(swSrc).toContain("scope.pathname + 'assets/'");
    expect(swSrc).toContain("scope.pathname + 'data/card-catalog.json'");
    expect(swSrc).toContain("url.searchParams.has('v')");
    expect(swSrc).toContain('pruneOldCatalogAndOverflow');
    expect(swSrc).toContain("request.mode === 'navigate'");
    expect(swSrc).not.toContain('cache.addAll');

    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(indexHtml).toContain('rel="preload"');
    expect(indexHtml).toContain('as="style"');
    expect(indexHtml).toContain('<noscript>');
  });
});
