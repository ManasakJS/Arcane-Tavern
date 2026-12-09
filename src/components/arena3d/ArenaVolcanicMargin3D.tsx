import { useEffect, useMemo } from 'react';
import { volcanicMarginMaterial } from './volcanicMarginMaterial';
import { sculptVolcanicMargin } from './arenaWorldGeometry';

/** Reference-scale decoration for the Volcano Field. Purely presentational. */
export function ArenaVolcanicMargin3D({ side, high }: { side: -1 | 1; high: boolean }) {
  const { stone, embers } = useMemo(() => sculptVolcanicMargin(side, high), [side, high]);
  useEffect(() => () => {
    stone.dispose();
    embers.dispose();
  }, [stone, embers]);

  return (
    <group name="arena-volcano-low-relief-margin">
      <mesh geometry={stone} receiveShadow={high} castShadow={high}>
        <meshStandardMaterial
          vertexColors
          emissive="#433542"
          emissiveIntensity={0.19}
          roughness={0.86}
          metalness={0.14}
          customProgramCacheKey={() => high ? 'basalt-relief-high' : 'basalt-relief-medium'}
          onBeforeCompile={(shader) => volcanicMarginMaterial(shader, high)}
        />
      </mesh>
      {high && <pointLight color="#ffa265" intensity={4.8} distance={3.0} decay={2}
        position={[side * -5.95, 0.32, side * 4.89]} />}
      <mesh geometry={embers}>
        <meshBasicMaterial vertexColors toneMapped={false} transparent opacity={0.75} />
      </mesh>
    </group>
  );
}
