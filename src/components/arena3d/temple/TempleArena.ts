import * as THREE from 'three';
import {
  createTempleTextureBundle,
  type TempleTextureBundle,
} from '../templeProceduralTextures';
import { buildVistaBackdrop, type VistaBackdropRig } from './VistaBackdrop';
import { buildTempleFloorAndCliff, type TempleFloorAndCliffRig } from './TempleFloorAndCliff';
import { buildClassicalRuins } from './ClassicalRuins';
import { buildBrazierProps, type BrazierPropsRig } from './BrazierProps';
import { buildDebrisAndFoliage } from './DebrisAndFoliage';
import { buildTempleLightingAndFX, type TempleLightingAndFxRig } from './TempleLightingAndFX';
import { createTemplePillarMaterials } from './TemplePillar';
import { createIvyMaterials } from './IvyVineBuilder';
import {
  TempleResourceTracker,
  type TempleArenaOptions,
  type TempleSharedMaterials,
  type TempleTimeMode,
} from './types';

export {
  isOutsidePlayableBoard,
  TEMPLE_BRAZIER_CORNERS,
  TEMPLE_RUIN_PLACEMENTS,
  type TempleArenaOptions,
  type TemplePlacementCheck,
  type TempleTimeMode,
} from './types';
export { VISTA_PANORAMA_PATHS } from './VistaBackdrop';

/**
 * Final Assembly Orchestrator: coordinates all 6 modular Temple Arena builders
 * (VistaBackdrop, TempleFloorAndCliff, ClassicalRuins, BrazierProps, DebrisAndFoliage,
 * TempleLightingAndFX) with synchronized Day <-> Night smooth transitions and clean disposal.
 */
export class TempleArenaManager {
  public readonly root = new THREE.Group();
  public readonly fog: THREE.FogExp2;

  private readonly tracker = new TempleResourceTracker();
  private readonly textures: TempleTextureBundle;
  private readonly vista: VistaBackdropRig;
  private readonly floorAndCliff: TempleFloorAndCliffRig;
  private readonly braziers: BrazierPropsRig;
  private readonly lightingAndFx: TempleLightingAndFxRig;
  private readonly inlaidAstrolabeGold: THREE.MeshStandardMaterial;

  private mode: TempleTimeMode;
  private currentDayFactor: number;
  private startDayFactor: number;
  private targetDayFactor: number;
  private transitionElapsed = 0;
  private transitionDuration = 0;

  constructor(options: TempleArenaOptions) {
    const highFx = options.highFx;
    this.mode = options.initialMode ?? 'day';
    this.currentDayFactor = this.mode === 'day' ? 1 : 0;
    this.startDayFactor = this.currentDayFactor;
    this.targetDayFactor = this.currentDayFactor;

    this.root.name = 'AbandonedTempleArena3D';
    this.textures = createTempleTextureBundle(highFx);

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
      courtyardStone: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.courtyardCobble.map,
          normalMap: this.textures.courtyardCobble.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughnessMap: this.textures.courtyardCobble.roughnessMap,
          roughness: 0.90,
          metalness: 0.03,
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
      // Preserved weathered antique bronze exclusively for outer corner brazier rims (untouched!)
      antiqueBronze: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.tarnishedBronze.map,
          normalMap: this.textures.tarnishedBronze.normalMap,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughnessMap: this.textures.tarnishedBronze.roughnessMap,
          metalness: 0.78,
          roughness: 0.38,
          color: new THREE.Color('#d8be8e'),
        }),
      ),
      bronzePatina: this.tracker.mat(
        new THREE.MeshStandardMaterial({
          map: this.textures.tarnishedBronze.map,
          normalMap: this.textures.tarnishedBronze.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          metalness: 0.58,
          roughness: 0.62,
          color: new THREE.Color('#4A3820'),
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

    // Assemble all 6 dedicated modules cleanly in order
    this.vista = buildVistaBackdrop(this.tracker, highFx, 1 - this.currentDayFactor);
    this.floorAndCliff = buildTempleFloorAndCliff(
      this.tracker,
      sharedMats,
      this.textures,
      highFx,
      sharedPillarMats,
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
    );
    const debrisAndFoliage = buildDebrisAndFoliage(this.tracker, sharedMats, this.textures, highFx);
    this.lightingAndFx = buildTempleLightingAndFX(
      this.tracker,
      this.textures,
      highFx,
      this.currentDayFactor,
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
    this.tracker.dispose();
    this.textures.dispose();
  }

  private syncFrame(dt: number, elapsedTime: number): void {
    const df = this.currentDayFactor;
    const nightMix = 1 - df;
    this.vista.setNightMix(nightMix, elapsedTime);
    this.braziers.update(dt, elapsedTime, df);
    this.lightingAndFx.update(
      dt,
      elapsedTime,
      df,
      this.floorAndCliff.gemMaterials,
      this.floorAndCliff.gemGlowMaterials,
      this.inlaidAstrolabeGold,
    );
  }
}

export function createTempleArena(options: TempleArenaOptions): TempleArenaManager {
  return new TempleArenaManager(options);
}
