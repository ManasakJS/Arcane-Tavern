import { Suspense, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import maple from '../../assets/starter-tree-plum-maple.webp';
import olive from '../../assets/starter-tree-silver-olive.webp';
import youngMaple from '../../assets/starter-tree-young-maple.webp';

const sources = [maple, olive, youngMaple];
const roots = [.352, .385, .453];
const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

type SpritePlacement = { x: number; z: number; height: number; image: number; angle: number; flip?: boolean };
// Asymmetric groves outside the slot rectangle, leaving breaks for the HUD and dial.
const trees: Record<-1 | 1, SpritePlacement[]> = {
  [-1]: [
    { x: -6.75, z: -3.75, height: 1.76, image: 0, angle: .29 },
    { x: -6.03, z: -3.44, height: .69, image: 2, angle: .17, flip: true },
    { x: -6.88, z: -2.50, height: 1.07, image: 1, angle: .38 },
    { x: -7.02, z: -.88, height: .58, image: 2, angle: -.08 },
    { x: 6.89, z: -3.55, height: 1.43, image: 1, angle: -.30, flip: true },
    { x: 6.08, z: -3.43, height: .76, image: 2, angle: -.22 },
    { x: 6.61, z: -2.43, height: .62, image: 0, angle: -.37, flip: true },
  ],
  [1]: [
    { x: -6.43, z: 1.27, height: 1.26, image: 1, angle: .32, flip: true },
    { x: -6.10, z: 2.19, height: .57, image: 2, angle: .12 },
    { x: -5.68, z: 4.22, height: 1.62, image: 0, angle: .48 },
    { x: -4.97, z: 4.60, height: .76, image: 2, angle: .20, flip: true },
    { x: 5.82, z: 3.26, height: 1.10, image: 2, angle: -.33, flip: true },
    { x: 5.19, z: 4.43, height: .65, image: 1, angle: -.13 },
    { x: 5.62, z: 4.76, height: 1.51, image: 0, angle: -.51, flip: true },
  ],
};

/** Shared contact shadow; alpha-cut foliage doesn't need expensive shadow maps. */
function contactTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const paint=canvas.getContext('2d')!;
  const gradient=paint.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'rgba(14,12,19,0.84)');
  gradient.addColorStop(.36,'rgba(14,12,19,0.57)');
  gradient.addColorStop(.76,'rgba(14,12,19,0.17)');
  gradient.addColorStop(1,'rgba(14,12,19,0)');
  paint.fillStyle=gradient;paint.fillRect(0,0,64,64);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function FoliageFaces({half}: {half:-1|1}) {
  const maps=useLoader(THREE.TextureLoader,sources);
  const groundContact=useMemo(contactTexture,[]);
  useEffect(()=>()=>groundContact.dispose(),[groundContact]);
  for(const map of maps) {
    if(map.colorSpace !== THREE.SRGBColorSpace) {
      map.colorSpace=THREE.SRGBColorSpace;
      map.anisotropy=4;
      map.needsUpdate=true;
    }
  }
  return <group name={`starter-photographic-trees-${half}`}>
    {trees[half].map(({x,z,height,image,angle,flip})=>{
      const map=maps[image];
      const aspect=(map.image.width as number)/(map.image.height as number);
      return <group key={x} position={[x,-.043,z]}>
        <mesh rotation={flat} position={[.045,.013,.075]}>
          <planeGeometry args={[height*.85,height*.56]}/>
          <meshBasicMaterial map={groundContact} transparent depthWrite={false} opacity={.86}/>
        </mesh>
        <group rotation-y={angle}>
          <group rotation-x={-.13} scale-x={flip?-1:1}>
            <mesh position={[(.5-roots[image])*height*aspect,height*.5,0]} name="starter-tree-portrait">
              <planeGeometry args={[height*aspect,height]}/>
              <meshStandardMaterial map={map} emissiveMap={map} emissive="#a2adc7"
                emissiveIntensity={.42} roughness={.98} alphaTest={.24} alphaToCoverage
                side={THREE.DoubleSide}/>
            </mesh>
          </group>
        </group>
      </group>;
    })}
  </group>;
}

export function StarterTreeSprites({half}: {half:-1|1}) {
  return <Suspense fallback={null}><FoliageFaces half={half}/></Suspense>;
}
