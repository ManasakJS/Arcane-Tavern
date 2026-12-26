import * as THREE from 'three';
import {
  createTempleTextureBundle,
  disposeTempleTextureBundleCache,
  type TempleTextureBundle,
} from '../templeProceduralTextures';
import {
  buildVistaBackdrop,
  disposeVistaTextureCache,
  type VistaBackdropRig,
} from './VistaBackdrop';
import { buildTempleFloorAndCliff, type TempleFloorAndCliffRig } from './TempleFloorAndCliff';
import { buildClassicalRuins } from './ClassicalRuins';
import { buildBrazierProps, type BrazierPropsRig } from './BrazierProps';
import { buildDebrisAndFoliage } from './DebrisAndFoliage';
import { buildTempleLightingAndFX, type TempleLightingAndFxRig } from './TempleLightingAndFX';
import {
  createTemplePillarMaterials,
  disposeTemplePillarTextureCache,
} from './TemplePillar';
import {
  createIvyMaterials,
  disposeIvyTextureCache,
  type IvyMaterials,
} from './IvyVineBuilder';
import { disposeTempleCourtyardTextureCache } from './TempleCourtyardFloor';
import { disposeTempleCliffTextureCache } from './TempleCliffOutcrops';
import { disposeTempleBrazierTextureCache } from './TempleBrazier';
import { disposeTempleBalustradeTemplateCache } from './TempleBalustrade';
import { disposeTempleArchwayTemplateCache } from './TempleArchway';
import {
  TempleResourceTracker,
  type TempleArenaOptions,
  type TempleSharedMaterials,
  type TempleTimeMode,
} from './types';
import {
  applyMaterialPatch,
  applySurfaceOverlayToMaterial,
  getTempleThemePack,
  type TempleSeasonalPropsRig,
  type TempleThemeId,
  type TempleThemePack,
} from './themes';

export {
  isOutsidePlayableBoard,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
  type TempleArenaOptions,
  type TemplePlacementCheck,
  type TempleTimeMode,
} from './types';
export { VISTA_PANORAMA_PATHS } from './VistaBackdrop';
export {
  disposeTempleThemeModelCache,
  getTempleThemePack,
  TEMPLE_THEMES,
  WINTER_TEMPLE_PROP_PLACEMENTS,
  type TempleThemeId,
  type TempleThemePack,
} from './themes';

/**
 * Final Assembly Orchestrator: coordinates all 6 modular Temple Arena builders
 * (VistaBackdrop, TempleFloorAndCliff, ClassicalRuins, BrazierProps, DebrisAndFoliage,
 * TempleLightingAndFX) plus optional Theme Pack surface overlays & seasonal props
 * with synchronized Day <-> Night smooth transitions and clean disposal.
 */
export class TempleArenaManager {
  public readonly root = new THREE.Group();
  public readonly fog: THREE.FogExp2;
  public readonly themeId: TempleThemeId;
  public readonly theme: TempleThemePack;

  private readonly tracker = new TempleResourceTracker();
  private readonly textures: TempleTextureBundle;
  private readonly vista: VistaBackdropRig;
  private readonly floorAndCliff: TempleFloorAndCliffRig;
  private readonly braziers: BrazierPropsRig;
  private readonly lightingAndFx: TempleLightingAndFxRig;
  private readonly sharedIvyMats: IvyMaterials;
  private readonly inlaidAstrolabeGold: THREE.MeshStandardMaterial;
  private readonly seasonalProps?: TempleSeasonalPropsRig;

  private mode: TempleTimeMode;
  private currentDayFactor: number;
  private startDayFactor: number;
  private targetDayFactor: number;
  private transitionElapsed = 0;
  private transitionDuration = 0;

  constructor(options: TempleArenaOptions) {
    const highFx = options.highFx;
    const cinematic = options.cinematic ?? highFx;
    const compactGpu = options.compactGpu ?? false;
    this.theme = getTempleThemePack(options.themeId);
    this.themeId = this.theme.id;
    this.mode = options.initialMode ?? 'day';
    this.currentDayFactor = this.mode === 'day' ? 1 : 0;
    this.startDayFactor = this.currentDayFactor;
    this.targetDayFactor = this.currentDayFactor;

    this.root.name = 'AbandonedTempleArena3D';
    this.root.userData.templeThemeId = this.themeId;
    this.textures = createTempleTextureBundle(highFx, cinematic);

    // Cohesive shared PBR materials across all 6 modules (Honed Calacatta Marble + Luminous Brushed Gold centerpiece)
    const inlaidAstrolabeGold = this.tracker.mat(
      new THREE.MeshStandardMaterial({
        map: this.textures.brushedGold.map,
        normalMap: this.textures.brushedGold.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        metalness: 0.88,
        roughness: 0.25,
        color: new THREE.Color('#DFB85E'),
        envMapIntensity: 0.95,
        // Strictly controlled subtle sheen so Night moonlight reads cleanly without orange blowout
        emissive: new THREE.Color('#33260c'),
        emissiveIntensity: 0.02,
      }),
    );
    this.inlaidAstrolabeGold = inlaidAstrolabeGold;

    const sharedMats: TempleSharedMaterials = {
      // Honed Calacatta/Carrara creamy white marble board (roughnessMap: ~0.32-0.42 marble / ~0.88 fine seams)
      boardLimestone: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.boardLimestone.map,
          normalMap: this.textures.boardLimestone.normalMap,
          normalScale: new THREE.Vector2(0.52, 0.52),
          roughnessMap: this.textures.boardLimestone.roughnessMap,
          aoMap: this.textures.boardLimestone.aoMap,
          aoMapIntensity: 0.52,
          roughness: 1.0,
          metalness: 0.04,
          envMapIntensity: 0.75,
        }),
      ),
      ruinLimestone: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.travertineColumn.map,
          normalMap: this.textures.travertineColumn.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughnessMap: this.textures.travertineColumn.roughnessMap,
          roughness: 0.88,
          metalness: 0.04,
        }),
      ),
      cliffRock: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.travertineColumn.map,
          normalMap: this.textures.travertineColumn.normalMap,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughnessMap: this.textures.travertineColumn.roughnessMap,
          roughness: 0.92,
          metalness: 0.02,
          // Warm weathered limestone-sandstone tone harmonizing with temple ruins & mountain cliffs behind
          color: new THREE.Color('#b6aa96'),
        }),
      ),
      // Slim high-contrast recessed dark charcoal-slate ring band (#2A2E38) strictly under the 6 elemental gems
      ringSlate: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          normalMap: this.textures.travertineColumn.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.62,
          metalness: 0.16,
          color: new THREE.Color('#2A2E38'),
          envMapIntensity: 0.6,
        }),
      ),
      // Pale warm alabaster marble / light travertine (#DDD5C7) harmonizing the central ring with the marble board
      ringInnerStone: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.travertineColumn.map,
          normalMap: this.textures.travertineColumn.normalMap,
          normalScale: new THREE.Vector2(0.35, 0.35),
          roughness: 0.42,
          metalness: 0.04,
          color: new THREE.Color('#DDD5C7'),
          envMapIntensity: 0.72,
        }),
      ),
      // Luminous brushed royal/antique gold frame (#E2BC64 bevels / #B88E38 mid-tone, roughness ~0.28-0.35, zero emissive)
      brushedGold: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.brushedGold.map,
          normalMap: this.textures.brushedGold.normalMap,
          normalScale: new THREE.Vector2(0.62, 0.62),
          roughnessMap: this.textures.brushedGold.roughnessMap,
          metalness: 0.85,
          roughness: 1.0,
          color: new THREE.Color('#f0d894'),
          envMapIntensity: 0.90,
        }),
      ),
      // Subtle dark gold patina (#6E511B) in recessed border molding grooves & filigree backing (zero emissive)
      goldGroovePatina: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.brushedGold.map,
          normalMap: this.textures.brushedGold.normalMap,
          normalScale: new THREE.Vector2(0.7, 0.7),
          metalness: 0.68,
          roughness: 0.52,
          color: new THREE.Color('#6E511B'),
          envMapIntensity: 0.70,
        }),
      ),
      inlaidAstrolabeGold,
    };

    // Shared procedural PBR material factories reused identically across Pillars, Archways & Braziers
    const sharedPillarMats = createTemplePillarMaterials(highFx, this.tracker);
    const sharedIvyMats = createIvyMaterials(this.tracker);
    this.sharedIvyMats = sharedIvyMats;

    // Apply Theme Pack material patches, optional custom board map, and GPU surface overlays
    const matSpec = this.theme.materials;
    if (
      matSpec.boardCustomMapUrl &&
      typeof window !== 'undefined' &&
      typeof Image !== 'undefined' &&
      !(typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
    ) {
      const customBoardTex = this.tracker.tex(
        new THREE.TextureLoader().load(matSpec.boardCustomMapUrl),
      );
      customBoardTex.colorSpace = THREE.SRGBColorSpace;
      customBoardTex.anisotropy = highFx ? 8 : 2;
      sharedMats.boardLimestone.map = customBoardTex;
    }

    applyMaterialPatch(sharedMats.boardLimestone, matSpec.boardLimestone);
    applyMaterialPatch(sharedMats.ruinLimestone, matSpec.ruinLimestone);
    applyMaterialPatch(sharedMats.cliffRock, matSpec.cliffRock);
    applyMaterialPatch(sharedMats.ringSlate, matSpec.ringSlate);
    applyMaterialPatch(sharedMats.ringInnerStone, matSpec.ringInnerStone);
    applyMaterialPatch(sharedMats.brushedGold, matSpec.brushedGold);
    applyMaterialPatch(sharedMats.goldGroovePatina, matSpec.goldGroovePatina);
    applyMaterialPatch(sharedMats.inlaidAstrolabeGold, matSpec.inlaidAstrolabeGold);
    applyMaterialPatch(sharedPillarMats.limestone, matSpec.pillarLimestone);
    applyMaterialPatch(sharedPillarMats.antiqueGold, matSpec.pillarGold);
    applyMaterialPatch(sharedIvyMats.leafMaterial, matSpec.ivyLeaf);
    applyMaterialPatch(sharedIvyMats.stemMaterial, matSpec.ivyStem);

    if (matSpec.surfaceOverlay) {
      applySurfaceOverlayToMaterial(sharedMats.boardLimestone, matSpec.surfaceOverlay, 'board');
      applySurfaceOverlayToMaterial(sharedMats.ruinLimestone, matSpec.surfaceOverlay, 'architecture');
      applySurfaceOverlayToMaterial(sharedMats.cliffRock, matSpec.surfaceOverlay, 'cliff');
      applySurfaceOverlayToMaterial(sharedPillarMats.limestone, matSpec.surfaceOverlay, 'architecture');
    }

    // Assemble all 6 dedicated modules cleanly in order
    this.vista = buildVistaBackdrop(
      this.tracker,
      highFx,
      1 - this.currentDayFactor,
      this.theme.vista,
    );
    this.floorAndCliff = buildTempleFloorAndCliff(
      this.tracker,
      sharedMats,
      this.textures,
      highFx,
      sharedPillarMats,
      sharedIvyMats,
      matSpec,
    );
    const ruins = buildClassicalRuins(
      this.tracker,
      sharedMats,
      this.textures,
      highFx,
      sharedPillarMats,
      sharedIvyMats,
    );
    this.braziers = buildBrazierProps(
      this.tracker,
      sharedMats,
      this.textures,
      highFx,
      sharedPillarMats,
      sharedIvyMats,
      this.mode,
      this.theme.braziers,
      matSpec,
    );
    const debrisAndFoliage = buildDebrisAndFoliage(
      this.tracker,
      sharedMats,
      this.textures,
      highFx,
      sharedPillarMats,
      sharedIvyMats,
      matSpec,
    );
    this.lightingAndFx = buildTempleLightingAndFX(
      this.tracker,
      this.textures,
      highFx,
      this.currentDayFactor,
      this.theme.lighting,
      this.theme.particles,
      cinematic,
    );

    this.fog = this.lightingAndFx.fog;

    this.root.add(
      this.vista.group,
      this.floorAndCliff.group,
      ruins,
      this.braziers.group,
      debrisAndFoliage,
      this.lightingAndFx.group,
    );

    if (this.theme.buildSeasonalProps) {
      this.seasonalProps = this.theme.buildSeasonalProps({
        tracker: this.tracker,
        highFx,
        compactGpu,
        initialDayFactor: this.currentDayFactor,
      });
      this.root.add(this.seasonalProps.group);
    }

    // Sync initial lighting, panorama crossfade, braziers & runes immediately
    this.syncFrame(0, 0);
  }

  public getTimeOfDay(): TempleTimeMode {
    return this.mode;
  }

  public setTimeOfDay(mode: TempleTimeMode, duration = 1.8): void {
    const target = mode === 'day' ? 1 : 0;
    this.mode = mode;
    if (duration <= 0.001) {
      this.currentDayFactor = target;
      this.startDayFactor = target;
      this.targetDayFactor = target;
      this.transitionDuration = 0;
      this.transitionElapsed = 0;
      this.syncFrame(0, 0);
      return;
    }
    this.startDayFactor = this.currentDayFactor;
    this.targetDayFactor = target;
    this.transitionElapsed = 0;
    this.transitionDuration = duration;
  }

  public syncCamera(camera: THREE.Camera): void {
    this.vista.syncToCamera(camera);
  }

  public update(deltaTime: number, elapsedTime: number, camera?: THREE.Camera): void {
    const dt = Math.min(Math.max(deltaTime, 0), 0.08);
    if (this.transitionDuration > 0 && this.transitionElapsed < this.transitionDuration) {
      this.transitionElapsed = Math.min(this.transitionDuration, this.transitionElapsed + dt);
      const t = this.transitionElapsed / this.transitionDuration;
      const ease = t * t * (3 - 2 * t);
      this.currentDayFactor = THREE.MathUtils.lerp(this.startDayFactor, this.targetDayFactor, ease);
    } else {
      this.currentDayFactor = this.targetDayFactor;
    }

    if (camera) {
      this.vista.syncToCamera(camera);
    }
    this.syncFrame(dt, elapsedTime);
  }

  public dispose(): void {
    this.vista.dispose();
    this.seasonalProps?.dispose?.();
    this.tracker.dispose();
    this.textures.dispose();
  }

  private syncFrame(dt: number, elapsedTime: number): void {
    const df = this.currentDayFactor;
    const nightMix = 1 - df;
    this.vista.setNightMix(nightMix, elapsedTime);
    this.sharedIvyMats.setWindTime(elapsedTime);
    this.braziers.update(dt, elapsedTime, df);
    this.lightingAndFx.update(
      dt,
      elapsedTime,
      df,
      this.floorAndCliff.gemMaterials,
      this.floorAndCliff.gemGlowMaterials,
      this.inlaidAstrolabeGold,
    );
    this.seasonalProps?.update(dt, elapsedTime, df);
  }
}

export function createTempleArena(options: TempleArenaOptions): TempleArenaManager {
  return new TempleArenaManager(options);
}

interface CachedTemplePoolEntry {
  key: string;
  manager: TempleArenaManager;
}

let cachedTemplePool: CachedTemplePoolEntry | null = null;

function buildTemplePoolKey(options: TempleArenaOptions): string {
  const highFx = options.highFx;
  const cinematic = options.cinematic ?? highFx;
  const compactGpu = options.compactGpu ?? false;
  const themeId = getTempleThemePack(options.themeId).id;
  return `${highFx ? 1 : 0}_${cinematic ? 1 : 0}_${compactGpu ? 1 : 0}_${themeId}`;
}

/**
 * Acquires a reusable TempleArenaManager keyed by quality tier & Theme Pack so
 * rematches and Lobby <-> Match round-trips skip rebuilding ~397k triangles of
 * procedural ruins/architecture (~400–1500 ms saved on CPU).
 */
export function acquireCachedTempleArena(
  options: TempleArenaOptions,
): { manager: TempleArenaManager; reused: boolean } {
  const key = buildTemplePoolKey(options);
  if (cachedTemplePool && cachedTemplePool.key === key) {
    cachedTemplePool.manager.setTimeOfDay(options.initialMode ?? 'day', 0);
    return { manager: cachedTemplePool.manager, reused: true };
  }
  if (cachedTemplePool) {
    cachedTemplePool.manager.dispose();
    cachedTemplePool = null;
  }
  const manager = new TempleArenaManager(options);
  cachedTemplePool = { key, manager };
  return { manager, reused: false };
}

/**
 * Releases an acquired TempleArenaManager back to the single-slot pool (detaching
 * its root Group without disposing GPU geometry/materials) or disposes it if superseded.
 */
export function releaseCachedTempleArena(manager: TempleArenaManager): void {
  if (manager.root.parent) {
    manager.root.parent.remove(manager.root);
  }
  if (cachedTemplePool?.manager !== manager) {
    manager.dispose();
  }
}

export function disposeCachedTempleArenas(): void {
  if (cachedTemplePool) {
    cachedTemplePool.manager.dispose();
    cachedTemplePool = null;
  }
}

export function getCachedTempleArenaPoolSize(): number {
  return cachedTemplePool ? 1 : 0;
}

/**
 * Releases all module-level cached procedural, geometry-template, pooled-scene & vista caches
 * across the 3D Temple arena. Called automatically when WebGL is disabled or context is lost
 * so match-to-match restarts reuse cached GPU resources instantaneously without leaking VRAM.
 */
export function disposeTempleProceduralCaches(): void {
  disposeCachedTempleArenas();
  disposeTempleTextureBundleCache();
  disposeTemplePillarTextureCache();
  disposeTempleCourtyardTextureCache();
  disposeTempleCliffTextureCache();
  disposeTempleBrazierTextureCache();
  disposeIvyTextureCache();
  disposeVistaTextureCache();
  disposeTempleBalustradeTemplateCache();
  disposeTempleArchwayTemplateCache();
}
