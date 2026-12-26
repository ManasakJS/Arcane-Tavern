/**
 * Lightweight, dependency-free 3D arena boot timing & WebGL GPU diagnostics.
 * Safe to import from Lobby/Store without pulling Three.js or VFX modules into the initial bundle.
 * Exposes `window.__arcaneBootPerf` and logs a single concise line per match start.
 */

export interface ArenaBootPerfSnapshot {
  matchId: string | null;
  startedAtMs: number;
  boardMountedMs: number | null;
  arenaBuildMs: number | null;
  reusedTempleCache: boolean | null;
  firstFrameMs: number | null;
  vfxReadyMs: number | null;
  prewarmStepsCompleted: number;
  shadersPrewarmed: boolean;
  shaderCompileMs: number | null;
  webglRenderer: string | null;
  webglVendor: string | null;
  isSoftwareGpu: boolean;
}

declare global {
  interface Window {
    __arcaneBootPerf?: ArenaBootPerfSnapshot;
  }
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|software|microsoft basic render|mesa.*offscreen/i;

export function isSoftwareWebGLRenderer(renderer: string | null | undefined): boolean {
  if (!renderer) return false;
  return SOFTWARE_GPU_PATTERN.test(renderer);
}

const nowMs = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

let state: ArenaBootPerfSnapshot = {
  matchId: null,
  startedAtMs: 0,
  boardMountedMs: null,
  arenaBuildMs: null,
  reusedTempleCache: null,
  firstFrameMs: null,
  vfxReadyMs: null,
  prewarmStepsCompleted: 0,
  shadersPrewarmed: false,
  shaderCompileMs: null,
  webglRenderer: null,
  webglVendor: null,
  isSoftwareGpu: false,
};

let loggedCurrentMatch = false;

function syncWindowSnapshot(): void {
  if (typeof window !== 'undefined') {
    window.__arcaneBootPerf = { ...state };
  }
}

export function markMatchBootStart(matchId: string | null = null): void {
  state = {
    matchId,
    startedAtMs: nowMs(),
    boardMountedMs: null,
    arenaBuildMs: null,
    reusedTempleCache: null,
    firstFrameMs: null,
    vfxReadyMs: null,
    prewarmStepsCompleted: state.prewarmStepsCompleted,
    shadersPrewarmed: state.shadersPrewarmed,
    shaderCompileMs: null,
    webglRenderer: state.webglRenderer,
    webglVendor: state.webglVendor,
    isSoftwareGpu: state.isSoftwareGpu,
  };
  loggedCurrentMatch = false;
  syncWindowSnapshot();
}

export function markBoardMounted(): void {
  if (state.startedAtMs <= 0) {
    state.startedAtMs = nowMs();
  }
  if (state.boardMountedMs === null) {
    state.boardMountedMs = Math.round(nowMs() - state.startedAtMs);
    syncWindowSnapshot();
  }
}

export function markPrewarmStepCompleted(totalSteps: number): void {
  if (totalSteps > state.prewarmStepsCompleted) {
    state.prewarmStepsCompleted = totalSteps;
    syncWindowSnapshot();
  }
}

export function markShadersPrewarmed(prewarmed: boolean): void {
  state.shadersPrewarmed = prewarmed;
  syncWindowSnapshot();
}

export function markShaderCompileDone(compileMs: number): void {
  state.shaderCompileMs = Math.round(compileMs * 10) / 10;
  syncWindowSnapshot();
}

export function markArenaBuilt(stats: { buildMs: number; reused: boolean }): void {
  state.arenaBuildMs = Math.round(stats.buildMs * 10) / 10;
  state.reusedTempleCache = stats.reused;
  syncWindowSnapshot();
}

export function recordWebGLGpuInfo(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined,
): void {
  if (!gl) return;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererRaw = ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    const vendorRaw = ext
      ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)
      : gl.getParameter(gl.VENDOR);
    state.webglRenderer = typeof rendererRaw === 'string' ? rendererRaw : null;
    state.webglVendor = typeof vendorRaw === 'string' ? vendorRaw : null;
    state.isSoftwareGpu = isSoftwareWebGLRenderer(state.webglRenderer);
    syncWindowSnapshot();
  } catch {
    // Best-effort diagnostics only.
  }
}

export function markArenaFirstFrame(): void {
  if (state.startedAtMs <= 0) {
    state.startedAtMs = nowMs();
  }
  if (state.firstFrameMs === null) {
    state.firstFrameMs = Math.round(nowMs() - state.startedAtMs);
    syncWindowSnapshot();
  }
  if (!loggedCurrentMatch && typeof console !== 'undefined' && typeof console.info === 'function') {
    loggedCurrentMatch = true;
    const isTestEnv =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    if (!isTestEnv) {
      const cacheTag =
        state.reusedTempleCache === null
          ? 'n/a'
          : state.reusedTempleCache
            ? 'cached'
            : 'fresh';
      const gpuTag = state.webglRenderer
        ? `${state.webglRenderer}${state.isSoftwareGpu ? ' [SOFTWARE GPU!]' : ''}`
        : 'unknown';
      const shaderTag = state.shadersPrewarmed ? 'prewarmed' : 'live';
      console.info(
        `[Arcane Boot] firstFrame=${state.firstFrameMs}ms | boardMount=${state.boardMountedMs ?? '-'}ms | templeBuild=${state.arenaBuildMs ?? '-'}ms (${cacheTag}) | prewarm=${state.prewarmStepsCompleted} | shaders=${shaderTag} | GPU: ${gpuTag}`,
      );
    }
  }
}

export function markVfxReady(): void {
  if (state.startedAtMs <= 0) return;
  if (state.vfxReadyMs === null) {
    state.vfxReadyMs = Math.round(nowMs() - state.startedAtMs);
    syncWindowSnapshot();
  }
}

export function getArenaBootPerf(): ArenaBootPerfSnapshot {
  return { ...state };
}

export function resetArenaBootPerfForTests(): void {
  state = {
    matchId: null,
    startedAtMs: 0,
    boardMountedMs: null,
    arenaBuildMs: null,
    reusedTempleCache: null,
    firstFrameMs: null,
    vfxReadyMs: null,
    prewarmStepsCompleted: 0,
    shadersPrewarmed: false,
    shaderCompileMs: null,
    webglRenderer: null,
    webglVendor: null,
    isSoftwareGpu: false,
  };
  loggedCurrentMatch = false;
  syncWindowSnapshot();
}

// ── Lightweight VFX Memory Cleanup Registry (zero static VFX import in store) ─

const vfxMemoryReleasers = new Set<() => void>();

export function registerVfxMemoryReleaser(releaser: () => void): () => void {
  vfxMemoryReleasers.add(releaser);
  return () => {
    vfxMemoryReleasers.delete(releaser);
  };
}

export function releaseIdleVfxMemory(): void {
  for (const releaser of vfxMemoryReleasers) {
    try {
      releaser();
    } catch {
      // Best-effort cleanup on return to lobby.
    }
  }
}
