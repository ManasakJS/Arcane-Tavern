import * as THREE from 'three';
import type { TempleResourceTracker } from './types';
import type { TempleVistaThemeSpec } from './themes/types';

const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export const VISTA_PANORAMA_PATHS = {
  day: `${PUBLIC_BASE}textures/temple_vista_day.webp`,
  night: `${PUBLIC_BASE}textures/temple_vista_night.webp`,
} as const;

const TEX_ASPECT = 2986 / 1280; // Exact 21:9 panorama aspect (~2.3328)
const PLANE_OVERSCAN = 1.08;
const DEFAULT_BACKDROP_DISTANCE = 160;

const VISTA_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Camera-aligned flat frustum-covering panoramic sky & canyon shader:
 * - Zero perspective bowing or curved top/bottom edge gaps on any viewport aspect ratio.
 * - Aspect-correct UV mapping preserves exact 1.000 circularity for the Full Moon & Sun.
 * - Top-anchored framing places the Sun/Moon cleanly in the upper-left open sky while
 *   jagged mountain peaks & misty canyon gorge rise directly above the rear balustrade.
 * - Seamless edge extension blends uv.y > 1.0 into zenith sky and uv.y < 0.0 into canyon mist.
 */
const VISTA_FRAGMENT = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform float uNightMix;
  uniform float uTime;
  uniform float uScreenAspect;
  uniform float uTexAspect;
  uniform float uZoom;
  uniform float uOffsetX;
  uniform float uOffsetY;
  uniform float uOverscan;
  uniform vec3 uDayZenith;
  uniform vec3 uNightZenith;
  uniform vec3 uDayMist;
  uniform vec3 uNightMist;

  varying vec2 vUv;

  void main() {
    // Convert overscanned plane UV -> exact viewport screen UV [0, 1] x [0, 1]
    vec2 screenUv = (vUv - 0.5) * uOverscan + 0.5;

    // Aspect-correct cover mapping: exact 1:1 square pixels (perfectly round Moon/Sun on 16:9, 16:10, 21:9)
    float spanX = 1.0 / max(uZoom, 1.0);
    float spanY = spanX * (uTexAspect / max(uScreenAspect, 0.25));

    // Top-anchored framing so mountains & sky remain locked across top ~25-30% on every aspect ratio
    vec2 texUv;
    texUv.x = 0.5 + uOffsetX + (screenUv.x - 0.5) * spanX;
    texUv.y = 1.0 + uOffsetY - (1.0 - screenUv.y) * spanY;

    vec2 safeUv = clamp(texUv, vec2(0.002), vec2(0.998));
    vec3 dayCol = texture2D(uDayMap, safeUv).rgb;
    vec3 nightCol = texture2D(uNightMap, safeUv).rgb;
    vec3 col = mix(dayCol, nightCol, uNightMix);

    // Seamless top zenith extension whenever computed uv.y > 1.0 (zero sharp seam)
    float topOver = smoothstep(0.985, 1.08, texUv.y);
    col = mix(col, mix(uDayZenith, uNightZenith, uNightMix), topOver);

    // Seamless bottom misty canyon fog extension whenever computed uv.y < 0.0 (zero cut or dark void)
    float mistWave = 0.012 * sin(safeUv.x * 12.0 + uTime * 0.22) + 0.008 * cos(safeUv.x * 21.0 - uTime * 0.16);
    float bottomMist = 1.0 - smoothstep(-0.04, 0.10 + mistWave, texUv.y);
    col = mix(col, mix(uDayMist, uNightMist, uNightMix), bottomMist * 0.92);

    // Defensive horizontal edge fade in case of extreme aspect ratios
    float sideOut = max(smoothstep(0.004, -0.04, texUv.x), smoothstep(0.996, 1.04, texUv.x));
    col = mix(col, mix(uDayMist, uNightMist, uNightMix) * 0.85, sideOut * 0.65);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface VistaBackdropRig {
  group: THREE.Group;
  planeMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  setNightMix: (nightMix: number, elapsedTime: number) => void;
  syncToCamera: (camera: THREE.Camera) => void;
  dispose: () => void;
}

const vistaTextureCache = new Map<string, THREE.Texture>();

function getOrLoadVistaTexture(path: string, highFx: boolean): THREE.Texture {
  const cached = vistaTextureCache.get(path);
  if (cached) {
    cached.anisotropy = Math.max(cached.anisotropy, highFx ? 4 : 2);
    return cached;
  }
  const loader = new THREE.TextureLoader();
  const tex = loader.load(path);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = highFx ? 4 : 2;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  vistaTextureCache.set(path, tex);
  return tex;
}

export function prefetchVistaTexture(path: string, highFx = true): void {
  if (!isBrowserWithImages()) return;
  getOrLoadVistaTexture(path, highFx);
}

export function disposeVistaTextureCache(): void {
  for (const tex of vistaTextureCache.values()) {
    tex.dispose();
  }
  vistaTextureCache.clear();
}

export function getVistaTextureCacheSize(): number {
  return vistaTextureCache.size;
}

function isBrowserWithImages(): boolean {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

function createFallbackSkyTex(r: number, g: number, b: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Module 1: Camera-Aligned Flat Frustum-Covering Panoramic Day/Night Backdrop.
 * Places a single flat PlaneGeometry(1, 1) strictly perpendicular to the camera at distance d = 160,
 * dynamically sized to cover the exact camera frustum (including custom projection offsets) with
 * 1.08x overscan, eliminating 100% of curved cylinder seams while preserving exact 21:9 aspect ratio.
 */
export function buildVistaBackdrop(
  tracker: TempleResourceTracker,
  highFx: boolean,
  initialNightMix: number,
  vistaSpec?: TempleVistaThemeSpec,
): VistaBackdropRig {
  const group = new THREE.Group();
  group.name = 'TempleVistaBackdrop';

  const dayPath = vistaSpec?.dayPath ?? VISTA_PANORAMA_PATHS.day;
  const nightPath = vistaSpec?.nightPath ?? VISTA_PANORAMA_PATHS.night;
  const texAspect = vistaSpec?.texAspect ?? TEX_ASPECT;
  const zoom = vistaSpec?.zoom ?? 1.22;
  const offsetX = vistaSpec?.offsetX ?? 0.082;
  const offsetY = vistaSpec?.offsetY ?? -0.22;
  const dayZenith = vistaSpec?.dayZenith ?? [0.29, 0.38, 0.53];
  const nightZenith = vistaSpec?.nightZenith ?? [0.035, 0.06, 0.14];
  const dayMist = vistaSpec?.dayMist ?? [0.84, 0.72, 0.60];
  const nightMist = vistaSpec?.nightMist ?? [0.09, 0.15, 0.27];
  const fbDay = vistaSpec?.fallbackDayRgb ?? [238, 182, 134];
  const fbNight = vistaSpec?.fallbackNightRgb ?? [20, 32, 62];

  let dayMap: THREE.Texture;
  let nightMap: THREE.Texture;
  const canLoadImages = isBrowserWithImages();
  const startInNight = initialNightMix > 0.5;
  let dayLoaded = !canLoadImages || !startInNight;
  let nightLoaded = !canLoadImages || startInNight;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  if (canLoadImages) {
    // Load ONLY the initial active time-of-day vista immediately; defer the opposite vista
    // so initial map load skips downloading a second ~0.8–2.0 MB panorama before Frame 1.
    if (startInNight) {
      dayMap = tracker.tex(createFallbackSkyTex(fbDay[0], fbDay[1], fbDay[2]));
      nightMap = getOrLoadVistaTexture(nightPath, highFx);
    } else {
      dayMap = getOrLoadVistaTexture(dayPath, highFx);
      nightMap = tracker.tex(createFallbackSkyTex(fbNight[0], fbNight[1], fbNight[2]));
    }
  } else {
    dayMap = tracker.tex(createFallbackSkyTex(fbDay[0], fbDay[1], fbDay[2]));
    nightMap = tracker.tex(createFallbackSkyTex(fbNight[0], fbNight[1], fbNight[2]));
  }

  const planeGeo = tracker.geo(new THREE.PlaneGeometry(1, 1));
  const mat = tracker.mat(
    new THREE.ShaderMaterial({
      uniforms: {
        uDayMap: { value: dayMap },
        uNightMap: { value: nightMap },
        uNightMix: { value: initialNightMix },
        uTime: { value: 0 },
        uScreenAspect: { value: 16 / 9 },
        uTexAspect: { value: texAspect },
        uZoom: { value: zoom },
        uOffsetX: { value: offsetX },
        uOffsetY: { value: offsetY },
        uOverscan: { value: PLANE_OVERSCAN },
        uDayZenith: { value: new THREE.Vector3(dayZenith[0], dayZenith[1], dayZenith[2]) },
        uNightZenith: { value: new THREE.Vector3(nightZenith[0], nightZenith[1], nightZenith[2]) },
        uDayMist: { value: new THREE.Vector3(dayMist[0], dayMist[1], dayMist[2]) },
        uNightMist: { value: new THREE.Vector3(nightMist[0], nightMist[1], nightMist[2]) },
      },
      vertexShader: VISTA_VERTEX,
      fragmentShader: VISTA_FRAGMENT,
      depthWrite: false,
      depthTest: true,
      fog: false,
    }),
  );

  const planeMesh = new THREE.Mesh(planeGeo, mat);
  planeMesh.name = 'PanoramicVistaPlane';
  planeMesh.renderOrder = -100;
  planeMesh.frustumCulled = false;

  // Sensible default placement facing the standard gameplay camera before first syncToCamera()
  planeMesh.position.set(0, -108, -97);
  planeMesh.rotation.set(THREE.MathUtils.degToRad(-48), 0, 0);
  planeMesh.scale.set(230, 130, 1);
  group.add(planeMesh);

  // Pre-allocated scratch vectors (zero per-frame GC allocations)
  const vBL = new THREE.Vector3();
  const vTR = new THREE.Vector3();
  const vCenter = new THREE.Vector3();

  const syncToCamera = (camera: THREE.Camera) => {
    const persp = camera as THREE.PerspectiveCamera;
    const isPersp = Boolean(persp && persp.isPerspectiveCamera);
    const far = isPersp && Number.isFinite(persp.far) ? persp.far : 260;
    // Stay well behind all temple ruins (~20u) and comfortably inside camera.far
    const d = Math.min(DEFAULT_BACKDROP_DISTANCE, Math.max(40, far * 0.72));

    camera.updateMatrixWorld();

    let frustumWidth = 220;
    let frustumHeight = 124;
    let cx = 0;
    let cy = 0;

    // Extract exact frustum bounds at camera-space z = -d via projectionMatrixInverse.
    // This handles BOTH standard PerspectiveCamera AND ArenaGroundLayout's shifted projectionMatrix!
    vBL.set(-1, -1, 0).applyMatrix4(camera.projectionMatrixInverse);
    vTR.set(1, 1, 0).applyMatrix4(camera.projectionMatrixInverse);

    if (
      Number.isFinite(vBL.z) &&
      Number.isFinite(vTR.z) &&
      vBL.z < -1e-4 &&
      vTR.z < -1e-4
    ) {
      const scaleBL = -d / vBL.z;
      const scaleTR = -d / vTR.z;
      const xMin = vBL.x * scaleBL;
      const yMin = vBL.y * scaleBL;
      const xMax = vTR.x * scaleTR;
      const yMax = vTR.y * scaleTR;
      frustumWidth = Math.abs(xMax - xMin);
      frustumHeight = Math.abs(yMax - yMin);
      cx = (xMin + xMax) * 0.5;
      cy = (yMin + yMax) * 0.5;
    } else if (isPersp) {
      const vFov = THREE.MathUtils.degToRad(persp.fov || 41);
      frustumHeight = 2 * Math.tan(vFov * 0.5) * d;
      frustumWidth = frustumHeight * (persp.aspect || 16 / 9);
      cx = 0;
      cy = 0;
    }

    if (frustumWidth > 1e-3 && frustumHeight > 1e-3) {
      vCenter.set(cx, cy, -d).applyMatrix4(camera.matrixWorld);
      planeMesh.position.copy(vCenter);
      planeMesh.quaternion.copy(camera.quaternion);
      planeMesh.scale.set(frustumWidth * PLANE_OVERSCAN, frustumHeight * PLANE_OVERSCAN, 1);
      mat.uniforms.uScreenAspect.value = frustumWidth / frustumHeight;
    }
  };

  const ensureOppositeLoaded = () => {
    if (disposed || !canLoadImages) return;
    if (!nightLoaded) {
      nightLoaded = true;
      mat.uniforms.uNightMap.value = getOrLoadVistaTexture(nightPath, highFx);
    }
    if (!dayLoaded) {
      dayLoaded = true;
      mat.uniforms.uDayMap.value = getOrLoadVistaTexture(dayPath, highFx);
    }
  };

  if (canLoadImages && (!dayLoaded || !nightLoaded)) {
    idleTimer = setTimeout(() => {
      idleTimer = null;
      ensureOppositeLoaded();
    }, 1500);
  }

  return {
    group,
    planeMesh,
    setNightMix: (nightMix: number, elapsedTime: number) => {
      if (canLoadImages && ((nightMix > 0.01 && !nightLoaded) || (nightMix < 0.99 && !dayLoaded))) {
        ensureOppositeLoaded();
      }
      mat.uniforms.uNightMix.value = nightMix;
      mat.uniforms.uTime.value = elapsedTime;
    },
    syncToCamera,
    dispose: () => {
      disposed = true;
      if (idleTimer !== null) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
    },
  };
}
