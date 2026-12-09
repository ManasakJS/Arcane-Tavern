import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { weatheredStone } from './arenaLandmarkGeometry';
import type { ArenaBiome } from './FieldBiomeTerrain3D';

type Profile = { edge:number; dune:number; trim:string; ground:string; accent:string; ledges:number; }
export const sculpt: Record<ArenaBiome,Profile>={
 STONE:{edge:.19,dune:.23,trim:'#6e5035',ground:'#514e4c',accent:'#bd9858',ledges:2},
 CITADEL:{edge:.13,dune:.15,trim:'#9f7844',ground:'#775b3e',accent:'#ddbc72',ledges:3},
 SANCTUARY:{edge:.29,dune:.09,trim:'#aba7be',ground:'#7c7899',accent:'#f1d5ac',ledges:3},
 OCEAN:{edge:.34,dune:.19,trim:'#398384',ground:'#205f70',accent:'#a5ead9',ledges:2},
 NECROPOLIS:{edge:.17,dune:.22,trim:'#4d3d60',ground:'#393344',accent:'#b47be2',ledges:3},
 VOLCANO:{edge:.22,dune:.25,trim:'#4f2d34',ground:'#2d2028',accent:'#ea6d39',ledges:3},
 FOREST:{edge:.25,dune:.30,trim:'#455b3b',ground:'#374c34',accent:'#91be64',ledges:2},
 CHRONOS:{edge:.16,dune:.12,trim:'#435875',ground:'#33425c',accent:'#c9ae70',ledges:3},
};
const fract=(x:number)=>x-Math.floor(x);
const rand=(n:number)=>fract(Math.sin(n*93.3149+73.17)*3458.125);
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const materialTint=new T.Color();

function append(list:T.BufferGeometry[], mesh:T.BufferGeometry, x:number,y:number,z:number, tint:string) {
 const g=mesh.index?mesh.toNonIndexed():mesh;
 if(g!==mesh)mesh.dispose();
 g.translate(x,y,z);
 g.deleteAttribute('uv');
 const p=g.getAttribute('position'), c=new Float32Array(p.count*3);
 materialTint.set(tint);
 for(let i=0;i<p.count;i++){
  const wear=.84+.16*rand(p.getX(i)*.7+p.getY(i)*.9+p.getZ(i)*.8);
  c.set([materialTint.r*wear,materialTint.g*wear,materialTint.b*wear],i*3);
 }
 g.setAttribute('color',new T.BufferAttribute(c,3));
 list.push(g);
}
function pack(list:T.BufferGeometry[]) {
 const merged=mergeGeometries(list);
 list.forEach(x=>x.dispose());
 if(!merged)throw new Error('Arena sculpt geometry batch was empty');
 return merged;
}

// Sculpted table keeps the level card area; only the profile and corners change.
export function sculptDeck(biome:ArenaBiome) {
 const p=sculpt[biome], sea=biome==='OCEAN', width=sea?10.7:11.4, depth=sea?3.3:4.04;
 const d=depth*.5, w=width*.5, chamfer=p.edge*(sea?1.8:1.1);
 const path=new T.Shape();
 const points=[[-w+chamfer,-d],[w-chamfer,-d],[w,-d+chamfer],[w,d-chamfer],[w-chamfer,d],[-w+chamfer,d],[-w,d-chamfer],[-w,-d+chamfer]];
 points.forEach(([x,z],i)=>i?path.lineTo(x,z):path.moveTo(x,z));
 path.closePath();
 const g=new T.ExtrudeGeometry(path,{depth:.20,steps:1,bevelEnabled:true,bevelSize:.024,bevelThickness:.025,bevelSegments:2});
 g.rotateX(-Math.PI/2);g.translate(0,-.105,0);
 const pos=g.getAttribute('position'),uv=g.getAttribute('uv');
 for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)/width+.5,pos.getZ(i)/depth+.5);
 return g;
}
export function sculptSurround(biome:ArenaBiome, side:number){
 const p=sculpt[biome], g=new T.PlaneGeometry(32,13,36,24);
 g.rotateX(-Math.PI/2);
 const a=g.getAttribute('position');
 for(let i=0;i<a.count;i++){
  const x=a.getX(i), z=a.getZ(i), worldZ=z+side*6.5;
  const effect=Math.min(1,Math.max(0,Math.max(Math.abs(x)-4.6,Math.abs(worldZ)-2.9)*.48));
  const wave=.44*Math.sin(x*.62+worldZ*.91)+.26*Math.cos(x*1.1-worldZ*.64)+.3*Math.sin(worldZ*2.03-x*1.2);
  a.setY(i,(wave*.95-.09)*effect*p.dune);
 }
 g.computeVertexNormals();
 return g;
}

export function sculptRim(biome:ArenaBiome,side:number){
 const p=sculpt[biome], list:T.BufferGeometry[]=[], light:T.BufferGeometry[]=[];
 const sea=biome==='OCEAN', outerZ=(sea?1.66:2.01)*side;
 for(let j=0;j<p.ledges;j++){
  const h=.075-j*.016;
  append(list,new RoundedBoxGeometry((sea?10.73:11.56)-j*.15,h,(biome==='STONE'?.088:.18)+(j%2)*.048,2,Math.min(.033,h*.42)),0,.101-j*.065,outerZ-j*.028*side,j===0?p.accent:p.trim);
  for(const s of [-1,1])append(list,new RoundedBoxGeometry((biome==='STONE'?.095:.16)-(j%2)*.02,h,(sea?3.26:4.02)-j*.10,2,Math.min(.033,h*.42)),s*((sea?5.32:5.70)-j*.036),.101-j*.065,0,j===0?p.accent:p.trim);
 }
 for(let i=0;i<16;i++){
  const x=lerp(-5.05,5.05,i/15);
  const depth=(i%4===0?.072:i%2===0?.049:.038);
  const stud=new T.CylinderGeometry(depth,depth*1.1,.028,biome==='CHRONOS'?8:4);
  stud.rotateY(Math.PI/4);
  append(i%4===0?light:list,stud,x,.145,outerZ,p.accent);
 }
 for(const x of [-1,1]){
  // Sculpted apron chunks and seams; outside the lane hitboxes.
  for(let i=0;i<7;i++){
   const stone=weatheredStone(26+side*4+x*2+i,biome==='FOREST');
   stone.scale(.14+rand(i+6)*.32,.08+rand(i+21)*.13,.13+rand(i+41)*.26);
   stone.rotateY(rand(i+12)*Math.PI);
   append(list,stone,x*(5.61+rand(i+3)*.40),-.12+rand(i)*.08,lerp(-1.73,1.73,i/6),i%2?p.trim:p.ground);
  }
 }
 return {solid:pack(list),inlays:pack(light)};
}

export function sculptBackdrop(biome:ArenaBiome,side:number) {
 const p=sculpt[biome], list:T.BufferGeometry[]=[], lit:T.BufferGeometry[]=[];
 const rubble=(x:number,y:number,z:number,w:number,h:number,d:number,n:number,t=p.ground)=>{
  const g=weatheredStone(n,biome==='FOREST');g.scale(w,h,d);g.rotateY(rand(n)*Math.PI);
  append(list,g,x,y,z,t);
 };
 for(let i=0;i<14;i++){
  const angle=(i/13)*Math.PI;
  const x=Math.cos(angle)*(6.97+.31*rand(i+4));
  const z=side*(.66+Math.sin(angle)*(4.81+.37*rand(i+32)));
  const n=i+19+side*89;
  // Gaps create visual rhythm: one cluster, then a low quiet span.
  const taper=(side<0?1:.72)*(i%3===1?1:i%3===0?.71:.58);
  const h=(.19+.32*rand(n))*taper;
  rubble(x,-.15+h*.24,z,(.40+rand(n+1)*.57)*taper,h,(.34+rand(n+2)*.36)*taper,n);
  rubble(x+.38,-.10,z+.35*side,.22*taper,.12*taper,.30*taper,n+43,p.trim);
  if(i%3===1)for(let j=0;j<3;j++){
   const offset=(j-.9)*.147;
   rubble(x+.35+offset,-.10,z+(.56+j*.07)*side,.055+.040*rand(n+j),.045,.075,n+j+10,p.trim);
  }
  if(i%3===1){
   switch(biome){
    case 'STONE': {
     const arch=new T.CylinderGeometry(.23,.34,.61+h,6);
     arch.rotateZ(.16-rand(n)*.33);
     append(list,arch,x,.12,z,p.trim);
     break;
    }
    case 'CITADEL': {
     for(let j=0;j<2;j++)append(list,new RoundedBoxGeometry(.52-j*.08,.20,.44,2,.03),x,.02+j*.18,z,p.trim);
     append(list,new RoundedBoxGeometry(.20,.11,.205,2,.025),x,.42,z,p.accent);
     break;
    }
    case 'SANCTUARY': {
     append(list,new T.CylinderGeometry(.12,.17,.57+h,8),x,.19,z,p.trim);
     append(list,new T.CylinderGeometry(.24,.13,.095,8),x,.50+h*.42,z,p.accent);
     break;
    }
    case 'OCEAN': {
     const shell=new T.OctahedronGeometry(.29);
     shell.scale(.62,1,.68).rotateZ(.43);
     append(lit,shell,x,.10,z,p.accent);
     rubble(x-.15,.12,z,.18,.29,.20,n+31,'#a15d79');
     break;
    }
    case 'NECROPOLIS': {
     const marker=new RoundedBoxGeometry(.31,.66,.16,2,.043);
     marker.rotateZ(rand(n)*.26-.13);
     append(list,marker,x,.26,z,p.trim);
     append(lit,new T.OctahedronGeometry(.095),x,.29,z+side*.075,p.accent);
     break;
    }
    case 'VOLCANO': {
     rubble(x,.26,z,.23,.55,.24,n+9,p.trim);
     const seam=new T.OctahedronGeometry(.18).scale(1.20,.17,.82).rotateY(rand(n)*Math.PI);
     append(lit,seam,x+.36,-.06,z,p.accent);
     break;
    }
    case 'FOREST': {
     append(list,new T.CylinderGeometry(.072,.15,.56,7),x,.12,z,'#574631');
     rubble(x,.51,z,.44,.28,.38,n+17,'#4f713d');
     rubble(x-.29,.33,z+.16*side,.20,.21,.20,n+27,'#6b914b');
     break;
    }
    case 'CHRONOS': {
     append(list,new T.CylinderGeometry(.21,.27,.29,9),x,.02,z,p.trim);
     const gear=new T.TorusGeometry(.20,.034,6,24).rotateX(-Math.PI/2);
     append(list,gear,x,.23,z,p.accent);
     append(lit,new T.OctahedronGeometry(.069),x,.27,z,'#93dbe9');
     break;
    }
   }
  }
 }
 return {surface:pack(list), sparks:lit.length?pack(lit):null};
}
