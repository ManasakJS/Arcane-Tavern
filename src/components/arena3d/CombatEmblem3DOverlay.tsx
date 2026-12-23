import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useViewportMode } from '@/hooks/useViewportMode';
import { useGameStore } from '@/store/useGameStore';
import { getGuardAnchor, vfxBus, vfxClock } from '@/vfx';
import type { Point, VfxCommand } from '@/vfx/types';
import {
  buildEmblemRig,
  createEmblemGeometryLibrary,
  EMBLEM_PALETTES,
  resolveBladeCoreColor,
  resolveEmblemKindForStatus,
  shouldSpawnCombatEmblem,
  type EmblemKind,
  type EmblemVisualRig,
} from './combatEmblem3dFactory';
import { computeComboStaggerDelay, computeCrowdOpacityScale } from './combatVfxShaders';

interface ActiveEmblem {
  kind: EmblemKind;
  poolKey: string;
  rig: EmblemVisualRig;
  halo: THREE.Mesh;
  haloMat: THREE.ShaderMaterial;
  screenPt: Point;
  age: number;
  delay: number;
  duration: number;
  baseScale: number;
  burstSpawned: boolean;
}

interface ForegroundParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  size: number;
  color: THREE.Color;
}

const MAX_ACTIVE_EMBLEMS = 10;
const MAX_FG_PARTICLES = 64;
const CAMERA_Z = 10;
const CAMERA_FOV = 34;
const TMP_DUMMY = new THREE.Object3D();

const HALO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float core = exp(-r * r * 5.2);
    float outer = exp(-r * r * 1.9) * 0.42;
    float alpha = (core + outer) * uOpacity * 0.62;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(uColor * (1.2 + core * 0.7), alpha);
  }
`;

/**
 * Generates a lightweight procedural Studio IBL environment map via PMREMGenerator
 * so beveled gold/steel 3D emblems reflect rich studio specular highlights.
 */
function createStudioEnvironmentRT(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x162238);

    const panelGeo = new THREE.PlaneGeometry(8, 5);
    const makePanel = (hex: number, pos: [number, number, number], look: [number, number, number]) => {
      const mat = new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(panelGeo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.lookAt(look[0], look[1], look[2]);
      envScene.add(mesh);
      return mat;
    };

    const mats = [
      makePanel(0xfff6de, [0, 7, 4], [0, 0, 0]),    // Overhead warm softbox
      makePanel(0x7dd3fc, [-8, 3, 2], [0, 0, 0]),   // Cool cyan left rim
      makePanel(0xffd84d, [8, 2, 3], [0, 0, 0]),    // Warm gold right key
      makePanel(0x38bdf8, [0, -6, 3], [0, 0, 0]),   // Subtle cool floor bounce
    ];

    const rt = pmrem.fromScene(envScene, 0.04);
    panelGeo.dispose();
    mats.forEach((m) => m.dispose());
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}

export function screenPointToOverlayWorld(
  pt: Point,
  viewportW: number,
  viewportH: number,
  camera: THREE.PerspectiveCamera,
): { x: number; y: number } {
  if (viewportW <= 0 || viewportH <= 0) return { x: 0, y: 0 };
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * CAMERA_Z;
  const halfW = halfH * (viewportW / viewportH);
  const nx = (pt.x / viewportW) * 2 - 1;
  const ny = -((pt.y / viewportH) * 2 - 1);
  return { x: nx * halfW, y: ny * halfH };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/**
 * Foreground 3D AAA Emblem & Prop VFX Layer (`z-[41]`, `pointer-events-none`).
 * Renders sculpted, PMREM-lit PBR 3D emblems with soft additive glow halos, foreground
 * micro-particles, and smart 45ms combo stagger directly in front of DOM cards.
 * Uses an on-demand RAF loop (0% GPU/CPU cost when idle) and auto-disables on Low FX / Mobile.
 */
export const CombatEmblem3DOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxQuality = useGameStore((s) => s.settings.fxQuality) ?? 'high';
  const vfxPreset = useGameStore((s) => s.settings.vfxPreset) ?? 'balanced';
  const { isMobile, isTouch } = useViewportMode();
  const enabled =
    fxQuality === 'high' &&
    vfxPreset !== 'minimal' &&
    !(isMobile && isTouch) &&
    !prefersReducedMotion();

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        depth: true,
        stencil: false,
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;

    const scene = new THREE.Scene();
    const envRT = createStudioEnvironmentRT(renderer);
    if (envRT) {
      scene.environment = envRT.texture;
    }

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.5, 40);
    camera.position.set(0, 0, CAMERA_Z);
    camera.lookAt(0, 0, 0);

    // Studio 3-point lighting complementing the PMREM IBL
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.72);
    const keyLight = new THREE.DirectionalLight(0xfff5db, 2.5);
    keyLight.position.set(4.5, 6.5, 7.5);
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.85);
    rimLight.position.set(-5.5, 3.0, -4.5);
    const bottomFill = new THREE.DirectionalLight(0xfde68a, 0.85);
    bottomFill.position.set(0, -5.0, 4.0);
    scene.add(ambient, keyLight, rimLight, bottomFill);

    const geoLib = createEmblemGeometryLibrary();
    const haloGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const fgParticleGeo = new THREE.OctahedronGeometry(0.065, 0);
    const fgParticleMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const fgParticleInst = new THREE.InstancedMesh(fgParticleGeo, fgParticleMat, MAX_FG_PARTICLES);
    fgParticleInst.frustumCulled = false;
    scene.add(fgParticleInst);

    const fgParticles: ForegroundParticle[] = Array.from({ length: MAX_FG_PARTICLES }, () => ({
      active: false,
      age: 0,
      life: 0.5,
      x: 0,
      y: -30,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      size: 1,
      color: new THREE.Color('#ffffff'),
    }));
    let nextFgParticle = 0;

    const active: ActiveEmblem[] = [];
    // R12: Pool rigs + halo materials by (kind, accentColor) to avoid per-spawn shader/material allocations
    const rigPool = new Map<string, Array<{ rig: EmblemVisualRig; halo: THREE.Mesh; haloMat: THREE.ShaderMaterial }>>();
    const MAX_POOL_PER_KEY = 4;

    let viewportW = window.innerWidth;
    let viewportH = window.innerHeight;
    let contextLost = false;
    let rafId: number | null = null;
    let lastTs = 0;
    let lastSpawnTs = 0;
    let burstCounter = 0;

    const resize = () => {
      if (!renderer || contextLost) return;
      viewportW = window.innerWidth;
      viewportH = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(viewportW, viewportH, false);
      camera.aspect = viewportW / Math.max(1, viewportH);
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const emitForegroundBurst = (kind: EmblemKind, x: number, y: number, scale: number) => {
      const pal = EMBLEM_PALETTES[kind];
      const count = kind === 'aegis_shield' || kind === 'ice_cage' ? 12 : 8;
      for (let i = 0; i < count; i += 1) {
        const idx = nextFgParticle;
        nextFgParticle = (idx + 1) % MAX_FG_PARTICLES;
        const p = fgParticles[idx];
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        p.active = true;
        p.age = 0;
        p.life = 0.42 + Math.random() * 0.32;
        p.x = x + Math.cos(ang) * 0.22 * scale;
        p.y = y + Math.sin(ang) * 0.22 * scale;
        p.z = 0.35;

        if (kind === 'empower_crest' || kind === 'heal_cross') {
          // Smooth upward floating sparkles
          p.vx = Math.cos(ang) * (0.45 + Math.random() * 0.55) * scale;
          p.vy = (1.35 + Math.random() * 1.4) * scale;
          p.vz = 0;
          p.gravity = -0.35;
        } else if (kind === 'ice_cage') {
          // Crisp frost snowflakes drifting outward and gently settling
          p.vx = Math.cos(ang) * (1.2 + Math.random() * 1.2) * scale;
          p.vy = (0.35 + Math.random() * 0.9) * scale;
          p.vz = 0.1;
          p.gravity = 1.6;
        } else if (kind === 'water_splash') {
          // Arcing water mist droplets
          p.vx = Math.cos(ang) * (1.3 + Math.random() * 1.1) * scale;
          p.vy = (1.1 + Math.random() * 1.3) * scale;
          p.vz = 0.1;
          p.gravity = 4.8;
        } else {
          // Crisp radial metallic/fiery sparks (aegis_shield, warblade, status)
          const spd = (1.5 + Math.random() * 1.8) * scale;
          p.vx = Math.cos(ang) * spd;
          p.vy = Math.sin(ang) * spd;
          p.vz = 0.2;
          p.gravity = 2.4;
        }
        p.size = (0.65 + Math.random() * 0.7) * scale;
        p.color.setHex(i % 2 === 0 ? pal.trim : pal.glow);
      }
    };

    const releaseEmblem = (item: ActiveEmblem) => {
      scene.remove(item.rig.root);
      scene.remove(item.halo);
      item.rig.root.visible = false;
      item.halo.visible = false;
      const bucket = rigPool.get(item.poolKey);
      if (bucket && bucket.length < MAX_POOL_PER_KEY) {
        bucket.push({ rig: item.rig, halo: item.halo, haloMat: item.haloMat });
      } else if (!bucket) {
        rigPool.set(item.poolKey, [{ rig: item.rig, halo: item.halo, haloMat: item.haloMat }]);
      } else {
        item.rig.materials.forEach((m) => m.dispose());
        item.haloMat.dispose();
      }
    };

    const disposePool = () => {
      for (const bucket of rigPool.values()) {
        for (const entry of bucket) {
          entry.rig.materials.forEach((m) => m.dispose());
          entry.haloMat.dispose();
        }
      }
      rigPool.clear();
    };

    const clearAll = () => {
      while (active.length > 0) {
        const item = active.pop();
        if (item) releaseEmblem(item);
      }
      for (let i = 0; i < MAX_FG_PARTICLES; i += 1) {
        fgParticles[i].active = false;
      }
      if (renderer && !contextLost) {
        renderer.clear();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    const onContextRestored = () => {
      contextLost = false;
      resize();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const tick = (ts: number) => {
      rafId = null;
      if (contextLost || !renderer) return;
      const rawDt = lastTs > 0 ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
      const dt = rawDt * vfxClock.getTimeScale(ts);
      lastTs = ts;

      const crowdScale = computeCrowdOpacityScale(active.length) * (vfxClock.isReduceFlashes() ? 0.8 : 1.0);

      for (let i = active.length - 1; i >= 0; i -= 1) {
        const item = active[i];
        if (item.delay > 0) {
          item.delay -= rawDt;
          item.rig.root.visible = false;
          item.halo.visible = false;
          continue;
        }

        item.age += dt;
        if (item.age >= item.duration) {
          releaseEmblem(item);
          active.splice(i, 1);
          continue;
        }

        const t = item.age / item.duration;
        const pos = screenPointToOverlayWorld(item.screenPt, viewportW, viewportH, camera);
        if (!item.burstSpawned) {
          item.burstSpawned = true;
          emitForegroundBurst(item.kind, pos.x, pos.y, item.baseScale);
        }

        const fadeOut = 1 - THREE.MathUtils.smoothstep(t, 0.66, 1.0);
        const fadeIn = THREE.MathUtils.smoothstep(t, 0.0, 0.11);
        const alpha = fadeIn * fadeOut * crowdScale;

        const root = item.rig.root;
        root.visible = true;
        item.halo.visible = true;
        const s = item.baseScale;

        if (item.kind === 'aegis_shield') {
          const slam = Math.min(1, t / 0.18);
          const overshoot = slam < 1 ? 1.38 - 0.38 * Math.pow(slam, 0.6) : 1.0 + Math.sin((t - 0.18) * 14) * 0.03 * fadeOut;
          const zPop = (1 - slam) * 2.2;
          root.position.set(pos.x, pos.y + t * 0.25, zPop);
          root.scale.setScalar(s * overshoot);
          root.rotation.set(0.08 * Math.sin(t * 6), Math.sin(t * Math.PI * 1.4) * 0.35, 0);
          if (item.rig.orbitRing) item.rig.orbitRing.rotation.z = item.age * 4.5;
        } else if (item.kind === 'warblade') {
          const plunge = 1 - Math.pow(1 - Math.min(1, t / 0.22), 3);
          const dropY = (1 - plunge) * 2.15;
          root.position.set(pos.x + (1 - plunge) * 0.85, pos.y + dropY, 0.4);
          root.scale.setScalar(s * (0.9 + 0.15 * plunge));
          root.rotation.set(0.15, Math.sin(t * 8) * 0.18, -0.45);
        } else if (item.kind === 'empower_crest' || item.kind === 'heal_cross') {
          const rise = -0.35 + t * 1.25;
          const pop = THREE.MathUtils.smoothstep(t, 0, 0.15);
          root.position.set(pos.x, pos.y + rise, 0.2);
          root.scale.setScalar(s * (0.72 + 0.34 * pop));
          root.rotation.set(0.06, item.age * (item.kind === 'heal_cross' ? 2.2 : 1.15), 0);
          if (item.rig.orbitRing) item.rig.orbitRing.rotation.z = -item.age * 3.2;
        } else if (item.kind === 'ice_cage') {
          const snap = 1 - Math.pow(1 - Math.min(1, t / 0.17), 3);
          root.position.set(pos.x, pos.y, 0.25);
          root.scale.setScalar(s * (0.82 + 0.28 * snap));
          root.rotation.set(0.08, Math.sin(t * Math.PI) * 0.16, 0);
          if (item.rig.spiresGroup) {
            item.rig.spiresGroup.scale.set(1.16 - 0.16 * snap, 0.35 + 0.72 * snap, 1);
          }
          if (item.rig.orbitRing) {
            item.rig.orbitRing.rotation.z = item.age * 0.95;
            item.rig.orbitRing.scale.setScalar(0.92 + 0.28 * snap);
          }
        } else if (item.kind === 'water_splash') {
          const fallT = Math.min(1, t / 0.26);
          const splashT = Math.max(0, (t - 0.24) / 0.76);
          root.position.set(pos.x, pos.y, 0.25);
          root.scale.setScalar(s);
          root.rotation.set(0, 0, 0);
          if (item.rig.coreMesh) {
            const dropY = (1 - fallT * fallT) * 1.45;
            const squash = splashT > 0 ? Math.max(0.01, 1 - splashT * 2.2) : 1;
            item.rig.coreMesh.position.set(0, dropY, 0);
            item.rig.coreMesh.scale.set(1.0 + (1 - squash) * 0.45, squash * 1.08, 1.0);
            item.rig.coreMesh.visible = squash > 0.04;
          }
          if (item.rig.splashGroup) {
            item.rig.splashGroup.visible = splashT > 0;
            const spread = 0.4 + splashT * 1.65;
            const arcY = Math.sin(splashT * Math.PI) * 0.45;
            item.rig.splashGroup.position.set(0, arcY, 0);
            item.rig.splashGroup.scale.set(spread, spread * (1 - splashT * 0.35), 1);
          }
          if (item.rig.orbitRing) {
            item.rig.orbitRing.visible = splashT > 0;
            item.rig.orbitRing.scale.setScalar(0.45 + splashT * 1.35);
          }
        } else if (item.kind === 'necro_seal') {
          // Carved 3D Skull: dramatic rise + punch-in + eerie floating tilt + glowing soul ring
          const punch = 1 - Math.pow(1 - Math.min(1, t / 0.18), 3);
          const overshoot = punch < 1 ? 0.55 + 0.58 * punch : 1.0 + Math.sin((t - 0.18) * 9) * 0.04;
          root.position.set(pos.x, pos.y - 0.30 + t * 0.85, 0.28);
          root.scale.setScalar(s * overshoot);
          root.rotation.set(0.08, Math.sin(t * Math.PI * 1.15) * 0.26, Math.sin(t * 7.5) * 0.09);
          if (item.rig.orbitRing) {
            item.rig.orbitRing.rotation.z = -item.age * 3.8;
          }
        } else {
          const pop = Math.min(1, t / 0.18);
          root.position.set(pos.x, pos.y + t * 0.35, 0.2);
          root.scale.setScalar(s * (0.65 + 0.4 * Math.sin(pop * Math.PI * 0.5)));
          root.rotation.set(0.1, item.age * 2.1, 0);
          if (item.rig.orbitRing) item.rig.orbitRing.rotation.z = -item.age * 3.4;
        }

        // Update soft additive glow halo right behind the 3D emblem
        item.halo.position.set(root.position.x, root.position.y, -0.35);
        item.halo.scale.setScalar(s * (1.25 + 0.25 * Math.sin(t * Math.PI)));
        item.haloMat.uniforms.uOpacity.value = alpha * 0.85;

        for (let m = 0; m < item.rig.materials.length; m += 1) {
          item.rig.materials[m].opacity = alpha;
        }
        if (item.rig.shaderMaterials) {
          for (let sm = 0; sm < item.rig.shaderMaterials.length; sm += 1) {
            const sh = item.rig.shaderMaterials[sm];
            sh.uniforms.uOpacity.value = alpha;
            sh.uniforms.uShimmer.value = item.age;
          }
        }
      }

      // Step zero-alloc foreground micro-particles
      let anyFgParticle = false;
      for (let i = 0; i < MAX_FG_PARTICLES; i += 1) {
        const p = fgParticles[i];
        if (!p.active) {
          TMP_DUMMY.position.set(0, -30, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          fgParticleInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          TMP_DUMMY.position.set(0, -30, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          fgParticleInst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }
        anyFgParticle = true;
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const lifeRem = 1 - p.age / p.life;
        TMP_DUMMY.position.set(p.x, p.y, p.z);
        TMP_DUMMY.rotation.set(p.age * 7, p.age * 10, 0);
        TMP_DUMMY.scale.setScalar(p.size * lifeRem);
        TMP_DUMMY.updateMatrix();
        fgParticleInst.setMatrixAt(i, TMP_DUMMY.matrix);
        fgParticleInst.setColorAt(i, p.color);
      }
      fgParticleInst.instanceMatrix.needsUpdate = true;
      if (anyFgParticle && fgParticleInst.instanceColor) {
        fgParticleInst.instanceColor.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (active.length > 0 || anyFgParticle) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTs = 0;
        renderer.clear();
      }
    };

    const wake = () => {
      if (rafId === null && !contextLost && active.length > 0) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const spawnEmblem = (
      kind: EmblemKind,
      screenPt: Point,
      duration = 0.85,
      baseScale = 0.72,
      accentColor?: number,
    ) => {
      if (document.hidden || contextLost) return;
      if (active.length >= MAX_ACTIVE_EMBLEMS) {
        const oldest = active.shift();
        if (oldest) releaseEmblem(oldest);
      }

      // Smart 45ms cascade stagger when multiple emblems fire within 90ms
      const now = performance.now();
      if (now - lastSpawnTs < 90) {
        burstCounter += 1;
      } else {
        burstCounter = 0;
      }
      lastSpawnTs = now;
      const delay = computeComboStaggerDelay(burstCounter);

      // R6: Shift emblem upward ~18% of card height so it frames card art without covering ATK/HP stat badges
      const shiftedPt: Point = {
        x: screenPt.x,
        y: Math.max(24, screenPt.y - 22),
      };

      const poolKey = `${kind}:${accentColor ?? 'default'}`;
      const pooled = rigPool.get(poolKey)?.pop();
      let rig: EmblemVisualRig;
      let halo: THREE.Mesh;
      let haloMat: THREE.ShaderMaterial;

      if (pooled) {
        rig = pooled.rig;
        halo = pooled.halo;
        haloMat = pooled.haloMat;
        haloMat.uniforms.uOpacity.value = 0;
      } else {
        rig = buildEmblemRig(kind, geoLib, accentColor);
        const pal = EMBLEM_PALETTES[kind];
        haloMat = new THREE.ShaderMaterial({
          vertexShader: HALO_VERTEX,
          fragmentShader: HALO_FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uOpacity: { value: 0 },
            uColor: { value: new THREE.Color(accentColor ?? pal.glow) },
          },
        });
        halo = new THREE.Mesh(haloGeo, haloMat);
      }

      halo.visible = delay <= 0;
      rig.root.visible = delay <= 0;

      scene.add(halo);
      scene.add(rig.root);
      active.push({
        kind,
        poolKey,
        rig,
        halo,
        haloMat,
        screenPt: shiftedPt,
        age: 0,
        delay,
        duration,
        baseScale,
        burstSpawned: false,
      });
      wake();
    };

    const unsubBus = vfxBus.subscribe((cmd: VfxCommand) => {
      if (cmd.type === 'CLEAR_ALL') {
        clearAll();
        return;
      }
      // R2: Gate 3D foreground emblems to high-signal moments
      if (!shouldSpawnCombatEmblem(cmd, vfxClock.getPreset())) {
        return;
      }
      switch (cmd.type) {
        case 'ARMOR_SHIELD':
          spawnEmblem('aegis_shield', cmd.at, 0.88, (cmd.amount ?? 1) >= 3 ? 0.84 : 0.72);
          break;
        case 'BUFF_RING':
          spawnEmblem('empower_crest', cmd.at, 0.8, 0.52);
          break;
        case 'HEAL_MOTES':
          spawnEmblem('heal_cross', cmd.at, 0.84, 0.52);
          break;
        case 'COLOR_STRIKE': {
          const elem = cmd.color === 'RED' ? 'fire' : cmd.color === 'BLUE' ? 'frost' : cmd.color === 'BLACK' ? 'shadow' : cmd.color === 'GREEN' ? 'nature' : cmd.color === 'WHITE' ? 'holy' : cmd.color === 'YELLOW' ? 'gold' : 'arcane';
          spawnEmblem('warblade', cmd.to, 0.62, 0.78, resolveBladeCoreColor(elem));
          break;
        }
        case 'STATUS_PROC': {
          const emblemKind = resolveEmblemKindForStatus(cmd.status);
          const dur = emblemKind === 'ice_cage' ? 0.96 : emblemKind === 'water_splash' ? 0.78 : 0.82;
          const sc = emblemKind === 'ice_cage' ? 0.58 : emblemKind === 'water_splash' ? 0.48 : 0.44;
          spawnEmblem(emblemKind, cmd.at, dur, sc);
          break;
        }
        case 'REANIMATE_RISE': {
          // Carved 3D Skull with elemental glowing eyes (neon violet for Black/Shadow, card element on Final Trigger)
          const eyeColor = resolveBladeCoreColor(cmd.element ?? 'shadow');
          spawnEmblem('necro_seal', cmd.at, 0.92, 0.56, eyeColor);
          break;
        }
        default:
          break;
      }
    });

    // Replace flat 2D GuardCrestFx on armor-absorbed hits with sculpted 3D Aegis Shield!
    const unsubGuard = useGameStore.subscribe((next, previous) => {
      if (next.gameState?.matchId !== previous.gameState?.matchId) {
        clearAll();
        return;
      }
      if (document.hidden || next.damagedTargets === previous.damagedTargets) return;
      for (const event of next.damagedTargets) {
        if (event.kind !== 'guard' || previous.damagedTargets.some(({ id }) => id === event.id)) continue;
        const at = getGuardAnchor(event.target);
        if (at) {
          spawnEmblem('aegis_shield', at, 0.78, 0.74);
        }
      }
    });

    return () => {
      unsubBus();
      unsubGuard();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (rafId !== null) cancelAnimationFrame(rafId);
      clearAll();
      disposePool();
      haloGeo.dispose();
      fgParticleGeo.dispose();
      fgParticleMat.dispose();
      geoLib.dispose();
      envRT?.dispose();
      renderer?.dispose();
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-combat-emblem-3d="true"
      className="pointer-events-none fixed inset-0 w-screen h-screen z-[41]"
    />
  );
};
