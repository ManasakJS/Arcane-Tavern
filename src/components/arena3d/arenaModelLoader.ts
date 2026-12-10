import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ArenaDioramaAssetDef } from './arenaDioramaRegistry';

export interface PreparedArenaMaterialEntry {
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  hasAuthoredEmissive: boolean;
  isNightLanternAccent: boolean;
}

const NIGHT_LANTERN_ACCENT_ASSETS = new Set<ArenaDioramaAssetDef['id']>([
  'sun_obelisk_marker',
  'astrolabe_compass_ring',
  'temple_pillar_broken',
  'heraldic_compass_banner',
  'angel_sanctuary_cliff',
  'field_shrine_pedestal',
]);

export interface PreparedArenaModel {
  assetId: ArenaDioramaAssetDef['id'];
  scene: THREE.Group;
  emissiveNight: boolean;
}

export interface ClonedArenaModel {
  scene: THREE.Group;
  materials: PreparedArenaMaterialEntry[];
  emissiveMaterials: PreparedArenaMaterialEntry[];
  meshes: THREE.Mesh[];
  dispose: () => void;
}

const modelCache = new Map<string, Promise<PreparedArenaModel | null>>();
const resolvedModels = new Set<PreparedArenaModel>();
let cacheGeneration = 0;
let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
  }
  return sharedLoader;
}

function disposeObjectResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) {
      geometries.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      materials.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const value of Object.values(record)) {
        if (value instanceof THREE.Texture) {
          textures.add(value);
        }
      }
    }
  });

  textures.forEach((tex) => tex.dispose());
  materials.forEach((mat) => mat.dispose());
  geometries.forEach((geo) => geo.dispose());
}

function applyStylizedMaterialPass(
  root: THREE.Object3D,
  asset: ArenaDioramaAssetDef,
): void {
  const [minRough, maxRough] =
    asset.materialClass === 'metal' ? [0.34, 0.48] : [0.62, 0.88];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      const rawRoughness = Number.isFinite(mat.roughness)
        ? mat.roughness
        : asset.materialClass === 'metal'
          ? 0.4
          : 0.78;
      mat.roughness = THREE.MathUtils.clamp(rawRoughness, minRough, maxRough);
      mat.envMapIntensity = 0.65;
      mat.needsUpdate = true;
    }
  });
}

function normalizeModelBounds(
  rawScene: THREE.Object3D,
  asset: ArenaDioramaAssetDef,
): THREE.Group | null {
  const normGroup = new THREE.Group();
  normGroup.add(rawScene);
  normGroup.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(normGroup);
  if (box.isEmpty()) {
    return null;
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const { width, height, depth } = asset.targetWorldBounds;
  const sx = size.x > 1e-5 ? width / size.x : 1;
  const sy = size.y > 1e-5 ? height / size.y : 1;
  const sz = size.z > 1e-5 ? depth / size.z : 1;

  normGroup.scale.set(sx, sy, sz);
  normGroup.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);

  const wrapper = new THREE.Group();
  wrapper.name = `arena-diorama-${asset.id}`;
  wrapper.add(normGroup);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

export function loadArenaModel(
  asset: ArenaDioramaAssetDef,
): Promise<PreparedArenaModel | null> {
  const existing = modelCache.get(asset.url);
  if (existing) {
    return existing;
  }

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  const generationAtStart = cacheGeneration;
  const promise = (async (): Promise<PreparedArenaModel | null> => {
    try {
      const loader = getLoader();
      const gltf = await loader.loadAsync(asset.url);
      if (generationAtStart !== cacheGeneration) {
        if (gltf?.scene) {
          disposeObjectResources(gltf.scene);
        }
        return null;
      }
      if (!gltf?.scene) {
        return null;
      }

      const normalized = normalizeModelBounds(gltf.scene, asset);
      if (!normalized) {
        disposeObjectResources(gltf.scene);
        return null;
      }

      applyStylizedMaterialPass(normalized, asset);

      const prepared: PreparedArenaModel = {
        assetId: asset.id,
        scene: normalized,
        emissiveNight: asset.emissiveNight,
      };
      resolvedModels.add(prepared);
      return prepared;
    } catch {
      return null;
    }
  })();

  modelCache.set(asset.url, promise);
  return promise;
}

export function clonePreparedArenaModel(
  prepared: PreparedArenaModel,
): ClonedArenaModel {
  const clonedScene = prepared.scene.clone(true);
  const materials: PreparedArenaMaterialEntry[] = [];
  const emissiveMaterials: PreparedArenaMaterialEntry[] = [];
  const meshes: THREE.Mesh[] = [];
  const clonedMaterialMap = new Map<THREE.Material, THREE.Material>();

  clonedScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    meshes.push(obj);

    const cloneMat = (src: THREE.Material): THREE.Material => {
      const cached = clonedMaterialMap.get(src);
      if (cached) return cached;
      const cloned = src.clone();
      clonedMaterialMap.set(src, cloned);

      if (cloned instanceof THREE.MeshStandardMaterial) {
        const hasAuthoredEmissive =
          Boolean(cloned.emissiveMap) ||
          cloned.emissive.r > 0.01 ||
          cloned.emissive.g > 0.01 ||
          cloned.emissive.b > 0.01;
        const isLanternAsset = NIGHT_LANTERN_ACCENT_ASSETS.has(prepared.assetId);
        const isNightLanternAccent =
          hasAuthoredEmissive || (prepared.emissiveNight && isLanternAsset);

        // Ensure fallback/toy emissive modulation is always texture-masked (never flat untextured wash)
        if (!cloned.emissiveMap && cloned.map) {
          cloned.emissiveMap = cloned.map;
          cloned.needsUpdate = true;
        }

        const entry: PreparedArenaMaterialEntry = {
          material: cloned,
          baseColor: cloned.color.clone(),
          baseEmissive: hasAuthoredEmissive
            ? cloned.emissive.clone()
            : isLanternAsset
              ? new THREE.Color('#f6c478')
              : new THREE.Color('#9bc2ff'),
          baseEmissiveIntensity: cloned.emissiveIntensity ?? 1,
          hasAuthoredEmissive,
          isNightLanternAccent,
        };
        materials.push(entry);
        emissiveMaterials.push(entry);
      }
      return cloned;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(cloneMat);
    } else if (obj.material) {
      obj.material = cloneMat(obj.material);
    }
  });

  return {
    scene: clonedScene,
    materials,
    emissiveMaterials,
    meshes,
    dispose: () => {
      clonedMaterialMap.forEach((mat) => mat.dispose());
      clonedMaterialMap.clear();
    },
  };
}

export function disposeArenaModelCache(): void {
  cacheGeneration += 1;
  modelCache.clear();
  resolvedModels.forEach((model) => {
    disposeObjectResources(model.scene);
  });
  resolvedModels.clear();
}
