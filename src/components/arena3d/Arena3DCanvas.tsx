import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { GameState, ManaColor } from '@/engine/types';
import { MANA_COLOR_ORDER } from '@/engine/mana';
import { DayNightLighting3D } from './DayNightLighting3D';
import { ArenaFoliage3D } from './ArenaFoliage3D';
import { ArenaFieldAssembly3D } from './ArenaFieldAssembly3D';
import { FieldTransitionFallback, type FieldShift } from './FieldTransition';
import { ArenaGroundLayout } from './ArenaGroundLayout';
import { ArenaCards3D } from './ArenaCards3D';
import { disposeCardTextureCache } from './cardTextureCache';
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
  frameRef?: React.RefObject<HTMLDivElement>;
  stageRef?: React.RefObject<HTMLDivElement>;
  enable3DCards?: boolean;
  gameState?: GameState;
  isDraggingCard?: boolean;
  dragInsertIndex?: number | null;
  onAnchorsChange?: (anchors: ArenaProjectedAnchors | null) => void;
  timeOfDay: ArenaTimeOfDay;
  playerBiome: ArenaBiome;
  aiBiome: ArenaBiome;
  fieldShift?: FieldShift | null;
  onFieldShiftComplete?: (id: string) => void;
  fxQuality: ArenaFxQuality;
  turnsUntilShift: number;
  cycleProgress: number;
}

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) return false;
    // Release the probe context immediately so we don't exhaust active WebGL contexts
    if ('getExtension' in gl && typeof gl.getExtension === 'function') {
      const loseExt = gl.getExtension('WEBGL_lose_context');
      loseExt?.loseContext();
    }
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
}

export const ArenaCssFallback: React.FC<FallbackBackdropProps> = ({
  timeOfDay,
  playerBiome,
  aiBiome,
}) => {
  const isDay = timeOfDay === 'DAY';
  const { topBiome, bottomBiome, hasRift } = resolveEffectiveBiomes(playerBiome, aiBiome);
  const topPalette = BIOME_PALETTES[topBiome];
  const bottomPalette = BIOME_PALETTES[bottomBiome];
  const isStarter = topBiome === 'STONE' && bottomBiome === 'STONE';

  const topTint = isDay ? topPalette.surroundDay : topPalette.surroundNight;
  const bottomTint = isDay ? bottomPalette.surroundDay : bottomPalette.surroundNight;
  const ringTint = isDay ? '#d6b06b' : '#7c94c9';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-all duration-1000"
      style={{
        background: isStarter
          ? isDay
            ? `radial-gradient(ellipse 85% 65% at 78% 12%, rgba(255, 226, 158, 0.42), transparent 62%),
               linear-gradient(180deg, #2b6fd6 0%, #6cb2f2 44%, #9ed4ff 100%)`
            : `radial-gradient(ellipse 85% 65% at 78% 12%, rgba(167, 139, 250, 0.28), transparent 60%),
               linear-gradient(180deg, #050b21 0%, #0f1b45 48%, #1c2c63 100%)`
          : isDay
            ? `radial-gradient(ellipse 80% 55% at 78% 12%, rgba(255, 216, 155, 0.24), transparent 62%),
               linear-gradient(180deg, ${topTint} 0%, #1d1510 50%, ${bottomTint} 100%)`
            : `radial-gradient(ellipse 80% 55% at 78% 12%, rgba(125, 211, 252, 0.16), transparent 60%),
               linear-gradient(180deg, ${topTint} 0%, #0b1024 50%, ${bottomTint} 100%)`,
      }}
    >
      {/* Distant floating sky-castles & painterly stone tabletop silhouette in Low-FX fallback */}
      {isStarter && (
        <>
          <img
            src={isDay ? PAINTERLY_ARENA_URLS.skyCastleDay : PAINTERLY_ARENA_URLS.skyCastleNight}
            alt=""
            className="hidden sm:block absolute left-3 top-2 w-40 h-40 object-contain opacity-75 pointer-events-none"
          />
          <img
            src={isDay ? PAINTERLY_ARENA_URLS.skyCastleDay : PAINTERLY_ARENA_URLS.skyCastleNight}
            alt=""
            className="hidden sm:block absolute right-3 top-2 w-40 h-40 object-contain opacity-70 -scale-x-100 pointer-events-none"
          />
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[72vw] max-w-[920px] h-[52vh] max-h-[420px] rounded-2xl border opacity-90 shadow-2xl"
            style={{
              backgroundImage: `url(${isDay ? PAINTERLY_ARENA_URLS.stoneDay : PAINTERLY_ARENA_URLS.stoneNight})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              borderColor: isDay ? 'rgba(214, 176, 107, 0.55)' : 'rgba(124, 148, 201, 0.5)',
            }}
          />
        </>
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
      {/* Corner painterly foliage accents in Low-FX / Fallback mode */}
      {isStarter && (
        <>
          <img
            src={isDay ? PAINTERLY_ARENA_URLS.foliageDayCorner : PAINTERLY_ARENA_URLS.foliageNightBlossom}
            alt=""
            className="hidden sm:block absolute -left-8 -bottom-6 w-48 h-48 object-contain opacity-85"
          />
          <img
            src={isDay ? PAINTERLY_ARENA_URLS.foliageDayCorner : PAINTERLY_ARENA_URLS.foliageNightBlossom}
            alt=""
            className="hidden sm:block absolute -right-8 -bottom-6 w-44 h-44 object-contain opacity-80 -scale-x-100"
          />
        </>
      )}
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
  fieldShift?: FieldShift | null;
  flowHalves?: FieldHalves;
  onFieldShiftComplete?: (id: string) => void;
  fxQuality: ArenaFxQuality;
  turnsUntilShift: number;
  cycleProgress: number;
  activeManaColors: readonly ManaColor[];
}

const ArenaSceneContent: React.FC<ArenaSceneContentProps> = ({
  timeOfDay,
  playerBiome,
  aiBiome,
  fieldShift = null,
  flowHalves,
  onFieldShiftComplete,
  fxQuality,
  turnsUntilShift,
  cycleProgress,
  activeManaColors,
}) => {
  const { scene } = useThree();
  const dayFactorRef = useRef<number>(timeOfDay === 'DAY' ? 1 : 0);

  const { topBiome, bottomBiome } = useMemo(
    () => resolveEffectiveBiomes(playerBiome, aiBiome),
    [playerBiome, aiBiome],
  );

  const skyColors = useMemo(() => {
    const voidHexByBiome: Record<ArenaBiome, { day: string; night: string }> = {
      STONE:      { day: '#4e8ed6', night: '#091230' },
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
      fog: new THREE.Fog('#4e8ed6', 24, 52),
    };
  }, [topBiome, bottomBiome]);

  useEffect(() => {
    scene.background = skyColors.currentBg;
    scene.fog = skyColors.fog;
    return () => {
      scene.fog = null;
    };
  }, [scene, skyColors]);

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
  });

  return (
    <>
      <DayNightLighting3D
        starter={playerBiome === 'STONE' && aiBiome === 'STONE'}
        dayFactorRef={dayFactorRef}
        fxQuality={fxQuality}
        cycleProgress={cycleProgress}
      />
      <ArenaFieldAssembly3D
        shift={fieldShift}
        halves={flowHalves}
        onFinish={onFieldShiftComplete}
        terrain={(flow) => (
          <FieldBiomeTerrain3D
            flow={flow}
            flowHalves={flowHalves}
            dayFactorRef={dayFactorRef}
            playerBiome={playerBiome}
            aiBiome={aiBiome}
            fxQuality={fxQuality}
            turnsUntilShift={turnsUntilShift}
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
  );
};

export const Arena3DCanvas: React.FC<Arena3DCanvasProps> = ({
  frameRef,
  stageRef,
  enable3DCards = false,
  gameState,
  isDraggingCard = false,
  dragInsertIndex = null,
  onAnchorsChange,
  timeOfDay,
  playerBiome,
  aiBiome,
  fieldShift = null,
  onFieldShiftComplete,
  fxQuality,
  turnsUntilShift,
  cycleProgress,
}) => {
  const [webglAvailable] = useState<boolean>(() => checkWebGLSupport());
  const [contextLost, setContextLost] = useState(false);

  const webglOff = fxQuality === 'low' || !webglAvailable || contextLost;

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

  useEffect(() => {
    if (webglOff) {
      disposeCardTextureCache();
    }
  }, [webglOff]);

  useEffect(() => {
    return () => {
      disposeCardTextureCache();
    };
  }, []);

  const assembling = fieldShift &&
    (fieldShift.side === 'player' ? playerBiome : aiBiome) === fieldShift.biome
    ? fieldShift : null;
  const currentFallback = <ArenaCssFallback
    timeOfDay={timeOfDay} playerBiome={playerBiome} aiBiome={aiBiome} />;
  const affectedHalves = assembling ? changedFieldHalves(
    assembling.from.player, assembling.from.ai, playerBiome, aiBiome,
  ) : undefined;
  const flowing = affectedHalves?.top || affectedHalves?.bottom ? assembling : null;
  const fallback = flowing ? <FieldTransitionFallback
    shift={flowing}
    halves={affectedHalves}
    onFinish={onFieldShiftComplete}
    current={currentFallback}
    previous={<ArenaCssFallback timeOfDay={timeOfDay} playerBiome={flowing.from.player}
      aiBiome={flowing.from.ai} />}
  /> : currentFallback;

  if (webglOff) {
    return fallback;
  }

  return (
    <Arena3DErrorBoundary fallback={fallback}>
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      >
        <Canvas
          shadows={fxQuality === 'high'}
          dpr={fxQuality === 'high' ? [1, 2] : [1, 1.25]}
          camera={{ position: [0, 10.5, 9.2], fov: 36, near: 0.5, far: 80 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            alpha: false,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl, camera }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            camera.lookAt(0, -0.25, 0.15);
            const dom = gl.domElement;
            dom.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault();
                disposeCardTextureCache();
                setContextLost(true);
              },
              { once: true },
            );
          }}
        >
          {frameRef && (
            <ArenaGroundLayout
              frameRef={frameRef}
              stageRef={stageRef}
              enable3DCards={enable3DCards}
              timeOfDay={timeOfDay}
              hideOuterBorder={true}
              onAnchorsChange={onAnchorsChange}
            />
          )}
          <ArenaSceneContent
            timeOfDay={timeOfDay}
            playerBiome={playerBiome}
            aiBiome={aiBiome}
            fieldShift={flowing}
            flowHalves={affectedHalves}
            onFieldShiftComplete={onFieldShiftComplete}
            fxQuality={fxQuality}
            turnsUntilShift={turnsUntilShift}
            cycleProgress={cycleProgress}
            activeManaColors={activeManaColors}
          />
          {enable3DCards && gameState && (
            <ArenaCards3D
              gameState={gameState}
              isDraggingCard={isDraggingCard}
              dragInsertIndex={dragInsertIndex}
              fxQuality={fxQuality}
              timeOfDay={timeOfDay}
            />
          )}
        </Canvas>
      </div>
    </Arena3DErrorBoundary>
  );
};
