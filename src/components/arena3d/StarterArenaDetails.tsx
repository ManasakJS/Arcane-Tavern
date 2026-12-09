import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';
import { makeStarterSlate } from './starterSlate';
import { StarterTreeSprites } from './StarterTreeSprites';
import { StarterCourtyardProps } from './StarterCourtyardProps';

const gemColors = ['#777d82','#18756b','#356788','#504762','#985533'] as const;
const runeRadius = 1.48;
const flat: [number, number, number] = [-Math.PI/2,0,0];
const rnd = (i:number) => { const f=Math.sin(i*48.93+.78)*86423.79; return f-Math.floor(f); };

function inlayTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const c=canvas.getContext('2d');
  if (c) {
    const mid=384, circle=(r:number)=>{c.beginPath();c.arc(mid,mid,r,0,2*Math.PI);c.stroke();};
    c.lineWidth=2.7;
    for(const r of [80,146,225,296,346]) {
      c.strokeStyle=r===146?'#c59d61cc':'#8c97ab90';
      circle(r);
    }
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      c.strokeStyle='#b3b7c063';c.lineWidth=1.15;
      c.beginPath();
      c.moveTo(mid+Math.cos(a)*305,mid+Math.sin(a)*305);
      c.lineTo(mid+Math.cos(a+Math.PI*.75)*305,mid+Math.sin(a+Math.PI*.75)*305);
      c.stroke();
    }
    for(let i=0;i<16;i++) {
      const a=i*Math.PI/8,x=mid+Math.cos(a)*263,y=mid+Math.sin(a)*263;
      c.save();c.translate(x,y);c.rotate(a+Math.PI/2);
      c.strokeStyle='#c1ae887a';c.lineWidth=1.7;
      c.beginPath();c.moveTo(0,-7);c.lineTo(-4,0);c.lineTo(0,4);c.lineTo(4,0);c.closePath();c.stroke();
      c.restore();
    }
    c.strokeStyle='#d5af64b0';
    c.beginPath();c.moveTo(mid,mid-102);c.lineTo(mid+140,mid);
    c.lineTo(mid,mid+102);c.lineTo(mid-140,mid);c.closePath();c.stroke();
    c.lineWidth=2;circle(47);circle(64);
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;
  return t;
}

export function StarterArenaInlay() {
  const texture=useMemo(inlayTexture,[]);
  const rivets=useMemo(()=>{
    const dots=Array.from({length:60},(_,i)=>{
      const a=i*Math.PI/30;
      const base=new T.CylinderGeometry(.023,.024,.015,6);
      const dot=base.toNonIndexed();base.dispose();
      return dot.translate(Math.cos(a)*1.94,.066,Math.sin(a)*1.94);
    });
    const merged=mergeGeometries(dots)!;dots.forEach(d=>d.dispose());return merged;
  },[]);
  useEffect(()=>()=>{texture.dispose();rivets.dispose();},[texture,rivets]);

  return <group name="starter-arena-metal-inlay">
    <mesh position={[0,.035,0]} rotation={flat}>
      <ringGeometry args={[1.87,2.012,96]}/>
      <meshStandardMaterial color="#42454f" roughness={.55} metalness={.50}/>
    </mesh>
    <mesh position={[0,.052,0]} rotation={flat}>
      <torusGeometry args={[2.013,.021,5,96]}/>
      <meshStandardMaterial color="#79727a" roughness={.47} metalness={.62}/>
    </mesh>
    <mesh position={[0,.052,0]} rotation={flat}>
      <torusGeometry args={[1.875,.011,5,96]}/>
      <meshStandardMaterial color="#897b67" roughness={.48} metalness={.60}/>
    </mesh>
    <mesh geometry={rivets}><meshStandardMaterial color="#9d937d" metalness={.52} roughness={.44}/></mesh>
    <mesh position={[0,.042,0]} rotation={flat}>
      <planeGeometry args={[4.03,4.03]}/>
      <meshBasicMaterial map={texture} transparent opacity={.76} depthWrite={false}/>
    </mesh>
    <mesh position={[0,.039,0]} rotation={flat}>
      <planeGeometry args={[10.34,.019]}/>
      <meshBasicMaterial color="#b99754" transparent opacity={.75}/>
    </mesh>
    {gemColors.map((color,i)=>{
      const a=i*2*Math.PI/5-Math.PI/2;
      return <group key={color} position={[Math.cos(a)*runeRadius,.036,Math.sin(a)*runeRadius]}>
        <mesh><cylinderGeometry args={[.148,.164,.032,18]}/><meshStandardMaterial color="#3d3d43" metalness={.54} roughness={.56}/></mesh>
        <mesh position={[0,.022,0]} rotation={flat}><torusGeometry args={[.108,.012,5,18]}/><meshStandardMaterial color="#a18f75" metalness={.48} roughness={.49}/></mesh>
        <mesh position={[0,.023,0]}><cylinderGeometry args={[.094,.096,.021,18]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.14} roughness={.32}/></mesh>
      </group>;
    })}
  </group>;
}

export function StarterArenaBorder({ half }: {half:-1|1}) {
  const slate=useMemo(makeStarterSlate,[]);
  const foliage=useMemo(()=>{
    const parts:T.BufferGeometry[]=[];
    for(const dir of [-1,1]) for(let i=0;i<25;i++){
      const n=i+dir*100+half*183;
      const x=dir*(5.72+rnd(n)*.91);
      const z=half*(i%4 ? 3.64+rnd(n+2)*1.11 : .68+rnd(n+2)*3.12);
      const r=.022+rnd(n+15)*.056;
      const g=new T.IcosahedronGeometry(r,0).scale(.85,.50+rnd(n+33),.70);
      g.translate(x,-.11+rnd(n+1)*.19,z);
      const color=new T.Color(i%3===0?'#77608c':i%4===0?'#9e8050':'#53465c');
      const count=g.getAttribute('position').count;
      g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:count},()=>color.toArray()).flat(),3));
      parts.push(g);
    }
    const geo=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());return geo;
  },[half]);
  useEffect(()=>()=>{slate.dispose();foliage.dispose();},[slate,foliage]);
  return <group name="starter-arena-low-border">
    <mesh position={[0,-.058,half*4.19]} rotation={flat} receiveShadow>
      <planeGeometry args={[14.1,2.56]}/>
      <meshStandardMaterial color="#80736a" map={slate} roughness={.91} onBeforeCompile={s=>arenaSurfaceMaterial(s,'STONE')}/>
    </mesh>
    <mesh geometry={foliage} receiveShadow><meshStandardMaterial vertexColors roughness={.95}/></mesh>
    <StarterCourtyardProps half={half}/>
    <StarterTreeSprites half={half}/>
  </group>;
}
