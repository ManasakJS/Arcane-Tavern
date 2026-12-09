import { useEffect, useMemo } from 'react';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ArenaBiome } from './FieldBiomeTerrain3D';
import { bevelBlock, taperedCurve, weatheredStone } from './arenaLandmarkGeometry';
import { arenaSurfaceMaterial } from './arenaSurfaceMaterial';

export type LandmarkBiome = Exclude<ArenaBiome, 'VOLCANO'>;
type XYZ = [number, number, number];
const zero: XYZ = [0, 0, 0];
const unit: XYZ = [1, 1, 1];
const PI = Math.PI;

// Geometry is batched into rock/metal and emissive detail, irrespective of prop count.
function makeLandmark(biome: LandmarkBiome, satellite: boolean) {
  const solid: T.BufferGeometry[] = [], glow: T.BufferGeometry[] = [];
  function add(shape: T.BufferGeometry, tint: string, p = zero, scale = unit, angle = zero, light = false) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (g !== shape) shape.dispose();
    const color = new T.Color(tint), position = g.getAttribute('position');
    const vertexColors = new Float32Array(position.count * 3);
    for (let i=0;i<position.count;i++) {
      const shade = light ? 1 : .91 + .09 * Math.sin(position.getY(i) * 7 + position.getZ(i) * 3 + 1);
      vertexColors.set([color.r * shade, color.g * shade, color.b * shade],i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(vertexColors,3));
    g.deleteAttribute('uv');
    const matrix = new T.Matrix4().compose(new T.Vector3(...p),new T.Quaternion().setFromEuler(new T.Euler(...angle)),new T.Vector3(...scale));
    g.applyMatrix4(matrix);
    (light ? glow : solid).push(g);
  }
  const box=(p:XYZ,s:XYZ,c:string,a=zero,lit=false)=> add(bevelBlock(),c,p,s,a,lit);
  const crystal=(p:XYZ,s:XYZ,c:string,a=zero,lit=false)=> add(new T.OctahedronGeometry(1),c,p,s,a,lit);
  const rock=(p:XYZ,s:XYZ,c:string,a=zero)=> add(weatheredStone(p[0]*1.3+p[1]*2.7+p[2]*3.1,biome==='FOREST' && p[1]>.82),c,p,s,a);
  const disk=(p:XYZ,top:number,bottom:number,h:number,c:string,n=9)=>add(new T.CylinderGeometry(top,bottom,h,n),c,p);
  const ring=(p:XYZ,r:number,w:number,c:string,a=zero,lit=false)=>add(new T.TorusGeometry(r,w,8,56),c,p,unit,a,lit);
  const vine=(path:XYZ[],w:number,c:string,lit=false)=>add(taperedCurve(path,w,biome==='FOREST'?'vine':'gentle'),c,zero,unit,zero,lit);
  const tile=(c:string,trim:string)=>{
    disk([0,.07,0],.96,1.18,.16,c,8);
    disk([0,.19,0],.91,1,.13,trim,8);
    for(let i=0;i<8;i++){
      const a=i*PI/4+.21;
      rock([Math.cos(a)*1.01,.18,Math.sin(a)*.87],[.29,.23,.25],i%2?c:trim,[0,a,0]);
    }
  };
  if(satellite){
    // Separate side props support the main landmark without duplicating its silhouette.
    switch(biome){
      case 'STONE': {
        tile('#3a3543','#645b68');
        rock([-.22,.43,0],[.53,.55,.45],'#706477',[0,.48,.17]);
        rock([.42,.29,.17],[.37,.35,.31],'#5b5969',[0,.25,-.27]);
        for(let i=0;i<3;i++)box([-.31+i*.11,.48+i*.05,.37],[.085,.020,.023],'#c8a9ee',[0,0,-.23],true);
        break;
      }
      case 'CITADEL': {
        tile('#60503d','#a18050');
        disk([0,.53,0],.32,.45,.74,'#9e784c',7);
        disk([0,.94,0],.44,.32,.15,'#d0a76c',7);
        crystal([0,1.15,0],[.17,.24,.17],'#ffd285',[0,.4,0],true);
        for(let i=0;i<5;i++){
          const a=i*PI*2/5;
          box([Math.cos(a)*.37,1.02,Math.sin(a)*.37],[.12,.11,.12],'#ddbc84');
        }
        break;
      }
      case 'SANCTUARY': {
        tile('#666580','#c8becc');
        disk([0,.39,0],.40,.54,.25,'#ded5df',8);
        ring([0,.49,0],.41,.023,'#d5b48c',[PI/2,0,0]);
        crystal([0,.88,0],[.18,.41,.16],'#ede3fa',[.18,0,.17]);
        crystal([0,1.26,0],[.071,.14,.057],'#ffe0a0',zero,true);
        break;
      }
      case 'OCEAN': {
        tile('#184650','#498681');
        for(const d of [-1,1]){
          vine([[d*.16,.15,.10],[d*.30,.55,.16],[d*.51,.94,.23]],.085,'#dc7e77');
          vine([[d*.28,.40,.15],[d*.55,.59,.32],[d*.72,.68,.40]],.049,'#ffa794');
          vine([[d*.36,.53,.13],[d*.20,.67,.31],[d*.11,.77,.35]],.039,'#a787c4');
        }
        crystal([0,.61,.42],[.14,.20,.09],'#93fce8',[0,.21,0],true);
        break;
      }
      case 'NECROPOLIS': {
        tile('#222739','#474058');
        box([0,.47,0],[.59,.48,.57],'#524765',[.04,.12,-.08]);
        box([.06,.80,0],[.66,.17,.62],'#685672',[.08,.19,-.20]);
        ring([0,.50,.295],.14,.022,'#ac82d6',zero,true);
        crystal([0,1.10,0],[.11,.16,.11],'#c89ef0',[.1,.35,.23],true);
        break;
      }
      case 'FOREST': {
        tile('#342a24','#52654a');
        for(const k of [-1,0,1]){
          vine([[k*.34,.18,.21],[k*.30,.36,.02],[k*.41,.68,-.04]],.11,'#664734');
          rock([k*.40,.69+Math.abs(k)*.08,-.05],[.24,.15,.26],k?'#7f9551':'#a7ba50');
        }
        for(let i=0;i<4;i++)rock([-.40+i*.23,.25,.52],[.15,.069,.15],i%2?'#d79c67':'#a27553');
        crystal([0,.59,.38],[.072,.16,.05],'#d1e69b',zero,true);
        break;
      }
      case 'CHRONOS': {
        tile('#363b4c','#677888');
        disk([0,.36,0],.43,.48,.25,'#6d7d94',8);
        ring([0,.63,0],.37,.044,'#bd9c61',[PI/2-.35,.11,0]);
        ring([0,.70,0],.29,.025,'#9ae1e1',[PI/2+.49,0,.14],true);
        crystal([0,.83,0],[.14,.27,.14],'#a5c8d9',[.21,.42,.16]);
        break;
      }
    }
  } else   switch(biome) {
    case 'STONE': {
      tile('#3a3543','#645b68');
      for(const d of [-1,1]){
        rock([d*.61,.69,0],[.44,.82,.35],'#7d7680',[0,.2,d*-.22]);
        rock([d*.46,1.33,0],[.31,.50,.27],'#504b5e',[0,.2,d*-.31]);
        for(let i=0;i<3;i++) box([d*(.60-i*.055),.61+i*.21,.29],[.16,.035,.025],'#b8a5df',[0,0,d*.35],true);
      }
      rock([0,1.70,0],[.68,.26,.32],'#928693',[.07,0,.16]);
      ring([0,1.15,.04],.30,.035,'#75638d');
      vine([[-.71,1.34,.24],[-.62,1.19,.32],[-.71,1.03,.35],[-.58,.82,.326]],.017,'#292738');
      vine([[.76,1.16,.25],[.66,1.06,.34],[.73,.97,.35],[.65,.82,.31]],.015,'#343344');
      for(let i=0;i<6;i++)rock([-.64+i*.24,.22,.70-i%2*.06],[.115,.05,.09],i%2?'#756c7a':'#393745',[0,i*.9,i*.21]);
      crystal([0,1.15,.06],[.12,.23,.10],'#bc9eea',[0,.2,.1],true);
      for(let i=0;i<3;i++) {
        const x=(i-1)*.15;
        box([x,.329,.66],[.075,.02,.037],i===1?'#b8a3df':'#817393',[0,i*.42,0],i===1);
      }
      break;
    }
    case 'OCEAN': {
      tile('#184650','#498681');
      const curl:XYZ[]=[[-.83,.23,0],[-.72,.65,-.1],[-.49,1.15,-.16],[-.06,1.58,-.11],[.48,1.53,0],[.68,1.28,.16],[.58,1.05,.23]];
      vine(curl,.21,'#208a9e'); vine(curl.map(([x,y,z])=>[x,y+.09,z+.13]),.072,'#8af4de',true);
      vine([[-.91,.32,.18],[-.60,.53,.24],[-.30,.87,.25],[.04,1.13,.19],[.31,1.09,.24]],.095,'#4fb9b7');
      for(let d of [-1,1]) {
        const x=d*.66;
        vine([[x,.17,.44],[x,.44,.43],[x+d*.14,.68,.40]],.058,'#ef8d76');
        vine([[x,.33,.43],[x-d*.17,.49,.52],[x-d*.22,.58,.47]],.038,'#ffb58d');
        vine([[x,.42,.42],[x+d*.16,.49,.52]],.035,'#e97a81');
      }
      for(let i=0;i<7;i++) crystal([-.49+i*.15,.29+Math.sin(i*2)*.09,.67],[.04,.072,.033],'#7ce5cf',[0,i,.2],true);
      for(let i=0;i<5;i++){
        const x=.30+Math.sin(i*2.1)*.22,y=.72+i*.14,z=.35+Math.sin(i)*.15;
        add(new T.IcosahedronGeometry(1,1),i%2?'#8fc7cb':'#c5f4e7',[x,y,z],[.039+i*.004,.032+i*.004,.038+i*.004]);
      }
      for(let i=0;i<4;i++)vine([[-.78+i*.10,.241,.69],[-.45+i*.12,.255,.76],[-.17+i*.12,.241,.63]],.011,'#a5cabe');
      for(let i=0;i<4;i++){
        const a=(i-1.5)*.26;
        rock([a,.247,.77-i*.115],[.071,.039,.079],i%2?'#d8a59b':'#97b9b4',[.14,i*.47,.22]);
      }
      break;
    }
    case 'FOREST': {
      tile('#342a24','#52654a');
      const root:XYZ[]=[[-.66,.17,0],[-.54,.79,0],[-.41,1.43,-.06],[.07,1.66,-.07],[.52,1.45,0],[.77,.93,.06]];
      vine(root,.22,'#634331'); vine(root.map(([x,y,z])=>[x+.04,y,z+.16]),.073,'#9d7150');
      for(let i=0;i<6;i++){
        const a=i*PI/3, x=Math.cos(a),z=Math.sin(a);
        vine([[x*.37,.55,z*.23],[x*.65,.24,z*.54],[x*1.06,.17,z*.83]],.085,'#52392d');
      }
      [[-.47,1.30,-.19],[-.40,1.66,-.13],[.02,1.85,-.1],[.44,1.65,-.12],[.70,1.28,-.13]].forEach(([x,y,z],i)=>{
        rock([x,y,z],[.31,.29,.30],i%2?'#4f974f':'#337e52',[.2,i,.3]);
        rock([x+.18,y+.04,z+.12],[.24,.19,.20],'#7eb968',[.2,i,0]);
      });
      crystal([.03,1.04,.08],[.19,.32,.14],'#c9ee7b',[0,.28,-.11],true);
      for(const d of [-1,1]){disk([d*.62,.31,.59],.025,.045,.22,'#d5ad76',6);rock([d*.62,.46,.59],[.145,.06,.14],'#f3a46b');}
      vine([[-.60,.25,.63],[-.58,.63,.28],[-.47,1.02,.23],[-.33,1.43,.16]],.034,'#a7bb63');
      vine([[.75,.29,.59],[.62,.58,.42],[.41,.65,.27]],.041,'#7ca24c');
      for(let i=0;i<8;i++)rock([-.76+(i%4)*.16,.28+Math.floor(i/4)*.025,.45+i%3*.10],[.108,.033,.073],i%2?'#6f8b3b':'#9cad66',[0,.4*i,.22*i]);
      for(const d of [-1,1]){
        vine([[d*.49,.18,.68],[d*.55,.33,.72],[d*.58,.43,.70]],.024,'#bc9971');
        rock([d*.58,.45,.7],[.083,.04,.078],'#d98059',[.12,0,d*.19]);
      }
      break;
    }
    case 'CITADEL': {
      tile('#60503d','#a18050');
      box([0,.31,0],[1.56,.24,.83],'#b49562');
      for(const d of [-1,1]){
        disk([d*.66,.80,0],.25,.32,1.06,'#a98048',6);
        disk([d*.66,1.32,0],.32,.27,.18,'#dabe79',6);
        disk([d*.66,1.53,0],.01,.32,.30,'#324954',6);
        for(let i=0;i<3;i++) box([d*.66,.42+i*.24,.22],[.32,.035,.08],'#6f543c',[0,d*.10,0]);
        box([d*.66,.95,.30],[.072,.25,.020],'#ffd17c',zero,true);
      }
      box([0,1.22,-.06],[1.18,.19,.53],'#d0ad6b');
      for(let i=-2;i<=2;i++)box([i*.215,1.39,-.06],[.13,.18,.37],'#d7bb7f');
      crystal([0,1.12,.24],[.20,.26,.085],'#5ba5ae');
      crystal([0,1.14,.32],[.065,.12,.031],'#e3d47d',zero,true);
      vine([[-.21,1.19,.325],[0,1.26,.33],[.21,1.19,.325]],.016,'#ddbe7b');
      for(const x of [-.29,.29])crystal([x,.43,.68],[.060,.064,.052],'#ab875a',[0,.34,0]);
      for(let i=0;i<3;i++)box([0,.16+i*.073,.82-i*.15],[1.02-i*.10,.10,.22],i%2?'#9d7845':'#c9a671');
      for(const d of [-1,1]){
        box([d*.87,.66,.21],[.095,.49,.24],'#8e683f',[0,0,d*-.12]);
        disk([d*.66,1.65,0],.007,.028,.15,'#ecc179',5);
        for(let i=0;i<4;i++)box([d*(.53+i%2*.23),.48+i*.15,.260],[.055,.074,.025],'#d7b980',[0,0,.03*d]);
      }
      break;
    }
    case 'SANCTUARY': {
      tile('#666580','#c8becc');
      disk([0,.41,0],.43,.58,.27,'#b3acbf',8);
      crystal([0,1.11,.025],[.22,.70,.19],'#d7d0e5',[0,PI/4,.08]);
      for(const d of [-1,1]){
        const path:XYZ[]=[[d*.17,.64,.02],[d*.47,1.05,.06],[d*.83,1.62,.02],[d*.98,1.79,-.13]];
        vine(path,.074,'#d1b3a0');
        for(let i=0;i<5;i++) crystal([d*(.35+i*.12),.82+i*.145,.08-i*.028],[.13,.33-i*.027,.10],i%2?'#b9b3d3':'#e6d9e5',[0,0,d*(-.44-i*.13)]);
      }
      ring([0,1.63,.02],.34,.027,'#ffd184',zero,true);
      crystal([0,1.63,.065],[.115,.21,.086],'#fff0ae',[0,0,.02],true);
      ring([0,.52,0],.435,.017,'#b49166',[PI/2,0,0]);
      ring([0,1.63,.018],.387,.014,'#ae8c79',[0,.16,0]);
      for(let i=0;i<5;i++){
        const a=(i-2)*.33;
        crystal([Math.sin(a)*.45,.456,Math.cos(a)*.45],[.034,.027,.027],'#e5ba8e',[0,a,0]);
      }
      for(const d of [-1,1]){
        vine([[d*.23,.73,.13],[d*.47,1.05,.162],[d*.71,1.45,.11],[d*.89,1.62,.04]],.015,'#d6ae84');
        crystal([d*.46,.27,.60],[.068,.14,.049],'#efdbb6',[0,0,d*.22]);
      }
      break;
    }
    case 'NECROPOLIS': {
      tile('#222739','#474058');
      box([0,.43,-.04],[1.58,.39,.85],'#3b344c');
      for(const d of [-1,1]){
        box([d*.61,.98,-.04],[.27,1.09,.33],'#5a4c65',[0,0,d*.12]);
        crystal([d*.67,1.62,-.05],[.19,.39,.16],'#4d3d68',[0,.24,d*.16]);
        crystal([d*.72,1.64,.04],[.066,.16,.038],'#d28bfa',zero,true);
        box([d*.84,.42,.64],[.20,.31,.10],'#72617c',[.13,0,d*.16]);
      }
      box([0,.96,.20],[.54,.81,.28],'#292139',[.12,0,.1]);
      ring([0,1.02,.375],.215,.025,'#bc71f8',zero,true);
      crystal([0,1.04,.41],[.088,.22,.052],'#e6a0ff',[0,.2,.12],true);
      for(let i=0;i<3;i++){
        const x=(i-1)*.17;
        box([x,.65,.346],[.064,.017,.025],i===1?'#be8ace':'#82668e',[0,0,(i-1)*.39]);
      }
      for(let i=0;i<3;i++)box([0,.16+i*.075,.79-i*.14],[.89-i*.08,.10,.24],i%2?'#4f405e':'#62516b');
      for(let d of [-1,1]){
        for(let i=0;i<3;i++)box([d*.59,.60+.14*i,.134],[.10,.026,.025],'#aa82ba',[0,0,d*.43]);
        disk([d*.40,.32,.61],.078,.057,.19,'#685171',6);
        crystal([d*.40,.47,.61],[.047,.092,.035],'#bd8dff',[0,0,d*-.15],true);
      }
      break;
    }
    case 'CHRONOS': {
      tile('#363b4c','#677888');
      disk([0,.40,0],.22,.44,.38,'#a88960',10);
      disk([0,.60,0],.39,.23,.16,'#6c8698',10);
      ring([0,1.13,0],.58,.056,'#e3bb7d',[.09,.09,.13]);
      ring([0,1.13,0],.47,.037,'#88b7c1',[.50,.69,.05]);
      ring([0,1.13,0],.37,.022,'#7ee6e7',[.52,-.58,.27],true);
      crystal([0,1.13,0],[.17,.27,.17],'#8fdfe9',[.18,.3,.15],true);
      for(let i=0;i<12;i++){
        const a=i*PI/6;
        box([Math.cos(a)*.59,1.13+Math.sin(a)*.59,.06],[.105,.05,.08],i%3?'#9c7f5a':'#ffe0a7',[0,0,a],i%3===0);
      }
      for(const d of [-1,1]) crystal([d*.75,.44,.21],[.14,.24,.14],'#99b4c4',[0,.4,d*.17]);
      ring([0,.34,0],.64,.025,'#bca163',[PI/2,0,0]);
      ring([0,.39,0],.50,.015,'#607e8d',[PI/2,0,0]);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        box([Math.cos(a)*.67,.34,Math.sin(a)*.67],[.11,.045,.07],'#ba9c61',[0,-a,0]);
      }
      vine([[0,.69,.24],[.14,.86,.42],[.18,.96,.40]],.024,'#a8c8d3');
      for(let i=0;i<6;i++){
        const a=i*PI/3;
        crystal([Math.cos(a)*.39,.425,Math.sin(a)*.39],[.028,.049,.028],'#92bdcc',[0,a,0]);
      }
      break;
    }
  }
  function batch(parts:T.BufferGeometry[]) {
    const output=mergeGeometries(parts);
    parts.forEach(p=>p.dispose());
    if(!output)throw new Error('Arena landmark geometry could not be batched');
    return output;
  }
  return {surface:batch(solid), detail:batch(glow)};
}

export function ArenaLandmark3D({biome,castShadow,satellite=false}: {biome:LandmarkBiome;castShadow:boolean;satellite?:boolean}) {
  const {surface,detail}=useMemo(()=>makeLandmark(biome,satellite),[biome,satellite]);
  useEffect(()=>()=>{surface.dispose();detail.dispose();},[surface,detail]);
  return <group name={`arena-landmark-${biome.toLowerCase()}`}>
    <mesh geometry={surface} castShadow={castShadow}>
      <meshStandardMaterial vertexColors onBeforeCompile={(shader)=>arenaSurfaceMaterial(shader,biome)} roughness={biome==='CHRONOS'?.46:.76} metalness={biome==='CHRONOS'?.43:.10}/>
    </mesh>
    <mesh geometry={detail}><meshBasicMaterial vertexColors toneMapped={false}/></mesh>
  </group>;
}
