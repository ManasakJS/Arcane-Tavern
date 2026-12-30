import { useViewportMode } from '@/hooks/useViewportMode';
import { useLocale } from '@/i18n/Locale';
import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { GameState, ManaColor } from '@/engine/types';
import type { VfxPreset } from '@/vfx/types';
import { MANA_COLOR_ORDER } from '@/engine/mana';
import { DayNightLighting3D } from './DayNightLighting3D';
import { ArenaFoliage3D } from './ArenaFoliage3D';
import { ArenaFieldAssembly3D } from './ArenaFieldAssembly3D';
import { FieldTransitionFallback, type FieldShift } from './FieldTransition';
import { ArenaGroundLayout, type ArenaCameraAngle } from './ArenaGroundLayout';
import { startMobileArenaFrames } from './mobileArenaFrames';
import { ArenaCards3D } from './ArenaCards3D';
import { AbandonedTempleArena3D } from './AbandonedTempleArena3D';
import { isAbandonedTempleStarterActive } from './abandonedTempleConfig';
import { resolveActiveTempleThemeId, type TempleThemeId } from './templeThemeConfig';
import {
  disposeTempleProceduralCaches,
  disposeTempleThemeModelCache,
  getTempleThemePack,
} from './TempleArenaManager';
import { ArenaCombatVfx3D } from './ArenaCombatVfx3D';
import { ENABLE_LEGACY_3D_COMBAT_VFX } from './arenaVfxFlags';
import { FreezeVfx3D } from './FreezeVfx3D';
import { WetVfx3D } from './WetVfx3D';
import { BurnVfx3D } from './BurnVfx3D';
import { disposeCardTextureCache } from './cardTextureCache';
import {
  markArenaBuilt,
  markArenaFirstFrame,
  markShaderCompileDone,
  recordWebGLGpuInfo,
} from './arenaBootPerf';
import { PAINTERLY_ARENA_URLS } from './painterlyAssets';
import type { ArenaProjectedAnchors } from './arenaSlotCoords';
import {
  BIOME_PALETTES,
  FieldBiomeTerrain3D,
  resolveEffectiveBiomes,
  changedFieldHalves,
  type FieldHalves,
  type ArenaBiome,
  type ArenaFxQuality,
  type ArenaTimeOfDay,
} from './FieldBiomeTerrain3D';

export type { ArenaBiome, ArenaFxQuality, ArenaTimeOfDay };

export interface Arena3DCanvasProps {
  paused?: boolean;
  frameRef?: React.RefObject<HTMLDivElement>;
  stageRef?: React.RefObject<HTMLDivElement>;
  enable3DCards?: boolean;
  projectedCardsReady?: boolean;
  gameState?: GameState;
  isDraggingCard?: boolean;
  dragInsertIndex?: number | null;
  onAnchorsChange?: (anchors: ArenaProjectedAnchors | null) => void;
  onSceneReady?: (ready: boolean) => void;
  timeOfDay: ArenaTimeOfDay;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fieldShift?: FieldShift | null;
  onFieldShiftComplete?: (id: string) => void;
  fxQuality: ArenaFxQuality;
  vfxPreset?: VfxPreset;
  cameraAngle?: ArenaCameraAngle;
  turnsUntilShift: number;
  cycleProgress: number;
}

/**
 * Cheap deterministic board signature used to trigger on-demand shadow map updates
 * only when cards/fields/piles actually change on the 3D table.
 */
export function computeBoardShadowSignature(gameState?: GameState): string {
  if (!gameState) return '';
  const encodeSide = (side: GameState['players']['player']) => {
    const creatures = side.board
      .map((c, idx) => (c ? `${idx}:${c.instanceId}:${c.tapped ? 1 : 0}` : ''))
      .join(',');
    const fieldId = side.field ? side.field.cardId : '';
    return `${creatures}|${fieldId}|${side.deck.length}:${side.graveyard.length}`;
  };
  return `${encodeSide(gameState.players.player)}#${encodeSide(gameState.players.ai)}`;
}

interface StaticShadowMapDriverProps {
  enabled: boolean;
  timeOfDay: ArenaTimeOfDay;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fieldShiftActive: boolean;
  boardSignature: string;
  isDraggingCard: boolean;
}

/**
 * Disables continuous 60Hz shadow map re-rendering when the 3D scene is static,
 * re-baking shadows only during Day/Night sweeps, board animations, or active drags.
 */
function StaticShadowMapDriver({
  enabled,
  timeOfDay,
  playerBiome,
  aiBiome,
  fieldShiftActive,
  boardSignature,
  isDraggingCard,
}: StaticShadowMapDriverProps) {
  const gl = useThree((s) => s.gl);
  const dirtyRemainingRef = useRef<number>(0.8);

  useEffect(() => {
    if (!enabled) {
      gl.shadowMap.autoUpdate = true;
      return;
    }
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    dirtyRemainingRef.current = Math.max(dirtyRemainingRef.current, 0.8);
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [enabled, gl]);

  useEffect(() => {
    if (!enabled) return;
    dirtyRemainingRef.current = Math.max(dirtyRemainingRef.current, 2.0);
  }, [enabled, timeOfDay, fieldShiftActive]);

  useEffect(() => {
    if (!enabled) return;
    dirtyRemainingRef.current = Math.max(dirtyRemainingRef.current, 0.65);
  }, [enabled, boardSignature, playerBiome, aiBiome, isDraggingCard]);

  useFrame((_, delta) => {
    if (!enabled) return;
    if (isDraggingCard || dirtyRemainingRef.current > 0) {
      dirtyRemainingRef.current = Math.max(0, dirtyRemainingRef.current - Math.min(delta, 0.08));
      gl.shadowMap.needsUpdate = true;
    }
  });

  return null;
}

function checkWebGLSupport(compactGpu: boolean): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    // Three's current renderer requires WebGL 2. Probe with the same options as the scene.
    const gl = canvas.getContext('webgl2', {
      antialias: !compactGpu,
      powerPreference: compactGpu ? 'low-power' : 'high-performance',
    });
    if (!gl) return false;
    // Release the probe context immediately so we don't exhaust active WebGL contexts
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class Arena3DErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Gracefully degrade to CSS backdrop without emitting console warnings
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface FallbackBackdropProps {
  timeOfDay: ArenaTimeOfDay;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  templeThemeId?: TempleThemeId;
}

export const ArenaCssFallback: React.FC<FallbackBackdropProps> = ({
  timeOfDay,
  playerBiome,
  aiBiome,
  templeThemeId,
}) => {
  const isDay = timeOfDay === 'DAY';
  const { topBiome, bottomBiome, hasRift } = resolveEffectiveBiomes(playerBiome, aiBiome);
  const topPalette = BIOME_PALETTES[topBiome];
  const bottomPalette = BIOME_PALETTES[bottomBiome];
  const isStarter = topBiome === 'STONE' && bottomBiome === 'STONE';
  const activeTheme = getTempleThemePack(templeThemeId ?? resolveActiveTempleThemeId());

  const topTint = isDay ? topPalette.surroundDay : topPalette.surroundNight;
  const bottomTint = isDay ? bottomPalette.surroundDay : bottomPalette.surroundNight;
  const ringTint = isDay ? '#d6b06b' : '#7c94c9';

  return (
    <div
      aria-hidden="true"
      data-temple-theme={isStarter ? activeTheme.id : undefined}
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-all duration-1000"
      style={{
        background: isStarter
          ? isDay
            ? activeTheme.fallback2d.dayGradient
            : activeTheme.fallback2d.nightGradient
          : isDay
            ? `radial-gradient(ellipse 80% 55% at 78% 12%, rgba(255, 216, 155, 0.24), transparent 62%),
               linear-gradient(180deg, ${topTint} 0%, #1d1510 50%, ${bottomTint} 100%)`
            : `radial-gradient(ellipse 80% 55% at 78% 12%, rgba(125, 211, 252, 0.16), transparent 60%),
               linear-gradient(180deg, ${topTint} 0%, #0b1024 50%, ${bottomTint} 100%)`,
      }}
    >
      {/* Active Temple Theme Pack 2D painted backdrop in Starter Stone Low-FX / Fallback */}
      {isStarter && (
        <img
          src={isDay ? activeTheme.fallback2d.dayImage : activeTheme.fallback2d.nightImage}
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 pointer-events-none"
        />
      )}
      {/* Top-right diagonal sun/moon glow */}
      <div
        className="absolute inset-0 transition-opacity duration-1000"
        style={{
          background: isDay
            ? 'linear-gradient(225deg, rgba(255, 224, 166, 0.24) 0%, rgba(245, 180, 92, 0.08) 28%, transparent 54%)'
            : 'linear-gradient(225deg, rgba(139, 165, 255, 0.22) 0%, rgba(99, 102, 241, 0.09) 30%, transparent 56%)',
        }}
      />
      {/* Central tabletop astrolabe kept unified across all biomes in Low-FX fallback */}
      <img
        src={PAINTERLY_ARENA_URLS.astrolabeSeal}
        alt=""
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[250px] h-[250px] object-contain opacity-80 transition-opacity duration-1000"
      />
      {hasRift && (
        <div
          className="absolute left-0 right-0 top-1/2 h-[2px] -translate-y-1/2 opacity-50"
          style={{
            background: `linear-gradient(90deg, transparent 5%, ${bottomPalette.runeDay}, #ffffff, ${topPalette.runeNight}, transparent 95%)`,
            boxShadow: `0 0 18px ${ringTint}`,
          }}
        />
      )}
    </div>
  );
};

interface ArenaSceneContentProps {
  timeOfDay: ArenaTimeOfDay;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  templeThemeId: TempleThemeId;
  fieldShift?: FieldShift | null;
  flowHalves?: FieldHalves;
  onFieldShiftComplete?: (id: string) => void;
  fxQuality: ArenaFxQuality;
  vfxPreset: VfxPreset;
  compactGpu: boolean;
  turnsUntilShift: number;
  turnNumber?: number;
  cycleProgress: number;
  activeManaColors: readonly ManaColor[];
}

const ArenaSceneContent: React.FC<ArenaSceneContentProps> = ({
  timeOfDay,
  playerBiome,
  aiBiome,
  templeThemeId,
  fieldShift = null,
  flowHalves,
  onFieldShiftComplete,
  fxQuality,
  vfxPreset,
  compactGpu,
  turnsUntilShift,
  turnNumber,
  cycleProgress,
  activeManaColors,
}) => {
  const { scene, gl } = useThree();
  const dayFactorRef = useRef<number>(timeOfDay === 'DAY' ? 1 : 0);

  const { topBiome, bottomBiome } = useMemo(
    () => resolveEffectiveBiomes(playerBiome, aiBiome),
    [playerBiome, aiBiome],
  );
  const transparentBackdrop = topBiome === 'STONE' && bottomBiome === 'STONE' && !fieldShift;

  const skyColors = useMemo(() => {
    const voidHexByBiome: Record<ArenaBiome, { day: string; night: string }> = {
      STONE:      { day: '#efe6d2', night: '#0c1530' },
      VOLCANO:    { day: '#180907', night: '#120608' },
      OCEAN:      { day: '#052738', night: '#031224' },
      FOREST:     { day: '#3a8474', night: '#061f1c' },
      CITADEL:    { day: '#6b8cc2', night: '#0d132e' },
      SANCTUARY:  { day: '#72a3e8', night: '#10173a' },
      NECROPOLIS: { day: '#3d2d5c', night: '#0c061c' },
      CHRONOS:    { day: '#3a6b99', night: '#071229' },
    };
    const topVoid = voidHexByBiome[topBiome];
    const botVoid = voidHexByBiome[bottomBiome];
    const dayBg = new THREE.Color(botVoid.day).lerp(new THREE.Color(topVoid.day), 0.5);
    const nightBg = new THREE.Color(botVoid.night).lerp(new THREE.Color(topVoid.night), 0.5);
    return {
      dayBg,
      nightBg,
      currentBg: new THREE.Color().lerpColors(nightBg, dayBg, dayFactorRef.current),
      fog: new THREE.Fog('#efe6d2', 26, 58),
    };
  }, [topBiome, bottomBiome]);

  useEffect(() => {
    if (transparentBackdrop) {
      scene.background = null;
      scene.fog = null;
      gl.setClearColor?.(0x000000, 0);
    } else {
      scene.background = skyColors.currentBg;
      scene.fog = skyColors.fog;
      gl.setClearColor?.(skyColors.currentBg, 1);
    }
    return () => {
      scene.fog = null;
    };
  }, [gl, scene, skyColors, transparentBackdrop]);

  useFrame((_, delta) => {
    const target = timeOfDay === 'DAY' ? 1 : 0;
    const clampedDelta = Math.min(delta, 0.08);
    // Smooth ~1.4s cinematic transition using exponential damping
    dayFactorRef.current = THREE.MathUtils.damp(
      dayFactorRef.current,
      target,
      2.6,
      clampedDelta,
    );

    const df = dayFactorRef.current;
    skyColors.currentBg.lerpColors(skyColors.nightBg, skyColors.dayBg, df);
    skyColors.fog.color.copy(skyColors.currentBg);
    if (transparentBackdrop && scene.background !== null) {
      scene.background = null;
    }
  });

  const abandonedTempleActive =
    transparentBackdrop &&
    isAbandonedTempleStarterActive(playerBiome, aiBiome, Boolean(fieldShift));
  const activeTheme = useMemo(() => getTempleThemePack(templeThemeId), [templeThemeId]);

  return (
    <>
      {!abandonedTempleActive && (
        <DayNightLighting3D
          starter={playerBiome === 'STONE' && aiBiome === 'STONE'}
          dayFactorRef={dayFactorRef}
          fxQuality={fxQuality}
          compactGpu={compactGpu}
          cycleProgress={cycleProgress}
        />
      )}
      {abandonedTempleActive ? (
        <>
          {!compactGpu && (
            <Environment resolution={64} frames={1}>
              {activeTheme.environmentLightformers.map((lf, idx) => (
                <Lightformer
                  key={`${activeTheme.id}-lf-${idx}`}
                  form={lf.form}
                  intensity={timeOfDay === 'DAY' ? lf.dayIntensity : lf.nightIntensity}
                  color={timeOfDay === 'DAY' ? lf.dayColor : lf.nightColor}
                  position={lf.position}
                  rotation={lf.rotation}
                  scale={lf.scale}
                />
              ))}
            </Environment>
          )}
          <AbandonedTempleArena3D
            timeOfDay={timeOfDay}
            fxQuality={fxQuality}
            cinematic={vfxPreset === 'cinematic'}
            compactGpu={compactGpu}
            themeId={templeThemeId}
            onArenaBuilt={markArenaBuilt}
          />
          {fxQuality === 'high' && !compactGpu && vfxPreset === 'cinematic' && (
            <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>
              <Bloom
                mipmapBlur
                luminanceThreshold={1.12}
                intensity={0.32}
                radius={0.55}
              />
            </EffectComposer>
          )}
        </>
      ) : (
        <>
          <ArenaFieldAssembly3D
            shift={fieldShift}
            halves={flowHalves}
            onFinish={onFieldShiftComplete}
            terrain={(flow) => (
              <FieldBiomeTerrain3D
                flow={flow}
                flowHalves={flowHalves}
                transparentBackdrop={transparentBackdrop}
                dioramaSurround={transparentBackdrop}
                dayFactorRef={dayFactorRef}
                playerBiome={playerBiome}
                aiBiome={aiBiome}
                fxQuality={fxQuality}
                turnsUntilShift={turnsUntilShift}
                turnNumber={turnNumber}
                activeManaColors={activeManaColors}
              />
            )}
            previousTerrain={fieldShift ? (flow) => <FieldBiomeTerrain3D flow={flow} hideInlay includedHalves={flowHalves}
              dayFactorRef={dayFactorRef} playerBiome={fieldShift.from.player} aiBiome={fieldShift.from.ai}
              fxQuality="medium" turnsUntilShift={turnsUntilShift} /> : undefined}
            props={
              <ArenaFoliage3D
                dayFactorRef={dayFactorRef}
                playerBiome={playerBiome}
                aiBiome={aiBiome}
                fxQuality={fxQuality}
              />
            }
          />
        </>
      )}
      {ENABLE_LEGACY_3D_COMBAT_VFX && <ArenaCombatVfx3D fxQuality={fxQuality} />}
    </>
  );
};

function ArenaContextGuard({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const handleLost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener('webglcontextlost', handleLost);
    return () => canvas.removeEventListener('webglcontextlost', handleLost);
  }, [canvas, onLost]);
  return null;
}

function MobileArenaFrameDriver() {
  const advance = useThree((state) => state.advance);
  const clock = useThree((state) => state.clock);
  useEffect(() => {
    const start = clock.elapsedTime;
    return startMobileArenaFrames((elapsed) => advance(start + elapsed, false));
  }, [advance, clock]);
  return null;
}

/**
 * Runs Three.js parallel shader compilation (KHR_parallel_shader_compile) on the live scene
 * as soon as the 3D arena mounts so even a 0-second cold boot compiles ANGLE/D3D11 shaders
 * across multiple GPU threads instead of stalling serially on Frame 1.
 */
function ParallelShaderWarmup({ triggerKey }: { triggerKey: string }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (typeof gl.compileAsync !== 'function') return;
    let active = true;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    void gl
      .compileAsync(scene, camera)
      .then(() => {
        if (!active) return;
        const elapsed = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
        markShaderCompileDone(elapsed);
      })
      .catch(() => {
        // Fallback to standard first-frame compilation cleanly.
      });
    return () => {
      active = false;
    };
  }, [camera, gl, scene, triggerKey]);
  return null;
}

/**
 * Notifies the host once WebGL has presented its first 2 frames so the instant 2D
 * loading backdrop underneath `<Canvas>` can fade out smoothly with zero black flash.
 */
function FirstFrameNotifier({ onReady }: { onReady: () => void }) {
  const framesRef = useRef(0);
  const firedRef = useRef(false);
  useFrame(() => {
    if (firedRef.current) return;
    framesRef.current += 1;
    if (framesRef.current >= 2) {
      firedRef.current = true;
      onReady();
    }
  });
  return null;
}

/**
 * Staggers mounting of the 3 heavy status VFX systems (Freeze / Wet / Burn) until
 * after Frame 1 has painted so initial map boot never fetches 9 extra PNGs or compiles
 * ~10 custom VFX shaders synchronously on Frame 1. If a match already has an active
 * status (e.g. reconnect / practice), that VFX mounts immediately.
 */
function DeferredStatusVfx3D({
  sceneReady,
  fxQuality,
  gameState,
}: {
  sceneReady: boolean;
  fxQuality: ArenaFxQuality;
  gameState: GameState | null;
}) {
  const [stage, setStage] = useState(0);

  const activeStatuses = useMemo(() => {
    let freeze = false;
    let wet = false;
    let burn = false;
    if (!gameState) return { freeze, wet, burn };
    for (const side of [gameState.players.player, gameState.players.ai]) {
      const hs = side.hero.statuses;
      if ((hs.freeze ?? 0) > 0) freeze = true;
      if ((hs.wet ?? 0) > 0) wet = true;
      if ((hs.burn ?? 0) > 0) burn = true;
      for (const m of side.board) {
        if (!m) continue;
        if ((m.statuses.freeze ?? 0) > 0) freeze = true;
        if ((m.statuses.wet ?? 0) > 0) wet = true;
        if ((m.statuses.burn ?? 0) > 0) burn = true;
      }
    }
    return { freeze, wet, burn };
  }, [gameState]);

  useEffect(() => {
    if (!sceneReady || stage >= 3) return;
    const t1 = setTimeout(() => setStage((s) => Math.max(s, 1)), 180);
    const t2 = setTimeout(() => setStage((s) => Math.max(s, 2)), 420);
    const t3 = setTimeout(() => setStage((s) => Math.max(s, 3)), 660);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [sceneReady, stage]);

  return (
    <>
      {(stage >= 1 || activeStatuses.freeze) && (
        <FreezeVfx3D fxQuality={fxQuality} gameState={gameState} />
      )}
      {(stage >= 2 || activeStatuses.wet) && (
        <WetVfx3D fxQuality={fxQuality} gameState={gameState} />
      )}
      {(stage >= 3 || activeStatuses.burn) && (
        <BurnVfx3D fxQuality={fxQuality} gameState={gameState} />
      )}
    </>
  );
}

function areArenaGameStatesVisuallyEqual(a?: GameState, b?: GameState): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.matchId === b.matchId &&
    a.phase === b.phase &&
    a.turnNumber === b.turnNumber &&
    a.turnStep === b.turnStep &&
    a.activePlayer === b.activePlayer &&
    a.timeOfDay === b.timeOfDay &&
    a.combat === b.combat &&
    a.players === b.players
  );
}

function areArenaCanvasPropsEqual(prev: Arena3DCanvasProps, next: Arena3DCanvasProps): boolean {
  return (
    prev.paused === next.paused &&
    prev.frameRef === next.frameRef &&
    prev.stageRef === next.stageRef &&
    prev.enable3DCards === next.enable3DCards &&
    prev.projectedCardsReady === next.projectedCardsReady &&
    prev.isDraggingCard === next.isDraggingCard &&
    prev.dragInsertIndex === next.dragInsertIndex &&
    prev.onAnchorsChange === next.onAnchorsChange &&
    prev.onSceneReady === next.onSceneReady &&
    prev.timeOfDay === next.timeOfDay &&
    prev.playerBiome === next.playerBiome &&
    prev.aiBiome === next.aiBiome &&
    prev.fieldShift === next.fieldShift &&
    prev.onFieldShiftComplete === next.onFieldShiftComplete &&
    prev.fxQuality === next.fxQuality &&
    prev.vfxPreset === next.vfxPreset &&
    prev.cameraAngle === next.cameraAngle &&
    prev.turnsUntilShift === next.turnsUntilShift &&
    prev.cycleProgress === next.cycleProgress &&
    areArenaGameStatesVisuallyEqual(prev.gameState, next.gameState)
  );
}

const Arena3DCanvasInner: React.FC<Arena3DCanvasProps> = ({
  paused = false,
  frameRef,
  stageRef,
  enable3DCards = false,
  projectedCardsReady = enable3DCards,
  gameState,
  isDraggingCard = false,
  dragInsertIndex = null,
  onAnchorsChange,
  onSceneReady,
  timeOfDay,
  playerBiome,
  aiBiome,
  fieldShift = null,
  onFieldShiftComplete,
  fxQuality,
  vfxPreset = 'balanced',
  cameraAngle = 'balanced',
  turnsUntilShift,
  cycleProgress,
}) => {
  const { isMobile, isTouch } = useViewportMode();
  const { t } = useLocale();
  const compactGpu = isMobile && isTouch;
  const [tabHidden, setTabHidden] = useState<boolean>(
    () => typeof document !== 'undefined' && document.hidden,
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);
  const isPaused = paused || tabHidden;
  const boardShadowSignature = useMemo(
    () => computeBoardShadowSignature(gameState),
    [gameState],
  );
  const [webglAvailable, setWebglAvailable] = useState<boolean | null>(
    () => fxQuality === 'low' ? null : checkWebGLSupport(compactGpu),
  );
  const [contextLost, setContextLost] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [backdropUnmounted, setBackdropUnmounted] = useState(false);
  const handleContextLost = useCallback(() => {
    setContextLost(true);
    setSceneReady(false);
    setBackdropUnmounted(false);
    onSceneReady?.(false);
  }, [onSceneReady]);
  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
    markArenaFirstFrame();
    onSceneReady?.(true);
  }, [onSceneReady]);

  useEffect(() => {
    if (fxQuality === 'low') {
      // An explicit switch back to High can retry after a GPU reset.
      setContextLost(false);
      setWebglAvailable(null);
      setSceneReady(false);
      setBackdropUnmounted(false);
    } else if (webglAvailable === null) {
      setWebglAvailable(checkWebGLSupport(compactGpu));
    }
  }, [compactGpu, fxQuality, webglAvailable]);

  useEffect(() => {
    if (!sceneReady) {
      setBackdropUnmounted(false);
      return;
    }
    const timer = setTimeout(() => setBackdropUnmounted(true), 450);
    return () => clearTimeout(timer);
  }, [sceneReady]);

  const webglOff = fxQuality === 'low' || !webglAvailable || contextLost;

  useEffect(() => {
    if (webglOff) {
      markArenaFirstFrame();
      onSceneReady?.(true);
    }
  }, [onSceneReady, webglOff]);

  useEffect(() => {
    if ((sceneReady || webglOff) && gameState?.matchId) {
      markArenaFirstFrame();
    }
  }, [gameState?.matchId, sceneReady, webglOff]);

  const activeManaColors = useMemo(() => {
    const pool = gameState?.players.player.maxManaPool;
    if (!pool) return [] as ManaColor[];
    return MANA_COLOR_ORDER.filter((c) => (pool[c] ?? 0) > 0);
  }, [gameState?.players.player.maxManaPool]);

  useEffect(() => {
    if (webglOff || !enable3DCards) {
      onAnchorsChange?.(null);
    }
  }, [webglOff, enable3DCards, onAnchorsChange]);

  const activeTempleThemeId = useMemo(() => resolveActiveTempleThemeId(), []);
  const activeTempleTheme = useMemo(
    () => getTempleThemePack(activeTempleThemeId),
    [activeTempleThemeId],
  );

  useEffect(() => {
    if (webglOff) {
      disposeCardTextureCache();
      disposeTempleThemeModelCache();
      disposeTempleProceduralCaches();
    }
  }, [webglOff]);

  useEffect(() => {
    return () => {
      disposeCardTextureCache();
      disposeTempleThemeModelCache();
    };
  }, []);

  const assembling = fieldShift &&
    (fieldShift.side === 'player' ? playerBiome : aiBiome) === fieldShift.biome
    ? fieldShift : null;
  const currentFallback = <ArenaCssFallback
    timeOfDay={timeOfDay}
    playerBiome={playerBiome}
    aiBiome={aiBiome}
    templeThemeId={activeTempleThemeId} />;
  const affectedHalves = assembling ? changedFieldHalves(
    assembling.from.player, assembling.from.ai, playerBiome, aiBiome,
  ) : undefined;
  const flowing = affectedHalves?.top || affectedHalves?.bottom ? assembling : null;
  const fallback = flowing ? <FieldTransitionFallback
    shift={flowing}
    halves={affectedHalves}
    onFinish={onFieldShiftComplete}
    current={currentFallback}
    previous={<ArenaCssFallback
      timeOfDay={timeOfDay}
      playerBiome={flowing.from.player}
      aiBiome={flowing.from.ai}
      templeThemeId={activeTempleThemeId} />}
  /> : currentFallback;

  if (webglOff) {
    return fallback;
  }

  // Keep the 3D geometry and transitions; use the existing lighter scenery tier on phones.
  const sceneQuality = compactGpu ? 'medium' : fxQuality;
  const isStarterBackdropActive = playerBiome === 'STONE' && aiBiome === 'STONE' && !flowing;

  return (
    <Arena3DErrorBoundary fallback={fallback}>
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      >
        {/* Instant 2D theme backdrop shown immediately while WebGL boots & compiles, then unmounted cleanly */}
        {!backdropUnmounted && (
          <div
            data-testid="arena-3d-boot-backdrop"
            className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
              sceneReady ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {fallback}
          </div>
        )}
        <Canvas
          frameloop={isPaused || compactGpu ? 'never' : 'always'}
          key="arena-webgl-alpha"
          className="pointer-events-none"
          style={{ background: 'transparent' }}
          shadows={fxQuality === 'high' && !compactGpu ? 'percentage' : false}
          dpr={compactGpu ? 0.85 : fxQuality === 'high' ? [1, 1.5] : [1, 1.25]}
          camera={{ position: [0, 10.5, 9.2], fov: 41, near: 0.5, far: 260 }}
          gl={{
            antialias: !compactGpu,
            powerPreference: compactGpu ? 'low-power' : 'high-performance',
            alpha: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.2,
          }}
          onCreated={({ gl, camera }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.setClearColor?.(0x000000, 0);
            camera.lookAt(0, -0.25, 0.15);
            if (typeof gl.getContext === 'function') {
              recordWebGLGpuInfo(gl.getContext());
            }
          }}
        >
          <ArenaContextGuard onLost={handleContextLost} />
          <FirstFrameNotifier onReady={handleSceneReady} />
          <StaticShadowMapDriver
            enabled={fxQuality === 'high' && !compactGpu}
            timeOfDay={timeOfDay}
            playerBiome={playerBiome}
            aiBiome={aiBiome}
            fieldShiftActive={Boolean(flowing)}
            boardSignature={boardShadowSignature}
            isDraggingCard={isDraggingCard}
          />
          {compactGpu && !isPaused && <MobileArenaFrameDriver />}
          {frameRef && (
            <ArenaGroundLayout
              frameRef={frameRef}
              stageRef={stageRef}
              fitToBoard={compactGpu || enable3DCards}
              enable3DCards={enable3DCards}
              cameraAngle={enable3DCards ? cameraAngle : 'tactical'}
              timeOfDay={timeOfDay}
              hideOuterBorder={true}
              onAnchorsChange={onAnchorsChange}
            />
          )}
          <ArenaSceneContent
            timeOfDay={timeOfDay}
            playerBiome={playerBiome}
            aiBiome={aiBiome}
            templeThemeId={activeTempleThemeId}
            fieldShift={flowing}
            flowHalves={affectedHalves}
            onFieldShiftComplete={onFieldShiftComplete}
            fxQuality={sceneQuality}
            vfxPreset={vfxPreset}
            compactGpu={compactGpu}
            turnsUntilShift={turnsUntilShift}
            turnNumber={gameState?.turnNumber ?? 1}
            cycleProgress={cycleProgress}
            activeManaColors={activeManaColors}
          />
          {enable3DCards && projectedCardsReady && gameState && (
            <ArenaCards3D
              gameState={gameState}
              compactCreatureCards={isMobile}
              compactGpu={compactGpu}
              isDraggingCard={isDraggingCard}
              dragInsertIndex={dragInsertIndex}
              fxQuality={sceneQuality}
              timeOfDay={timeOfDay}
            />
          )}
          <ParallelShaderWarmup
            triggerKey={`${activeTempleThemeId}_${sceneQuality}_${vfxPreset}_${playerBiome}_${aiBiome}`}
          />
          <DeferredStatusVfx3D
            sceneReady={sceneReady}
            fxQuality={sceneQuality}
            gameState={gameState ?? null}
          />
        </Canvas>
        {/* Subtle theme-driven edge vignette on Desktop High FX (preserves WebGL alpha transparency) */}
        {isStarterBackdropActive &&
          activeTempleTheme.fallback2d.desktopHighFxVignette &&
          fxQuality === 'high' &&
          !compactGpu && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: activeTempleTheme.fallback2d.desktopHighFxVignette,
              }}
            />
          )}
      </div>
      {/* Non-blocking themed loading badge shown while 3D arena initializes, then smoothly unmounted */}
      {!backdropUnmounted && (
        <div
          role="status"
          aria-live="polite"
          data-testid="arena-3d-loading-indicator"
          className={`fixed inset-0 z-[45] pointer-events-none flex items-center justify-center transition-opacity duration-300 ${
            sceneReady ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div className="flex items-center gap-3 rounded-full border border-amber-400/50 bg-[#120d0a]/90 px-5 py-2.5 text-amber-100 shadow-[0_10px_35px_rgba(0,0,0,0.65)]">
            <span
              aria-hidden="true"
              className="h-4 w-4 rounded-full border-2 border-amber-400/30 border-t-amber-300 animate-spin"
            />
            <span className="text-sm font-semibold tracking-wide">
              {t('กำลังโหลดสนาม…', 'Loading arena…')}
            </span>
          </div>
        </div>
      )}
    </Arena3DErrorBoundary>
  );
};

export const Arena3DCanvas = React.memo(Arena3DCanvasInner, areArenaCanvasPropsEqual);
