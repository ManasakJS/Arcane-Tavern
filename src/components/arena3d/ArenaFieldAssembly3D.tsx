import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { Vector2, Vector3, type Group, type Mesh } from 'three';
import type { FieldShift } from './FieldTransition';
import type { FieldHalves } from './FieldBiomeTerrain3D';
import { getFieldWorldPos } from './arenaSlotCoords';
import { FIELD_ASSEMBLY_MS, FIELD_DETAILS_DELAY_MS, FIELD_MAX_RADIUS, distanceToFieldFlow, fieldFlowRadius } from './fieldAssemblyMotion';
import type { FlowUniforms } from './fieldFlowMaterial';

interface Props {
  shift: FieldShift | null;
  halves?: FieldHalves;
  onFinish?: (id: string) => void;
  terrain: (flow: FlowUniforms) => ReactNode;
  props: ReactNode;
  previousTerrain?: (flow: FlowUniforms) => ReactNode;
}

function makeUniforms(origin: Vector2, side: number, lift = 0): FlowUniforms {
  return {
    uFieldFlowOrigin: { value: origin }, uFieldFlowSide: { value: side },
    uFieldFlowRadius: { value: -.42 }, uFieldFlowTime: { value: 0 }, uFieldFlowLift: { value: lift },
  };
}

/** The map meshes stay at full size. A shared, rippled front reveals them in place. */
export function ArenaFieldAssembly3D({ shift, halves, terrain, props, previousTerrain, onFinish }: Props) {
  const detail = useRef<Group>(null);
  const oldGround = useRef<Group>(null);
  const detailItems = useRef<Array<{ mesh: Mesh; distance: number; y: number; scaleY: number }>>([]);
  const currentTime = useRef(0);
  const id = shift?.id;
  const side = shift?.side;
  const top = halves?.top ?? true;
  const bottom = halves?.bottom ?? true;
  const uniforms = useMemo(() => {
    const origin = new Vector2();
    return [
      makeUniforms(origin, 0), makeUniforms(origin, 0),
    ] as const;
  }, []);

  useLayoutEffect(() => {
    if (!id || !side) {
      uniforms[0].uFieldFlowSide.value = 0;
      return;
    }
    currentTime.current = -1;
    const restore: Array<() => void> = [];
    const [x, , z] = getFieldWorldPos(side);
    uniforms.forEach((u, i) => {
      u.uFieldFlowOrigin.value.set(x, z);
      u.uFieldFlowRadius.value = -.42;
      u.uFieldFlowTime.value = 0;
      u.uFieldFlowSide.value = i === 0 ? 1 : -1;
    });
    const center = new Vector3();
    const [ox, oz] = uniforms[0].uFieldFlowOrigin.value.toArray();
    detail.current?.updateWorldMatrix(true, true);
    detailItems.current = [];
    for (const half of [top && 'top', bottom && 'bottom']) {
      if (!half) continue;
      detail.current?.getObjectByName(`field-decor-${half}`)?.traverse((node) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const geometry = mesh.geometry;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      center.copy(geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld);
      const item = { mesh, distance: distanceToFieldFlow(center.x, center.z, [ox, oz]), y:mesh.position.y, scaleY:mesh.scale.y };
      detailItems.current.push(item);
      mesh.visible = false;
      const cast = mesh.castShadow;
      mesh.castShadow = false;
      restore.push(() => {
        mesh.position.y = item.y;
        mesh.scale.y = item.scaleY;
        mesh.visible = true;
        mesh.castShadow = cast;
      });
    });
    }
    return () => { for (const undo of restore.reverse()) undo(); detailItems.current = []; };
  }, [id, side, top, bottom, uniforms]);

  useFrame((_, delta) => {
    if (!id || currentTime.current >= FIELD_ASSEMBLY_MS) return;
    currentTime.current = currentTime.current < 0 ? 0 : Math.min(FIELD_ASSEMBLY_MS, currentTime.current + Math.min(delta * 1000, 108));
    const elapsed = currentTime.current;
    const groundRadius = fieldFlowRadius(elapsed);
    const detailRadius = fieldFlowRadius(elapsed, FIELD_DETAILS_DELAY_MS);
    for (let i=0; i<uniforms.length; i++) {
      uniforms[i].uFieldFlowRadius.value = groundRadius;
      uniforms[i].uFieldFlowTime.value = elapsed / 1000;
    }
    for (const { mesh, distance, y, scaleY } of detailItems.current) {
      const t = Math.min(1, Math.max(0, (detailRadius - distance) / 3.1));
      const eased = t * t * (3 - 2 * t);
      mesh.visible = t > 0;
      mesh.position.y = y - .31 * (1 - eased);
      mesh.scale.y = scaleY * (.24 + .76 * eased);
    }
    if (groundRadius >= FIELD_MAX_RADIUS - .01 && oldGround.current) oldGround.current.visible = false;
    if (elapsed >= FIELD_ASSEMBLY_MS) onFinish?.(id);
  });

  return <>
    {id && <group key={id}>
      <group ref={oldGround} position-y={-.015}>{previousTerrain?.(uniforms[1])}</group>
    </group>}
    <group>{terrain(uniforms[0])}</group>
    <group ref={detail}>{props}</group>
  </>;
}
