import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { weatheredStone } from './arenaLandmarkGeometry';
import type { ArenaBiome } from './FieldBiomeTerrain3D';

type Profile = { edge:number; dune:number; trim:string; ground:string; accent:string; ledges:number; }
export const sculpt: Record<ArenaBiome,Profile>={
 STONE:{edge:.16,dune:.14,trim:'#cbb68e',ground:'#b39c74',accent:'#dfc07a',ledges:2},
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

type RimPalette = { curb: string; molding: string; filament: string };
const BIOME_RIM_COLORS: Record<ArenaBiome, RimPalette> = {
 STONE:      { curb: '#d8c5a0', molding: '#e2be72', filament: '#fff2c6' },
 VOLCANO:    { curb: '#26181a', molding: '#c85a2b', filament: '#ff9e52' },
 OCEAN:      { curb: '#1b3540', molding: '#4ea8a8', filament: '#99f6e4' },
 FOREST:     { curb: '#243322', molding: '#79a853', filament: '#bef264' },
 CITADEL:    { curb: '#453624', molding: '#d9a84e', filament: '#fde68a' },
 SANCTUARY:  { curb: '#4b485e', molding: '#d8c59e', filament: '#fef3c7' },
 NECROPOLIS: { curb: '#261f36', molding: '#8a5cc2', filament: '#d8b4fe' },
 CHRONOS:    { curb: '#243042', molding: '#8ca4bd', filament: '#a5f3fc' },
};

// Sculpted table keeps the unified playable stone card area across all 8 biomes.
export function sculptDeck(biome:ArenaBiome) {
 const p=sculpt[biome], width=11.4, depth=4.04;
 const d=depth*.5, w=width*.5, chamfer=p.edge*1.1;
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
 const palette = BIOME_RIM_COLORS[biome];
 const solidParts: T.BufferGeometry[] = [];
 const inlayParts: T.BufferGeometry[] = [];
 const glowParts: T.BufferGeometry[] = [];

 // 1. Recessed inner shadow channel (sits just below stone deck surface +0.120)
 const innerChannelColor = biome === 'STONE' ? '#7b6545' : '#181411';
 append(solidParts, new RoundedBoxGeometry(11.42, 0.024, 0.08, 1, 0.006), 0, 0.104, 1.985 * side, innerChannelColor);
 for (const sx of [-1, 1]) {
  append(solidParts, new RoundedBoxGeometry(0.08, 0.024, 3.98, 1, 0.006), sx * 5.67, 0.104, -0.01 * side, innerChannelColor);
 }

 // 2. Stepped outer carved stone curb grounding the board into the biome courtyard
 append(solidParts, new RoundedBoxGeometry(11.78, 0.185, 0.15, 2, 0.025), 0, 0.028, 2.095 * side, palette.curb);
 for (const sx of [-1, 1]) {
  append(solidParts, new RoundedBoxGeometry(0.15, 0.185, 4.18, 2, 0.025), sx * 5.815, 0.028, 0.04 * side, palette.curb);
 }

 // 3. Sleek continuous chamfered metallic molding nestled into the recessed bevel
 append(solidParts, new RoundedBoxGeometry(11.55, 0.032, 0.064, 2, 0.014), 0, 0.116, 2.035 * side, palette.molding);
 for (const sx of [-1, 1]) {
  append(solidParts, new RoundedBoxGeometry(0.064, 0.032, 4.06, 2, 0.014), sx * 5.745, 0.116, 0.008 * side, palette.molding);
 }

 // 4. Crisp continuous bevel filament
 append(inlayParts, new RoundedBoxGeometry(11.51, 0.008, 0.018, 1, 0.003), 0, 0.133, 2.035 * side, palette.filament);
 for (const sx of [-1, 1]) {
  append(inlayParts, new RoundedBoxGeometry(0.018, 0.008, 4.05, 1, 0.003), sx * 5.745, 0.133, 0.008 * side, palette.filament);
 }

 // 5. Soft UV-mapped optical glow ribbons hugging the molding
 const pushGlowRibbon = (raw: T.BufferGeometry) => {
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (g !== raw) raw.dispose();
  glowParts.push(g);
 };
 const hRibbon = new T.PlaneGeometry(11.64, 0.16);
 hRibbon.rotateX(-Math.PI / 2).translate(0, 0.136, 2.035 * side);
 pushGlowRibbon(hRibbon);

 for (const sx of [-1, 1]) {
  const vRibbon = new T.PlaneGeometry(4.06, 0.16);
  vRibbon.rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(sx * 5.745, 0.136, 0.008 * side);
  pushGlowRibbon(vRibbon);
 }

 return { solid: pack(solidParts), inlays: pack(inlayParts), glow: pack(glowParts) };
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

/** Low-relief, worn obsidian rim. All dressing lives outside the deck face. */
export function sculptVolcanicMargin(side: -1 | 1, detailed = true) {
  const stone: T.BufferGeometry[] = [], embers: T.BufferGeometry[] = [];
  const ash = ['#392e33', '#48373a', '#4e3f43', '#59484c', '#574048', '#443d45'];
  const seed = side < 0 ? 307 : 733;
  const pick = (i: number) => ash[Math.floor(rand(i + seed) * ash.length)];
  const sand = '#2f242a', bronze = '#8e6350', soot = '#241b24';
  const slab = (x: number, z: number, w: number, d: number, i: number) => {
    const top = -0.045 + rand(i + seed) * 0.037;
    const chamfer = 0.03 + rand(i + 21) * 0.068;
    const a = w * 0.5, b = d * 0.5;
    const shape = new T.Shape();
    const outline = [
      [-a + chamfer, -b], [a - chamfer * 1.2, -b + .015], [a, -b + chamfer],
      [a - .014, b - chamfer], [a - chamfer, b], [-a + chamfer * .7, b - .018],
      [-a, b - chamfer], [-a + .012, -b + chamfer],
    ];
    outline.forEach(([u,v], n) => n ? shape.lineTo(u,v) : shape.moveTo(u,v));
    shape.closePath();
    const block = new T.ExtrudeGeometry(shape, {
      depth: 0.104, bevelEnabled: true, bevelSegments: 1, steps: 1,
      bevelSize: 0.018, bevelThickness: 0.014,
    });
    block.rotateX(-Math.PI / 2).rotateY((rand(i + seed * 2) - .5) * .057);
    append(stone, block, x, top - .104, z, pick(i));
    // Thin, offset chips break up long joints on the cooled surface.
    if (i % 3 !== 1) {
      const crack = [[-.29,-.06],[-.10,.09],[.05,.04],[.20,.22]] as const;
      crack.slice(1).forEach(([u,v], j) => {
        const [pu,pv] = crack[j];
        const du = (u-pu)*w, dv = (v-pv)*d;
        const strip = new T.BoxGeometry(Math.hypot(du,dv)+.01,.004,.009).rotateY(-Math.atan2(dv,du));
        append(stone,strip,x+(u+pu)*w*.5,top+.016,z+(v+pv)*d*.5,j===1?'#704c43':soot);
      });
      if (i % 4 === 0) {
        const fork = new T.BoxGeometry(w*.16,.004,.008).rotateY(-1.17);
        append(stone,fork,x+w*.12,top+.016,z-d*.065,'#21191e');
      }
    }
  };
  // Continuous cooled shelf, with individually dressed inlaid flagstones on top.
  const base = (x: number, z: number, w: number, d: number) =>
    append(stone, new RoundedBoxGeometry(w, .12, d, 2, .052), x, -.115, z, sand);
  base(0, side * 4.62, 12.98, 1.15);
  for (const x of [-1, 1]) base(x * 6.10, side * 2.41, .88, 3.61);
  for (let band = 0; band < 2; band++) {
    const count = band ? 15 : 16, w = 12.80 / count;
    for (let i = 0; i < count; i++) {
      const n = 40 + band * 21 + i;
      slab((i + .5) * w - 6.40, side * (4.355 + band * .53), w - .057, .465, n);
    }
  }
  for (const x of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      slab(x * (6.09 + (rand(i + seed) - .5) * .055), side * (.825 + i * .438), .79, .385, 100 + i + x * 17);
    }
  }
  // Thin burnished staples and broken basalt scales at the corners, never tall silhouettes.
  // A second scale of angular debris around joints and cooled lava pockets.
  // Merge the grit into the rock batch, with dark contacts baked per vertex.
  const pebble = (x: number,z: number,n: number) => {
    const r = .018 + rand(n+7)*.046;
    const h = (.34+rand(n+9)*.34)*r;
    const g = new T.IcosahedronGeometry(1, 0).scale(r,h,r*(.60+rand(n+4)*.63));
    g.rotateY(rand(n+3)*Math.PI);
    const groundY = -.036 + h*.62;
    append(stone,g,x,groundY,z,n%7===0?'#746468':pick(n));
    const added = stone[stone.length-1];
    const colors = added.getAttribute('color'), pos = added.getAttribute('position');
    for (let j=0; j<pos.count; j++) {
      const ao = .53 + .47 * T.MathUtils.smoothstep(pos.getY(j), groundY-h, groundY+h);
      colors.setXYZ(j, colors.getX(j)*ao, colors.getY(j)*ao, colors.getZ(j)*ao);
    }
  };
  for (const dir of [-1,1]) {
    for (let i=0; i<(detailed ? 73 : 26); i++) {
      const n = seed + i * 13 + dir * 72;
      const z = side*(4.61 + (rand(n+5)-.5)*.15 + (i%4===0?.52:0));
      pebble(dir*(1.12+rand(n)*5.29),z,n);
    }
    for (let i=0; i<(detailed ? 38 : 14); i++) {
      const n = seed + i*17 + dir*141;
      pebble(dir*(6.37+(rand(n)-.5)*.38),side*(.69+rand(n+1)*3.62),n);
    }
  }
  for (const dir of [-1, 1]) {
    for (let group = 0; group < 3; group++) {
      const cx = dir * (group === 0 ? 5.95 : group === 1 ? 6.29 : 6.68);
      const cz = side * (group === 0 ? 4.89 : group === 1 ? 3.48 : 1.48);
      for (let i = 0; i < 19; i++) {
        const n = seed + dir * 101 + group * 61 + i * 3;
        const length = .13 + .35 * rand(n + 7);
        const height = .055 + .13 * rand(n + 19) + (i % 7 === 0 ? .13 : 0);
        const x = cx + (rand(n + 2) - .5) * 1.08;
        const z = cz + (rand(n + 1) - .5) * .83;
        const rock = (i < 9 ? weatheredStone(n, false) : new T.IcosahedronGeometry(1, 0))
          .scale(length, height, length * (.61 + rand(n + 4) * .4));
        rock.rotateY(rand(n) * Math.PI);
        append(stone, rock, x, -.059 + height * .33, z, pick(n));
        if (i % 4 === 0) {
          const glow = new T.BoxGeometry(length * .56, .008, .018).rotateY(rand(n + 6) * 2.7);
          append(embers, glow, x + length * .45, -.019, z + .047, i % 3 ? '#c94323' : '#e67e38');
        }
      }
      const spine = new T.CylinderGeometry(.093, .145, .26, 6).rotateZ(dir * .11);
      append(stone, spine, cx + dir * .12, .065, cz, '#5b4346');
      append(stone, new T.CylinderGeometry(.10, .10, .024, 6), cx + dir * .106, .172, cz, bronze);
      append(embers, new T.OctahedronGeometry(.044), cx + dir * .106, .197, cz, '#ffae53');
    }
  }
  return { stone: pack(stone), embers: pack(embers) };
}

type FieldMarginBiome = Exclude<ArenaBiome, 'STONE' | 'VOLCANO'>;
type MarginProfile = {
 stone: readonly [string,string,string]; base:string; trim:string; flora:string; light:string; curve:number;
};
const fieldMarginProfiles: Record<FieldMarginBiome,MarginProfile> = {
 CITADEL:    {stone:['#948064','#a49a87','#766653'],base:'#584637',trim:'#b79152',flora:'#726941',light:'#ffc27e',curve:.06},
 SANCTUARY:  {stone:['#a69caf','#d1c6ca','#827a92'],base:'#656177',trim:'#c9b27f',flora:'#9893b3',light:'#f3dca1',curve:.09},
 OCEAN:      {stone:['#45767c','#6b9ba0','#3c5a63'],base:'#253d4b',trim:'#9cb3a9',flora:'#be715d',light:'#8aeee4',curve:.14},
 NECROPOLIS: {stone:['#5a5065','#716579','#413d51'],base:'#353044',trim:'#81758c',flora:'#654b72',light:'#c498fa',curve:.09},
 FOREST:     {stone:['#666d48','#808267','#49523e'],base:'#3c4832',trim:'#74774e',flora:'#6c954e',light:'#c1ec89',curve:.16},
 CHRONOS:    {stone:['#4f6275','#6a8296','#414f66'],base:'#323d52',trim:'#aa9069',flora:'#668794',light:'#8deaff',curve:.055},
};

/** Shared low silhouette and visual density; each Field has a different stonework tradition. */
export function sculptFieldMargin(biome:FieldMarginBiome, side:-1|1, high:boolean) {
 const p=fieldMarginProfiles[biome], stone:T.BufferGeometry[]=[], lights:T.BufferGeometry[]=[];
 const seed=Object.keys(fieldMarginProfiles).indexOf(biome)*439 + (side<0?57:228);
 const pick=(n:number)=>p.stone[Math.floor(rand(n+seed)*p.stone.length)];
 const put=(g:T.BufferGeometry,x:number,y:number,z:number,color:string)=>append(stone,g,x,y,z,color);
 const lit=(g:T.BufferGeometry,x:number,y:number,z:number)=>append(lights,g,x,y,z,p.light);
 const block=(w:number,h:number,d:number,b=.045)=>Math.min(w,h,d)<.035
  ? new T.BoxGeometry(w,h,d)
  : new RoundedBoxGeometry(w,h,d,1,Math.min(Math.min(w,h,d)*.46,b));
 const curve=(points:[number,number,number][],width:number)=>{
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const mesh=new T.TubeGeometry(path,9,width,5,false);
  const pos=mesh.getAttribute('position');
  for(let i=0;i<=9;i++){
   const center=path.getPointAt(i/9), taper=1-.82*i/9;
   for(let j=0;j<=5;j++){
    const at=i*6+j;
    pos.setXYZ(at,center.x+(pos.getX(at)-center.x)*taper,center.y+(pos.getY(at)-center.y)*taper,center.z+(pos.getZ(at)-center.z)*taper);
   }
  }
  mesh.computeVertexNormals();return mesh;
 };
 const littleRock=(x:number,z:number,w:number,h:number,n:number,tint=pick(n))=>{
  const g=weatheredStone(n,n%3===0&&(biome==='OCEAN'||biome==='FOREST')).scale(w,h,w*(.53+.47*rand(n+4)));
  put(g.rotateY(rand(n+2)*Math.PI),x,-.039+h*.64,z,tint);
 };
 const tile=(x:number,z:number,w:number,d:number,n:number)=>{
  const top=-.082+.04*rand(n+seed);
  const g=block(w,.12,d,biome==='OCEAN'?.083:.045);
  const pos=g.getAttribute('position');
  for(let j=0;j<pos.count;j++){
   const a=pos.getX(j), b=pos.getY(j), c=pos.getZ(j);
   const wave=Math.sin((a+c+n)*13+.82)*Math.cos(c*11.8-a*3.7);
   const rim=Math.max(Math.abs(a)/w,Math.abs(c)/d);
   pos.setXYZ(j,a+.026*wave*rim,b+.011*wave,c+.032*wave*rim);
  }
  g.computeVertexNormals();
  put(g.rotateY((rand(n*7)-.5)*p.curve),x,top,z,pick(n));
  if(n%4===0){
   for(let k=0;k<2;k++){
    const seg=block(w*.22,.006,.013).rotateY((k?-.24:.51)+rand(n)*.76);
    put(seg,x+w*(k*.18-.19),top+.064,z+d*(k*.13-.23),p.base);
   }
  }
  if((biome==='CHRONOS'||biome==='CITADEL'||biome==='SANCTUARY') && n%3===0)
    put(block(w*.46,.009,.016),x,top+.066,z+.28*d,p.trim);
 };
 const frag=(x:number,z:number,n:number)=>{
  const r=.018+rand(n+12)*.044;
  const c=n%8===0?p.trim:pick(n);
  const g=new T.IcosahedronGeometry(1,0).scale(r,r*(.4+rand(n+2)*.31),r*.8);
  put(g.rotateY(rand(n)*Math.PI),x,-.008,z,c);
 };

 // Two offset courses on the apron, plus one broken course along each flank.
 put(block(12.98,.13,1.14,.05),0,-.142,side*4.62,p.base);
 for(let row=0;row<2;row++){
  const count=row?15:16, w=12.80/count;
  for(let i=0;i<count;i++)tile((i+.5)*w-6.4,side*(4.35+row*.525),w-.052,.464,seed+row*25+i);
 }
 for(const dir of [-1,1]){
  put(block(.82,.12,3.55,.045),dir*6.10,-.135,side*2.39,p.base);
  for(let j=0;j<8;j++)tile(dir*(6.085+(rand(seed+j)-.5)*.078),side*(.82+j*.437),.735,.379,seed+100+dir*12+j);
  for(let j=0;j<(high?100:36);j++){
   const n=seed+dir*106+j*13;
   const flank=j%3===0;
   const x=dir*(flank?6.35+rand(n)*.37:1.18+rand(n)*5.18);
   const z=side*(flank?.69+rand(n+4)*3.55:4.31+rand(n+4)*.88);
   frag(x,z,n);
  }

  for(let k=0;k<3;k++){
   const n=seed+73*dir+89*k;
   const x=dir*(k===0?5.85:k===1?6.28:6.42);
   const z=side*(k===0?4.79:k===1?3.47:1.47);
   const scale=(k===0?1:k===1?.85:.68)*(side<0?1:.91);
   for(let j=0;j<(high?14:8);j++){
    const t=n+11*j;
    littleRock(x+(rand(t)-.5)*.96,z+(rand(t+5)-.5)*.76,.075+rand(t+2)*.225,.04+rand(t+3)*.10,t);
   }
   const solid=(g:T.BufferGeometry,dx:number,y:number,dz:number,c:string)=>
     put(g.scale(scale,scale,scale),x+dx*scale,-.02+y*scale,z+dz*scale,c);
   const gleam=(g:T.BufferGeometry,dx:number,y:number,dz:number)=>
     lit(g.scale(scale,scale,scale),x+dx*scale,-.02+y*scale,z+dz*scale);

   switch(biome){
    case 'CITADEL': {
     solid(block(.79,.12,.44),0,.035,0,p.trim);
     for(let j=0;j<3;j++){
      const dx=(j-1)*.22, h=j===1?.37:.26;
      solid(block(.21,h,.28).rotateY((j-1)*.12),dx,h*.5+.10,0,pick(n+j+2));
      solid(block(.225,.06,.32),dx,h+.10,0,p.trim);
     }
     const relief=new T.CylinderGeometry(.104,.104,.036,6).rotateX(Math.PI/2);
     solid(relief,0,.255,-side*.164,p.trim);
     gleam(new T.OctahedronGeometry(.055).scale(.66,1,.43),0,.255,-side*.192);
     break;
    }
    case 'SANCTUARY': {
     for(const j of [-1,1]){
      solid(block(.26,.086,.29),j*.295,.038,0,p.trim);
      solid(new T.CylinderGeometry(.072,.093,.33,8).rotateZ(-j*.14),j*.295,.24,0,p.stone[1]);
      solid(block(.205,.057,.22),j*.26,.40,0,p.trim);
     }
     solid(new T.TorusGeometry(.26,.045,6,17,Math.PI).rotateY(side*.13),0,.28,0,p.stone[1]);
     for(const j of [-1,1]){
      solid(new T.OctahedronGeometry(.145).scale(.56,1.34,.72).rotateZ(j*.24),j*.16,.19,side*.20,p.flora);
      gleam(new T.OctahedronGeometry(.041),j*.16,.294,side*.20);
     }
     break;
    }
    case 'OCEAN': {
     solid(weatheredStone(n,true).scale(.38,.10,.26),0,.033,0,p.stone[0]);
     for(const j of [-1,1]){
      const c=j<0?p.flora:'#6d9fa2';
      solid(curve([[0,0,0],[j*.06,.17,0],[j*.15,.33,-.04],[j*.19,.47,.01]],.047),0,.07,0,c);
      solid(curve([[0,0,0],[j*.07,.10,.04],[j*.16,.20,.08],[j*.24,.23,.11]],.027),j*.08,.19,-.025,c);
      for(let i=0;i<5;i++)
       solid(new T.CylinderGeometry(.033,.048,.048,7).rotateZ(j*.39),j*(.05+i*.050),.135+.018*i,-side*.15,p.trim);
      gleam(new T.SphereGeometry(.032,7,5),j*.20,.19,side*.13);
     }
     break;
    }
    case 'NECROPOLIS': {
     for(const j of [-1,1]){
      const h=j>0?.44:.29;
      solid(block(.36,.08,.35),j*.245,.04,0,p.stone[2]);
      solid(block(.24,h,.14,.064).rotateZ(j*.18),j*.25,h*.5+.066,0,p.stone[0]);
      solid(block(.12,.025,.029).rotateZ(j*.17),j*.25,h*.64,-side*.077,p.trim);
      gleam(new T.OctahedronGeometry(.056).scale(.55,1.14,.36),j*.25,h*.63+.053,-side*.09);
     }
     solid(block(.29,.07,.29),0,.10,side*.19,p.trim);
     gleam(new T.OctahedronGeometry(.062),0,.17,side*.19);
     break;
    }
    case 'FOREST': {
     solid(weatheredStone(n,true).scale(.29,.16,.24),0,.10,0,'#5b4937');
     for(const j of [-1,1]){
      solid(curve([[0,0,0],[j*.18,-.03,.065],[j*.34,-.07,-side*.11],[j*.46,-.105,-side*.15]],.093),0,.14,0,'#674b34');
      solid(curve([[0,0,0],[j*.135,.14,-.02],[j*.24,.24,side*.03],[j*.38,.25,side*.15]],.018),j*.05,.15,0,p.flora);
      for(let i=0;i<5;i++)for(const blade of [-1,1]){
       const leaf=new T.SphereGeometry(.054,7,4).scale(1,.15,.38).rotateY(blade*1.03+j*.57).rotateZ(j*.23);
       solid(leaf,j*(.17+.05*i),.247+i*.034,blade*.054+side*.017*i,i%2?'#78a257':'#93a963');
      }
      solid(new T.CylinderGeometry(.021,.028,.119,6),j*.14,.085,-side*.24,'#c5a278');
      solid(new T.SphereGeometry(.077,9,6).scale(1,.42,.94),j*.14,.149,-side*.24,p.flora);
     }
     gleam(new T.OctahedronGeometry(.031),.08,.18,side*.21);
     break;
    }
    case 'CHRONOS': {
     solid(new T.CylinderGeometry(.38,.425,.10,10),0,.06,0,p.stone[2]);
     solid(new T.TorusGeometry(.272,.032,6,26).rotateX(-Math.PI/2),0,.135,0,p.trim);
     solid(new T.TorusGeometry(.165,.012,5,22).rotateX(-Math.PI/2),0,.14,0,p.stone[1]);
     for(let j=0;j<12;j++){
      const a=j*Math.PI/6;
      solid(block(.073,.049,.115).rotateY(-a),Math.cos(a)*.302,.127,Math.sin(a)*.302,p.trim);
     }
     solid(new T.CylinderGeometry(.093,.131,.22,8),0,.202,0,p.stone[0]);
     gleam(new T.OctahedronGeometry(.089).scale(.73,1.45,.73).rotateY(.21),0,.386,0);
     break;
    }
   }
  }
 }
 return { stone:pack(stone), accents:pack(lights), glow:p.light };
}
