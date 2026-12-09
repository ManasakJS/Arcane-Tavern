import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { weatheredStone } from './arenaLandmarkGeometry';

type Half = -1 | 1;
const rock = (n: number) => {
  const v = Math.sin(n * 93.31 + 8.42) * 42937.25;
  return v - Math.floor(v);
};
const flat: [number, number, number] = [-Math.PI / 2, 0, 0];

function buildCourtyard(half: Half) {
  const stone: T.BufferGeometry[] = [], bronze: T.BufferGeometry[] = [], amber: T.BufferGeometry[] = [];
  const lanterns: [number, number][] = [];
  const put = (list: T.BufferGeometry[], mesh: T.BufferGeometry, x: number, y: number, z: number, turn = 0, color?: string) => {
    const g = mesh.index ? mesh.toNonIndexed() : mesh;
    if (g !== mesh) mesh.dispose();
    g.deleteAttribute('uv');
    g.rotateY(turn).translate(x, y, z);
    if (color) {
      const tint = new T.Color(color);
      const pos = g.getAttribute('position');
      const cs = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const p = .84 + .16 * rock(2 * pos.getX(i) + 11 * pos.getY(i) + 5 * pos.getZ(i));
        cs.set([tint.r * p, tint.g * p, tint.b * p], i * 3);
      }
      g.setAttribute('color', new T.BufferAttribute(cs, 3));
    }
    list.push(g);
  };
  const block = (w: number,h: number,d: number) =>
    new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.22);
  const slab = (x: number,z: number,w: number,d: number,seed: number) => {
    const g = weatheredStone(seed,false);
    g.scale(w, .043 + rock(seed + 3)*.034, d);
    put(stone,g,x,-.085,z,rock(seed)*.46-.23,seed%2 ? '#69635d' : '#837769');
  };

  for (const side of [-1, 1]) {
    const n = 71 + 32 * side + 113 * half;
    const x = side * (half < 0 ? 5.91 : 5.93);
    const z = half * (side === half ? (half > 0 ? 2.76 : 1.94) : 1.40);
    lanterns.push([x,z]);
    // Leave the centre of each side open for the sun/moon and battle HUD.
    for (let i=0;i<8;i++) {
      const offset=(i-3.5)*.215;
      slab(x+side*(.24+rock(n+i)*.42),z+offset,.13+rock(n+i+5)*.13,.106+rock(n+i+8)*.064,n+i);
      if(i%2===0) slab(x+side*(.67+rock(n+i+32)*.35),z+offset+.14,.105,.12,n+i+25);
    }

    // Squat carved stone plinth and bronze lantern. Solid shapes stay below the tree canopy.
    const b = (w:number,h:number,d:number,y:number,color:string) => put(stone,block(w,h,d),x,y,z,side*.14,color);
    b(.59,.13,.52,-.035,'#858078');
    b(.45,.115,.40,.068,'#6b655f');
    put(stone,new T.CylinderGeometry(.145,.204,.43,6),x,.30,z,side*.14,'#878176');
    b(.39,.09,.34,.548,'#918076');
    put(bronze,new T.CylinderGeometry(.162,.179,.04,6),x,.613,z,side*.14);
    for (let j=0;j<6;j++) {
      const a=j*Math.PI/3+side*.14;
      put(bronze,block(.020,.228,.022),x+Math.cos(a)*.132,.731,z+Math.sin(a)*.132,a);
    }
    put(amber,new T.OctahedronGeometry(.103).scale(.70,1.15,.70),x,.729,z,side*.14);
    put(bronze,new T.CylinderGeometry(.030,.181,.104,6),x,.881,z,side*.14);
    put(bronze,new T.SphereGeometry(.033,8,5),x,.949,z);

    // Broken wall and rubble tuck into the trees, higher at the back, lower in the foreground.
    const wallZ = half * (half < 0 ? 3.64 : 3.81);
    for (let j=0;j<4;j++) {
      const wallX = side * (5.10+j*.34);
      const w = .34+rock(n+j)*.055, turn = (rock(n+j+22)-.5)*.22+side*.16;
      put(stone,block(w,.16,.29),wallX,.009,wallZ+side*.06,turn,'#77706a');
      if (half < 0 || j>0) put(stone,block(w*.94,.11+rock(n+j+27)*.14,.24),wallX+side*.05,.14,wallZ+side*.05,turn,'#8d8073');
      slab(wallX,wallZ+half*.43,.22,.16,n+j+62);
    }
    for (let j=0;j<12;j++) {
      const seed=n+j+83, px=x+side*(.20+rock(seed)*.85), pz=wallZ*(j%2)+z*(1-j%2)+(rock(seed+32)-.5)*.98;
      const sz=.035+rock(seed+10)*.125;
      const geo=weatheredStone(seed,false).scale(sz,.04+rock(seed+13)*.085,sz*.77);
      put(stone,geo,px,-.047,pz,rock(seed+1)*Math.PI,j%3 ? '#625b56':'#938578');
    }
  }
  const batch = (parts: T.BufferGeometry[]) => {
    const out=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());return out;
  };
  return { stone:batch(stone), bronze:batch(bronze), amber:batch(amber), lanterns };
}

function haloTexture() {
  const cvs=document.createElement('canvas');
  cvs.width=cvs.height=64;
  const ctx=cvs.getContext('2d');
  if (ctx) {
    const grad=ctx.createRadialGradient(32,32,1,32,32,31);
    grad.addColorStop(0,'rgba(255,184,101,0.9)');
    grad.addColorStop(.38,'rgba(249,151,66,0.44)');
    grad.addColorStop(1,'rgba(238,110,45,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  }
  const tex=new T.CanvasTexture(cvs);
  tex.colorSpace=T.SRGBColorSpace;return tex;
}

export function StarterCourtyardProps({half}: {half: Half}) {
  const props=useMemo(()=>buildCourtyard(half),[half]);
  const halo=useMemo(haloTexture,[]);
  useEffect(()=>()=>{props.stone.dispose();props.bronze.dispose();props.amber.dispose();},[props]);
  useEffect(()=>()=>halo.dispose(),[halo]);
  return <group name={`starter-courtyard-props-${half}`}>
    <mesh geometry={props.stone} receiveShadow><meshStandardMaterial vertexColors roughness={.88}/></mesh>
    <mesh geometry={props.bronze}><meshStandardMaterial color="#b39767" metalness={.52} roughness={.52}/></mesh>
    <mesh geometry={props.amber}><meshBasicMaterial color="#ffd6a0" toneMapped={false}/></mesh>
    {props.lanterns.map(([x,z])=><group key={x}>
      <sprite position={[x,.74,z]} scale={[.57,.57,1]}>
        <spriteMaterial map={halo} transparent depthWrite={false} opacity={.61} blending={T.AdditiveBlending}/>
      </sprite>
      <mesh position={[x,-.043,z]} rotation={flat}>
        <planeGeometry args={[1.38,1.26]}/>
        <meshBasicMaterial map={halo} transparent depthWrite={false} opacity={.49} blending={T.AdditiveBlending} polygonOffset polygonOffsetFactor={-1}/>
      </mesh>
    </group>)}
  </group>;
}
