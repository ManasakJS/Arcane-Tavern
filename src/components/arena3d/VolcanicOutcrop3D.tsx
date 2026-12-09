import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';

type Point = [number, number, number];

function buildOutcrop(seed: number, corner: boolean, landmark: boolean) {
  let rng = seed;
  const random = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296);
  const positions: number[] = [], colors: number[] = [], magma: number[] = [], heat: number[] = [];
  const dark = new THREE.Color('#231c28');
  const pale = new THREE.Color('#67515a');
  const lavaDark = new THREE.Color('#92211e');
  const lavaHot = new THREE.Color('#ffb333');
  function triangle(target: number[], tint: number[], c: THREE.Color, a: Point, b: Point, d: Point) {
    target.push(...a, ...b, ...d);
    for (let j = 0; j < 3; j++) tint.push(c.r, c.g, c.b);
  }
  function surface(a: Point[], b: Point[], isLava = false) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      const c = isLava ? lavaDark.clone().lerp(lavaHot, .18 + random() * .77) : dark.clone().lerp(pale, random() * .88);
      const add = (p: Point, q: Point, r: Point) => triangle(isLava ? magma : positions, isLava ? heat : colors, c, p, q, r);
      add(a[i], b[i], a[j]); add(a[j], b[i], b[j]);
    }
  }
  function ring(x: number, z: number, y: number, radius: number, n: number, jagged: number[], turn = 0): Point[] {
    return jagged.slice(0, n).map((v, i) => {
      const a = i * Math.PI * 2 / n + turn;
      return [x + Math.cos(a) * radius * v, y, z + Math.sin(a) * radius * v];
    });
  }
  const n = 19, ratios = Array.from({length:n}, () => .78 + random() * .43);
  const apron = ring(0, 0, -.02, 1.28, n, ratios);
  const shoulder = ring(-.03, 0, .25, 1.07, n, ratios);
  const slope = ring(.01, -.01, corner ? .53 : .42, .83, n, ratios);
  for (let i=0;i<n;i++) {
    shoulder[i][1]+=(ratios[i]-.96)*.48;
    slope[i][1]+=(ratios[i]-.96)*.43+Math.sin(i*.94)*.036;
  }
  const lip = ring(.05, -.02, corner ? .84 : .55, .61, n, ratios);
  for (const p of lip) p[1] += (random() - .5) * .18;
  const inner = ring(.05, -.02, corner ? .64 : .40, .39, n, ratios);
  const heart = ring(.05, -.02, corner ? .66 : .42, 0, n, ratios);
  surface(apron, shoulder); surface(shoulder,slope); surface(slope,lip); surface(lip,inner); surface(inner,heart,true);

  // Thin veins sit just above individual slopes, so the heat appears between the rock faces.
  for (const i of [0, 4, 8, 12, 16]) {
    const j=(i+1)%n;
    const lerp=(a: Point,b: Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+.014,a[2]+(b[2]-a[2])*t];
    const t = .18 + random() * .60;
    const edges = [apron,shoulder,slope,lip].map((row, k)=>[lerp(row[i],row[j],t-.045+k*.013),lerp(row[i],row[j],t+.045+k*.013)] as [Point,Point]);
    for (let k=0;k<edges.length-1;k++) {
      const [a,b]=edges[k], [c,d]=edges[k+1];
      const color=lavaDark.clone().lerp(lavaHot,.32+k*.24);
      triangle(magma,heat,color,a,c,b); triangle(magma,heat,color,b,c,d);
    }
  }
  const pillars = corner ? 9 : 6;
  for (let i=0;i<pillars;i++) {
    const a=i*2.39996 + random()*.4, d=.69+random()*.33, x=Math.cos(a)*d, z=Math.sin(a)*d;
    const tall = (corner && Math.sin(a) < .2 ? 1.06 : .57) * (.6 + random() * .78);
    const r=.12+random()*.16, t=random()*.55, jag = Array.from({length:6},()=>.79+random()*.39);
    const base=ring(x,z,.06,r*1.25,6,jag,t);
    const body=ring(x+.08*Math.cos(a),z+.08*Math.sin(a),tall*.70,r,6,jag,t);
    const crown=ring(x+.19*Math.cos(a),z+.19*Math.sin(a),tall+.13,r*.55,6,jag,t);
    for (const p of crown) p[1] += random()*.18;
    surface(base,body);surface(body,crown);surface(crown,ring(x+.19*Math.cos(a),z+.19*Math.sin(a),tall+.13,0,6,jag,t));
  }
  // Basalt rubble with incandescent undersides, plus short hot fissures on the rim.
  for (let i=0; i<7; i++) {
    const a=i*2.39996+.32, d=1.02+random()*.17;
    const x=Math.cos(a)*d, z=Math.sin(a)*d;
    const ragged=Array.from({length:5},()=>.72+random()*.43);
    const b=ring(x,z,.03,.14+random()*.12,5,ragged,a);
    const mid=ring(x+.035,z,.14+random()*.08,.14,5,ragged,a);
    surface(b,mid);
    surface(mid,ring(x+.056,z,.22,.035,5,ragged,a));
    if (i%2===0) {
      const v=(k:number,o:number):Point=>[
        Math.cos(a+o)*(d-k), .045+k*.31, Math.sin(a+o)*(d-k),
      ];
      const p0=v(-.015,-.020), p1=v(-.015,.020), p2=v(.135,.016), p3=v(.135,-.009), p4=v(.23,.037);
      const hot=lavaDark.clone().lerp(lavaHot,.67);
      triangle(magma,heat,hot,p0,p2,p1); triangle(magma,heat,hot,p0,p3,p2);
      triangle(magma,heat,lavaHot,p2,p3,p4);
    }
  }
  // Fine cooled crust at the toe of the slope, with small breaks near the hot seams.
  for (let i=0;i<8;i++) {
    const a=i*2.39996+.88, x=Math.cos(a)*1.08, z=Math.sin(a)*1.05;
    const rough=Array.from({length:5},()=>.76+random()*.38);
    const scale=.065+random()*.055;
    const disk=ring(x,z,.06,scale,5,rough,a);
    const top=ring(x+.018,z,.106+random()*.044,scale*.71,5,rough,a);
    surface(disk,top); surface(top,ring(x+.019,z,.141,0,5,rough,a));
  }
  // The broken Caldera Gate is a landmark on the far corners. The open,
  // asymmetric silhouette frames the table without intruding into the card lanes.
  if (landmark) {
    const warm = new THREE.Color('#ff5a24');
    const core = new THREE.Color('#ffd577');
    const archRock = new THREE.Color('#27212e');
    const archEdge = new THREE.Color('#735a65');
    const chains = [
      [[-.83,.16,-.15,.44],[-.75,1.04,-.28,.41],[-.62,1.75,-.29,.33],[-.26,2.45,-.23,.22],[.16,2.72,-.16,.105]],
      [[.83,.15,-.02,.34],[.75,.91,-.13,.29],[.65,1.55,-.22,.26],[.34,2.04,-.26,.17],[.14,2.16,-.20,.085]],
    ];
    function between(a: Point,b: Point,t: number): Point {
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    }
    chains.forEach((chain,i)=>{
      const angles=[.80,1.95,3.05,4.20,5.37,6.37];
      const ribs=chain.map(([x,y,z,width], level)=>angles.map((a,index):Point=>[
        x+Math.cos(a)*width*(index===0?1.04:1), y*.76+(level===0?0:(random()-.5)*.105),z+Math.sin(a)*width*.79,
      ]));
      for(let j=0;j<ribs.length-1;j++) {
        const bottom=ribs[j],top=ribs[j+1];
        for(let k=0;k<bottom.length;k++){
          const kk=(k+1)%bottom.length;
          const rock=archRock.clone().lerp(archEdge,(k===0?.41:.12)+random()*.38);
          triangle(positions,colors,rock,bottom[k],top[k],bottom[kk]);
          triangle(positions,colors,rock.clone().multiplyScalar(.83),bottom[kk],top[k],top[kk]);
        }
        // A branching lava seam follows the front contour rather than floating in front of it.
        const ts=[.29,.65,.41,.73,.46];
        const face=(edge: Point[],t:number):Point=>{const v=between(edge[0],edge[1],t);v[2]+=.018;return v;};
        const l0=face(bottom,ts[j]-.05),r0=face(bottom,ts[j]+.05);
        const l1=face(top,ts[j+1]-.05),r1=face(top,ts[j+1]+.05);
        triangle(magma,heat,warm,l0,l1,r0); triangle(magma,heat,core,r0,l1,r1);
        if((j+i)%2===0)triangle(magma,heat,warm,face(bottom,ts[j]+.06),face(top,.91),between(r0,r1,.68));
      }
      const top=ribs[ribs.length-1], tip=chain[chain.length-1];
      for(let k=0;k<top.length;k++)triangle(positions,colors,archEdge,top[k],[tip[0]+.11,tip[1]*.76+.04,tip[2]],top[(k+1)%top.length]);
    });
    // Small hot fragments suspended in the gap provide a focal point without a solid wall.
    const gems: Point[]=[[.12,2.39,-.19],[-.07,2.53,-.04],[.37,2.43,-.27],[.02,2.15,-.02]];
    for(const [i,[x,peak,z]] of gems.entries()){
      const y=peak*.76;
      const w=i===0?.10:.042, h=w*1.54;
      triangle(magma,heat,core,[x,y+h,z],[x-w,y,z],[x,y-h,z]);
      triangle(magma,heat,warm,[x,y+h,z],[x,y-h,z],[x+w,y,z+.04]);
    }
  }
  function geometry(pos: number[], color: number[]) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    g.computeVertexNormals();
    return g;
  }
  return { basalt: geometry(positions,colors), veins: geometry(magma,heat) };
}

export function VolcanicOutcrop3D({ seed, corner, landmark, castShadow }: { seed: number; corner: boolean; landmark: boolean; castShadow: boolean }) {
  const { basalt, veins }=useMemo(()=>buildOutcrop(seed,corner,landmark),[seed,corner,landmark]);
  useEffect(()=>()=>{basalt.dispose();veins.dispose();},[basalt,veins]);
  return (
    <group name="volcanic-basalt-outcrop">
      <mesh geometry={basalt} castShadow={castShadow} receiveShadow={castShadow}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} onBeforeCompile={(shader)=>arenaSurfaceMaterial(shader,'VOLCANO')} roughness={.84} metalness={.13} />
      </mesh>
      <mesh geometry={veins}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}
