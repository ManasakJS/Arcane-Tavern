/**
 * Non-blocking Lobby idle prewarm pipeline for the 3D Arena.
 * Runs incremental steps via requestIdleCallback while the player is in Lobby / Deck Select
 * so pressing Start Match skips chunk download, Vista fetch, and CPU texture synthesis
 * with ZERO static Three.js imports in the initial Lobby chunk.
 */

import type { FxQuality, VfxPreset } from '@/vfx/types';
import { preloadAiRuntime, preloadMatchEngine } from '@/store/lobbyLazyModules';
import { markPrewarmStepCompleted } from './arenaBootPerf';

export interface LobbyArenaPrewarmOptions {
  fxQuality: FxQuality;
  vfxPreset: VfxPreset;
  compactGpu: boolean;
  /** Initial quiet delay before step 1 so Lobby finishes first paint cleanly (default 850ms). */
  initialDelayMs?: number;
  /** Allow running in jsdom test environments (default false). */
  allowInTest?: boolean;
  /** Optional custom step list override for deterministic unit testing. */
  stepsOverride?: ReadonlyArray<() => void | Promise<void>>;
}

interface IdleDeadlineLike {
  didTimeout: boolean;
  timeRemaining: () => number;
}

type IdleHandle = { cancel: () => void };

function scheduleIdle(cb: () => void, fallbackDelayMs = 120): IdleHandle {
  const win = typeof window !== 'undefined' ? (window as Window & {
    requestIdleCallback?: (fn: (d: IdleDeadlineLike) => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  }) : undefined;

  if (win && typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(() => cb(), { timeout: 2000 });
    return {
      cancel: () => win.cancelIdleCallback?.(id),
    };
  }
  const id = setTimeout(cb, fallbackDelayMs);
  return {
    cancel: () => clearTimeout(id),
  };
}

function shouldSkipPrewarm(allowInTest: boolean): boolean {
  if (typeof window === 'undefined') return true;
  if (!allowInTest && typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return true;
  }
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav?.connection?.saveData) {
    return true;
  }
  return false;
}

/**
 * Starts an incremental, cancellable idle prewarm while in Lobby.
 * Returns a cancel callback that stops any queued step immediately on match launch or unmount.
 */
export function startLobbyArenaPrewarm(options: LobbyArenaPrewarmOptions): () => void {
  const allowInTest = Boolean(options.allowInTest);
  if (shouldSkipPrewarm(allowInTest)) {
    return () => {};
  }

  const highFx = options.fxQuality === 'high' && !options.compactGpu;
  const cinematic = highFx && options.vfxPreset === 'cinematic';
  const isLowFx = options.fxQuality === 'low';

  const defaultSteps: Array<() => void | Promise<void>> = [
    // Step 1: Prefetch GameBoard, vendor-three, matchEngineBundle, matchVfxPlayback & matchAiBundle chunks
    async () => {
      await Promise.all([
        import('../GameBoard'),
        import('@/store/matchVfxPlayback'),
        preloadMatchEngine(),
        preloadAiRuntime(),
      ]);
    },
    // Step 2: Prefetch the active theme's Day Vista WebP panorama
    async () => {
      const [{ resolveActiveTempleThemeId }, { getTempleThemePack }, { prefetchVistaTexture }] =
        await Promise.all([
          import('./templeThemeConfig'),
          import('./temple/themes'),
          import('./temple/VistaBackdrop'),
        ]);
      const theme = getTempleThemePack(resolveActiveTempleThemeId());
      prefetchVistaTexture(theme.vista.dayPath, highFx);
    },
  ];

  if (!isLowFx) {
    defaultSteps.push(
      // Step 3: Warm board marble + travertine + brushed gold PBR textures
      async () => {
        const { createTempleTextureBundle } = await import('./templeProceduralTextures');
        createTempleTextureBundle(highFx, cinematic);
      },
      // Step 4: Warm weathered pillar limestone + ivy leaf alpha textures
      async () => {
        const [{ warmTemplePillarTextures }, { createProceduralIvyLeafTexture }] =
          await Promise.all([
            import('./temple/TemplePillar'),
            import('./temple/IvyVineBuilder'),
          ]);
        warmTemplePillarTextures(highFx);
        createProceduralIvyLeafTexture(256);
      },
      // Step 5: Warm courtyard flagstones + mortar sand + moss textures
      async () => {
        const { warmTempleCourtyardTextures } = await import('./temple/TempleCourtyardFloor');
        warmTempleCourtyardTextures(highFx);
      },
      // Step 6: Warm stratified cliff rock + oxidized bronze brazier textures
      async () => {
        const [{ createStratifiedRockTextures }, { warmTempleBrazierTextures }] =
          await Promise.all([
            import('./temple/TempleCliffOutcrops'),
            import('./temple/TempleBrazier'),
          ]);
        createStratifiedRockTextures(highFx ? 256 : 128);
        warmTempleBrazierTextures(highFx);
      },
      // Step 7: Pre-build pooled 3D TempleArenaManager (~397k tris) into cross-match cache
      async () => {
        const [{ resolveActiveTempleThemeId }, { acquireCachedTempleArena, releaseCachedTempleArena }] =
          await Promise.all([
            import('./templeThemeConfig'),
            import('./TempleArenaManager'),
          ]);
        const { manager } = acquireCachedTempleArena({
          highFx,
          cinematic,
          compactGpu: options.compactGpu,
          initialMode: 'day',
          themeId: resolveActiveTempleThemeId(),
        });
        releaseCachedTempleArena(manager);
      },
    );

    // Step 8 (Desktop): Parallel offscreen compileAsync to warm Chrome ANGLE/D3D11 Shader Cache before play
    if (!options.compactGpu) {
      defaultSteps.push(async () => {
        const [
          { resolveActiveTempleThemeId },
          { acquireCachedTempleArena, releaseCachedTempleArena },
          { precompileTempleShadersAsync },
        ] = await Promise.all([
          import('./templeThemeConfig'),
          import('./TempleArenaManager'),
          import('./arenaShaderPrecompile'),
        ]);
        const { manager } = acquireCachedTempleArena({
          highFx,
          cinematic,
          compactGpu: false,
          initialMode: 'day',
          themeId: resolveActiveTempleThemeId(),
        });
        releaseCachedTempleArena(manager);
        await precompileTempleShadersAsync(manager, highFx, () => cancelled);
      });
    }
  }

  const steps = options.stepsOverride ?? defaultSteps;
  let cancelled = false;
  let completed = 0;
  let nextIndex = 0;
  let initialTimer: ReturnType<typeof setTimeout> | null = null;
  let idleHandle: IdleHandle | null = null;
  let visibilityListenerAttached = false;

  const scheduleNext = () => {
    if (cancelled || nextIndex >= steps.length) return;
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    idleHandle = scheduleIdle(() => {
      idleHandle = null;
      if (cancelled || nextIndex >= steps.length) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const step = steps[nextIndex++];
      Promise.resolve()
        .then(() => step())
        .catch(() => {
          // Prewarm is strictly best-effort and must never surface errors.
        })
        .finally(() => {
          if (cancelled) return;
          completed += 1;
          markPrewarmStepCompleted(completed);
          scheduleNext();
        });
    }, 90);
  };

  const onVisibilityChange = () => {
    if (!cancelled && !document.hidden && !idleHandle && !initialTimer && nextIndex < steps.length) {
      scheduleNext();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
    visibilityListenerAttached = true;
  }

  const delay = options.initialDelayMs ?? 850;
  if (delay <= 0) {
    scheduleNext();
  } else {
    initialTimer = setTimeout(() => {
      initialTimer = null;
      scheduleNext();
    }, delay);
  }

  return () => {
    cancelled = true;
    if (initialTimer !== null) {
      clearTimeout(initialTimer);
      initialTimer = null;
    }
    if (idleHandle !== null) {
      idleHandle.cancel();
      idleHandle = null;
    }
    if (visibilityListenerAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
