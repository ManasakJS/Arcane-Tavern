import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CardColor } from '@/engine/types';
import { vfxBus } from '@/vfx/vfxBus';
import type { Point, VfxCommand, VfxElement } from '@/vfx/types';
import { ARENA_SURFACE_Y } from './arenaSlotCoords';
import type { ArenaFxQuality } from './FieldBiomeTerrain3D';

export interface ArenaCombatVfx3DProps {
  fxQuality: ArenaFxQuality;
}

export interface StrikePalette {
  core: string;
  mid: string;
  outer: string;
  decal: string;
}

const ELEMENT_PALETTES: Record<VfxElement, StrikePalette> = {
  fire:      { core: '#fff4d6', mid: '#ff7b29', outer: '#e62e1a', decal: '#3b1008' },
  frost:     { core: '#f0fdff', mid: '#5ee7ff', outer: '#1d7ef2', decal: '#0e3c6b' },
  lightning: { core: '#ffffff', mid: '#7ce8ff', outer: '#6d5cff', decal: '#1d225c' },
  arcane:    { core: '#f5e8ff', mid: '#c06bff', outer: '#5b42f3', decal: '#24144a' },
  holy:      { core: '#ffffff', mid: '#ffe680', outer: '#f5a623', decal: '#5c4212' },
  divine:    { core: '#ffffff', mid: '#fff0a6', outer: '#ffbe3b', decal: '#5e4614' },
  nature:    { core: '#eafff0', mid: '#4ade80', outer: '#15803d', decal: '#0e3b1f' },
  shadow:    { core: '#f7d6ff', mid: '#c026d3', outer: '#581c87', decal: '#1d072e' },
  gold:      { core: '#fffbeb', mid: '#facc15', outer: '#d97706', decal: '#4a2d08' },
  iron:      { core: '#f8fafc', mid: '#94a3b8', outer: '#475569', decal: '#1e293b' },
  temporal:  { core: '#ecfeff', mid: '#38bdf8', outer: '#6366f1', decal: '#162447' },
};

export function resolveStrikePaletteFromColor(color: CardColor): StrikePalette {
  switch (color) {
    case 'RED': return ELEMENT_PALETTES.fire;
    case 'BLUE': return ELEMENT_PALETTES.frost;
    case 'GREEN': return ELEMENT_PALETTES.nature;
    case 'WHITE': return ELEMENT_PALETTES.holy;
    case 'BLACK': return ELEMENT_PALETTES.shadow;
    case 'YELLOW': return ELEMENT_PALETTES.gold;
    case 'GRAY': return ELEMENT_PALETTES.temporal;
    case 'MULTI': return ELEMENT_PALETTES.arcane;
    default: return ELEMENT_PALETTES.iron;
  }
}

export function resolveStrikePaletteFromElement(element: VfxElement): StrikePalette {
  return ELEMENT_PALETTES[element] ?? ELEMENT_PALETTES.arcane;
}

export function resolveDamageTier(damage: number): { scale: number; heavy: boolean; lightBoost: number } {
  if (damage >= 6) return { scale: 1.42, heavy: true, lightBoost: 1.45 };
  if (damage >= 3) return { scale: 1.12, heavy: false, lightBoost: 1.0 };
  return { scale: 0.84, heavy: false, lightBoost: 0.72 };
}

const MAX_STRIKES = 6;
const SPARKS_PER_STRIKE = 14;
const TOTAL_SPARKS = MAX_STRIKES * SPARKS_PER_STRIKE;

// Ground shockwave + secondary heavy ripple (HDR additive for Selective Bloom)
const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uHeavy;
  uniform vec3 uCoreColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float easeOut = 1.0 - pow(1.0 - uProgress, 2.6);
    float ringRadius = mix(0.10, 0.94, easeOut);
    float thickness = mix(0.14, 0.04, uProgress);
    float ring1 = exp(-pow((r - ringRadius) / thickness, 2.0));

    // Secondary delayed inner shockwave ring on heavy hits (damage >= 6)
    float p2 = clamp((uProgress - 0.14) / 0.86, 0.0, 1.0);
    float ring2Radius = mix(0.06, 0.82, 1.0 - pow(1.0 - p2, 2.2));
    float ring2 = uHeavy * step(0.14, uProgress) * exp(-pow((r - ring2Radius) / 0.07, 2.0)) * 0.78;

    // Initial hot flash core right at impact center
    float coreFlash = exp(-r * r * 14.0) * pow(1.0 - uProgress, 3.0) * 1.4;

    float fade = pow(1.0 - uProgress, 1.15);
    float coreEnergy = (ring1 + ring2 + coreFlash) * fade;
    // Crisp dark elemental halo behind the bright HDR ring so it pops even on bright snowy boards!
    float halo = exp(-pow((r - ringRadius) / (thickness * 2.1), 2.0)) * fade * 0.55;
    vec3 col = mix(uOuterColor * 0.55, mix(uOuterColor, uCoreColor, clamp(ring1 * 0.65 + coreFlash, 0.0, 1.0)) * (1.45 + uHeavy * 0.5), clamp(coreEnergy * 1.35, 0.0, 1.0));
    float alpha = clamp(max(coreEnergy * 1.15, halo), 0.0, 0.96);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// Fading ground impact decal (scorch / frost / arcane mark on the 3D stone surface)
const DECAL_FRAGMENT = /* glsl */ `
  uniform float uAge;
  uniform vec3 uDecalColor;
  uniform vec3 uGlowColor;
  varying vec2 vUv;

  float dHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float rays = 0.55 + 0.45 * sin(angle * 7.0 + sin(angle * 3.0) * 1.5);
    float cracks = smoothstep(0.32, 0.85, rays) * (1.0 - smoothstep(0.18, 0.96, r));
    float centerChar = exp(-r * r * 4.5);

    float fadeIn = smoothstep(0.0, 0.06, uAge);
    float fadeOut = 1.0 - smoothstep(0.35, 1.0, uAge);
    float emberFade = 1.0 - smoothstep(0.05, 0.42, uAge);

    vec3 col = mix(uDecalColor, uGlowColor * 1.3, emberFade * cracks * 0.85);
    float alpha = (centerChar * 0.52 + cracks * 0.46) * fadeIn * fadeOut;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
  }
`;

// 3D curved crescent slash arc (oriented along attack vector)
const SLASH_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  varying vec2 vUv;

  void main() {
    // Sweep head along vUv.x from 0 -> 1 with a crisp glowing crescent profile
    float sweepHead = min(1.0, uProgress * 2.35);
    float sweepTail = max(0.0, uProgress * 1.65 - 0.48);
    float along = smoothstep(sweepTail, sweepTail + 0.22, vUv.x) * (1.0 - smoothstep(sweepHead - 0.06, sweepHead + 0.02, vUv.x));

    // Taper thickness at both ends of the arc
    float arcArch = sin(vUv.x * 3.14159265);
    float crossDist = abs(vUv.y - 0.5) / max(0.15, arcArch * 0.48);
    float blade = exp(-crossDist * crossDist * 5.2);
    float hotCore = exp(-crossDist * crossDist * 18.0);

    float fade = 1.0 - smoothstep(0.58, 1.0, uProgress);
    float alpha = clamp(along * blade * fade * 1.35, 0.0, 0.98);
    if (alpha < 0.01) discard;

    vec3 col = mix(uMidColor * 1.35, uCoreColor * 1.85, hotCore);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface StrikeSlot {
  active: boolean;
  age: number;
  strikeDuration: number;
  decalDuration: number;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  heavy: boolean;
  lightBoost: number;
  midColor: THREE.Color;
}

interface SparkParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: THREE.Color;
}

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(ARENA_SURFACE_Y + 0.02));
const TMP_RAYCASTER = new THREE.Raycaster();
const TMP_NDC = new THREE.Vector2();
const TMP_HIT = new THREE.Vector3();
const TMP_DUMMY = new THREE.Object3D();

export function screenToArenaGround(
  point: Point,
  camera: THREE.Camera,
  canvasRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): { x: number; z: number } | null {
  if (canvasRect.width <= 0 || canvasRect.height <= 0) return null;
  const nx = ((point.x - canvasRect.left) / canvasRect.width) * 2 - 1;
  const ny = -(((point.y - canvasRect.top) / canvasRect.height) * 2 - 1);
  TMP_NDC.set(nx, ny);
  TMP_RAYCASTER.setFromCamera(TMP_NDC, camera);
  const hit = TMP_RAYCASTER.ray.intersectPlane(GROUND_PLANE, TMP_HIT);
  if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
  return {
    x: THREE.MathUtils.clamp(hit.x, -6.2, 6.2),
    z: THREE.MathUtils.clamp(hit.z, -4.4, 4.4),
  };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

export const ArenaCombatVfx3D: React.FC<ArenaCombatVfx3DProps> = ({ fxQuality }) => {
  const { camera, gl } = useThree();
  const highFx = fxQuality === 'high';
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const slotsRef = useRef<StrikeSlot[]>(
    Array.from({ length: MAX_STRIKES }, () => ({
      active: false,
      age: 0,
      strikeDuration: 0.55,
      decalDuration: 1.8,
      x: 0,
      z: 0,
      yaw: 0,
      scale: 1,
      heavy: false,
      lightBoost: 1,
      midColor: new THREE.Color('#ff7b29'),
    })),
  );
  const nextSlotRef = useRef(0);

  const sparksRef = useRef<SparkParticle[]>(
    Array.from({ length: TOTAL_SPARKS }, () => ({
      active: false,
      age: 0,
      life: 0.6,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.08,
      color: new THREE.Color('#ff7b29'),
    })),
  );

  const shockMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const decalMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const slashMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const sparksMeshRef = useRef<THREE.InstancedMesh | null>(null);

  // Pre-allocated geometries & per-slot ShaderMaterials — zero runtime allocations, 100% disposed on unmount
  const resources = useMemo(() => {
    const shockGeo = new THREE.PlaneGeometry(4.0, 4.0);
    const decalGeo = new THREE.PlaneGeometry(2.8, 2.8);
    // Bold 3D curved crescent ribbon geometry for the slash arc
    const slashGeo = new THREE.CylinderGeometry(1.38, 1.38, 0.78, 24, 1, true, -Math.PI * 0.46, Math.PI * 0.92);
    const sparkGeo = new THREE.OctahedronGeometry(0.105, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });

    const shockMats = Array.from({ length: MAX_STRIKES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: SHOCKWAVE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uHeavy: { value: 0 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uOuterColor: { value: new THREE.Color('#ff7b29') },
        },
      }),
    );

    const decalMats = Array.from({ length: MAX_STRIKES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: DECAL_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uAge: { value: 1 },
          uDecalColor: { value: new THREE.Color('#2a1208') },
          uGlowColor: { value: new THREE.Color('#ff7b29') },
        },
      }),
    );

    const slashMats = Array.from({ length: MAX_STRIKES }, () =>
      new THREE.ShaderMaterial({
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: SLASH_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uProgress: { value: 1 },
          uCoreColor: { value: new THREE.Color('#ffffff') },
          uMidColor: { value: new THREE.Color('#ff7b29') },
        },
      }),
    );

    return { shockGeo, decalGeo, slashGeo, sparkGeo, sparkMat, shockMats, decalMats, slashMats };
  }, []);

  useEffect(() => {
    return () => {
      resources.shockGeo.dispose();
      resources.decalGeo.dispose();
      resources.slashGeo.dispose();
      resources.sparkGeo.dispose();
      resources.sparkMat.dispose();
      resources.shockMats.forEach((m) => m.dispose());
      resources.decalMats.forEach((m) => m.dispose());
      resources.slashMats.forEach((m) => m.dispose());
    };
  }, [resources]);

  // Subscribe to vfxBus for COLOR_STRIKE & IMPACT_BURST
  useEffect(() => {
    if (fxQuality === 'low' || reducedMotion) return;

    const spawnStrike = (
      targetPt: Point,
      originPt: Point | null,
      palette: StrikePalette,
      damageScore: number,
    ) => {
      const rect = gl.domElement.getBoundingClientRect();
      const target3D = screenToArenaGround(targetPt, camera, rect);
      if (!target3D) return;

      const origin3D = originPt ? screenToArenaGround(originPt, camera, rect) : null;
      const yaw = origin3D
        ? Math.atan2(target3D.x - origin3D.x, target3D.z - origin3D.z)
        : Math.random() * Math.PI * 2;

      const tier = resolveDamageTier(damageScore);
      const idx = nextSlotRef.current;
      nextSlotRef.current = (idx + 1) % MAX_STRIKES;

      const slot = slotsRef.current[idx];
      slot.active = true;
      slot.age = 0;
      slot.strikeDuration = tier.heavy ? 0.82 : 0.62;
      slot.decalDuration = tier.heavy ? 2.3 : 1.75;
      slot.x = target3D.x;
      slot.z = target3D.z;
      slot.yaw = yaw;
      slot.scale = tier.scale;
      slot.heavy = tier.heavy;
      slot.lightBoost = tier.lightBoost;
      slot.midColor.set(palette.mid);

      // Update per-slot shader palette uniforms
      const sMat = resources.shockMats[idx];
      sMat.uniforms.uProgress.value = 0;
      sMat.uniforms.uHeavy.value = tier.heavy ? 1.0 : 0.0;
      sMat.uniforms.uCoreColor.value.set(palette.core);
      sMat.uniforms.uOuterColor.value.set(palette.outer);

      const dMat = resources.decalMats[idx];
      dMat.uniforms.uAge.value = 0;
      dMat.uniforms.uDecalColor.value.set(palette.decal);
      dMat.uniforms.uGlowColor.value.set(palette.mid);

      const slMat = resources.slashMats[idx];
      slMat.uniforms.uProgress.value = 0;
      slMat.uniforms.uCoreColor.value.set(palette.core);
      slMat.uniforms.uMidColor.value.set(palette.mid);

      // Spawn bouncing 3D HDR sparks for this slot
      const sparkCount = highFx ? SPARKS_PER_STRIKE : 7;
      const baseSpark = idx * SPARKS_PER_STRIKE;
      for (let s = 0; s < SPARKS_PER_STRIKE; s += 1) {
        const sp = sparksRef.current[baseSpark + s];
        if (s >= sparkCount) {
          sp.active = false;
          continue;
        }
        const angle = (s / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const speed = (1.6 + Math.random() * 2.6) * tier.scale;
        sp.active = true;
        sp.age = 0;
        sp.life = 0.45 + Math.random() * 0.35;
        sp.x = target3D.x + (Math.random() - 0.5) * 0.25;
        sp.y = ARENA_SURFACE_Y + 0.16;
        sp.z = target3D.z + (Math.random() - 0.5) * 0.25;
        sp.vx = Math.cos(angle) * speed;
        sp.vy = (2.6 + Math.random() * 3.1) * (tier.heavy ? 1.2 : 1.0);
        sp.vz = Math.sin(angle) * speed;
        sp.size = (0.7 + Math.random() * 0.85) * (tier.heavy ? 1.25 : 1.0);
        sp.color.set(s % 3 === 0 ? palette.core : palette.mid).multiplyScalar(1.65);
      }
    };

    return vfxBus.subscribe((cmd: VfxCommand) => {
      if (cmd.type === 'COLOR_STRIKE') {
        spawnStrike(cmd.to, cmd.from, resolveStrikePaletteFromColor(cmd.color), cmd.damage);
      } else if (cmd.type === 'IMPACT_BURST') {
        const score = cmd.intensity === 'heavy' ? 7 : cmd.intensity === 'light' ? 1 : 4;
        spawnStrike(cmd.at, null, resolveStrikePaletteFromElement(cmd.element), score);
      } else if (cmd.type === 'CLEAR_ALL') {
        slotsRef.current.forEach((s) => { s.active = false; });
        sparksRef.current.forEach((sp) => { sp.active = false; });
      }
    });
  }, [camera, fxQuality, gl, highFx, reducedMotion, resources]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const slots = slotsRef.current;

    for (let i = 0; i < MAX_STRIKES; i += 1) {
      const slot = slots[i];
      const shockMesh = shockMeshRefs.current[i];
      const decalMesh = decalMeshRefs.current[i];
      const slashMesh = slashMeshRefs.current[i];
      const light = lightRefs.current[i];

      if (!slot.active) {
        if (shockMesh) shockMesh.visible = false;
        if (decalMesh) decalMesh.visible = false;
        if (slashMesh) slashMesh.visible = false;
        if (light) light.intensity = 0;
        continue;
      }

      slot.age += dt;
      if (slot.age >= slot.decalDuration) {
        slot.active = false;
        if (shockMesh) shockMesh.visible = false;
        if (decalMesh) decalMesh.visible = false;
        if (slashMesh) slashMesh.visible = false;
        if (light) light.intensity = 0;
        continue;
      }

      const strikeP = Math.min(1, slot.age / slot.strikeDuration);
      const decalP = Math.min(1, slot.age / slot.decalDuration);

      // 1. Ground shockwave
      if (shockMesh) {
        shockMesh.visible = strikeP < 1;
        if (shockMesh.visible) {
          shockMesh.position.set(slot.x, ARENA_SURFACE_Y + 0.025, slot.z);
          shockMesh.scale.setScalar(slot.scale);
          resources.shockMats[i].uniforms.uProgress.value = strikeP;
        }
      }

      // 2. Ground impact decal
      if (decalMesh) {
        decalMesh.visible = decalP < 1;
        if (decalMesh.visible) {
          decalMesh.position.set(slot.x, ARENA_SURFACE_Y + 0.018, slot.z);
          decalMesh.rotation.z = slot.yaw;
          decalMesh.scale.setScalar(slot.scale);
          resources.decalMats[i].uniforms.uAge.value = decalP;
        }
      }

      // 3. 3D curved HDR slash arc (lifted clearly above 3D card surface)
      if (slashMesh) {
        slashMesh.visible = strikeP < 0.92;
        if (slashMesh.visible) {
          slashMesh.position.set(slot.x, ARENA_SURFACE_Y + 0.56, slot.z);
          slashMesh.rotation.set(0.32, slot.yaw + Math.PI * 0.15, -0.24);
          slashMesh.scale.setScalar(slot.scale * 0.95);
          resources.slashMats[i].uniforms.uProgress.value = Math.min(1, strikeP / 0.92);
        }
      }

      // 4. Dynamic impact PointLight flash on the arena floor
      if (light) {
        const flashP = Math.min(1, slot.age / 0.42);
        light.position.set(slot.x, ARENA_SURFACE_Y + 0.85, slot.z);
        light.color.copy(slot.midColor);
        light.intensity = flashP < 1 ? Math.pow(1 - flashP, 2.0) * 6.8 * slot.lightBoost : 0;
      }
    }

    // 5. Update 3D bouncing HDR sparks (InstancedMesh)
    const inst = sparksMeshRef.current;
    if (inst) {
      let anySpark = false;
      for (let i = 0; i < TOTAL_SPARKS; i += 1) {
        const sp = sparksRef.current[i];
        if (!sp.active) {
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          inst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }

        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.active = false;
          TMP_DUMMY.position.set(0, -20, 0);
          TMP_DUMMY.scale.setScalar(0.0001);
          TMP_DUMMY.updateMatrix();
          inst.setMatrixAt(i, TMP_DUMMY.matrix);
          continue;
        }

        anySpark = true;
        sp.vy -= 14.5 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;

        // Bounce cleanly off the 3D stone arena surface
        const floorY = ARENA_SURFACE_Y + 0.04;
        if (sp.y < floorY) {
          sp.y = floorY;
          sp.vy = Math.abs(sp.vy) * 0.42;
          sp.vx *= 0.72;
          sp.vz *= 0.72;
        }

        const lifeRem = 1 - sp.age / sp.life;
        TMP_DUMMY.position.set(sp.x, sp.y, sp.z);
        TMP_DUMMY.rotation.set(sp.age * 8, sp.age * 11, 0);
        TMP_DUMMY.scale.setScalar(sp.size * lifeRem);
        TMP_DUMMY.updateMatrix();
        inst.setMatrixAt(i, TMP_DUMMY.matrix);
        inst.setColorAt(i, sp.color);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (anySpark && inst.instanceColor) {
        inst.instanceColor.needsUpdate = true;
      }
    }
  });

  if (fxQuality === 'low' || reducedMotion) {
    return null;
  }

  return (
    <group name="arena-combat-vfx-3d">
      {Array.from({ length: MAX_STRIKES }, (_, i) => (
        <React.Fragment key={`combat-vfx-slot-${i}`}>
          <mesh
            ref={(el) => { shockMeshRefs.current[i] = el; }}
            geometry={resources.shockGeo}
            material={resources.shockMats[i]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={12}
          />
          <mesh
            ref={(el) => { decalMeshRefs.current[i] = el; }}
            geometry={resources.decalGeo}
            material={resources.decalMats[i]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={10}
          />
          <mesh
            ref={(el) => { slashMeshRefs.current[i] = el; }}
            geometry={resources.slashGeo}
            material={resources.slashMats[i]}
            visible={false}
            renderOrder={14}
          />
          {highFx && (
            <pointLight
              ref={(el) => { lightRefs.current[i] = el; }}
              intensity={0}
              distance={4.8}
              decay={2}
            />
          )}
        </React.Fragment>
      ))}
      <instancedMesh
        ref={sparksMeshRef}
        args={[resources.sparkGeo, resources.sparkMat, TOTAL_SPARKS]}
        frustumCulled={false}
        renderOrder={15}
      />
    </group>
  );
};
