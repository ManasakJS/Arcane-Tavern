import {EMBER_CREATURE_CINEMATICS} from './emberVfxIds';
import {EDEN_CREATURE_IDS} from './edenLegendaryNative';
import { EVANGELINE_HUMAN, EVANGELINE_VAMPIRE, ROTTEN_BLOOD_QUEEN } from './purpleManorCinematics';
import {drawLegendaryIntro, MIDAS_NATIVE_SUMMON_IDS} from './legendaryRefresh';
import { findCardDef } from '@/engine/cardRegistry';
import type { ManaColor } from '@/engine/types';
import type { FxQuality, Point } from './types';
import { drawEffekseerLayer, type EffekseerLayer } from './effekseerSprites';

const artworks = import.meta.glob('./legendary-art/*.webp', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
type Key = ManaColor | 'COLORLESS';
interface Style { key: Key; ink: string; light: string; core: string; sides: number; ripple: number; }
const styles: Record<Key, Style> = {
  GREEN: { key: 'GREEN', ink: '#26cc6d', light: '#a9fa7e', core: '#fff1ab', sides: 0, ripple: 5 },
  RED: { key: 'RED', ink: '#f64730', light: '#ff9854', core: '#fff0ad', sides: 6, ripple: 9 },
  BLUE: { key: 'BLUE', ink: '#389bf5', light: '#7ee7ff', core: '#e9fcff', sides: 8, ripple: 3 },
  YELLOW: { key: 'YELLOW', ink: '#ec9a2d', light: '#ffda79', core: '#fff4bd', sides: 12, ripple: 6 },
  WHITE: { key: 'WHITE', ink: '#b4acee', light: '#e2dcff', core: '#fffcec', sides: 4, ripple: 4 },
  BLACK: { key: 'BLACK', ink: '#8626cd', light: '#c176f3', core: '#efc2ff', sides: 5, ripple: 7 },
  GRAY: { key: 'GRAY', ink: '#748caf', light: '#b4c8e5', core: '#f1f0c4', sides: 10, ripple: 10 },
  COLORLESS: { key: 'COLORLESS', ink: '#8799a4', light: '#c9d9df', core: '#fff5db', sides: 0, ripple: 2 },
};

type TimeAccent = Readonly<{
  layer: EffekseerLayer; start: number; length: number;
  width: number; height: number; y: number; rotation: number; opacity: number;
}>;

// Authored using the existing, locally baked Effekseer atlases. Each Gray
// Legend uses a different clock/ward profile without adding a plugin runtime.
const timeAccents: Readonly<Partial<Record<string, TimeAccent>>> = {
  'million-year-token-amargasaurus': {layer:'ward',start:.06,length:1.72,width:3.45,height:2.46,y:.45,rotation:.08,opacity:.9},
  'core-white-v2-146': {layer:'ward',start:.08,length:1.70,width:3.2,height:2.2,y:.45,rotation:0,opacity:.88},
  'core-white-v2-152': {layer:'steel',start:.05,length:1.65,width:3.0,height:2.3,y:.48,rotation:.10,opacity:.91},
  'gbr-v2-blue-151': {layer:'grain-tide',start:.01,length:1.75,width:3.6,height:2.0,y:.45,rotation:.06,opacity:.86},
  'gbr-v2-blue-154': {layer:'grain-crystal',start:.08,length:1.60,width:2.6,height:2.2,y:.54,rotation:-.14,opacity:.90},
  'gbr-v2-red-124': {layer:'steel',start:.04,length:1.58,width:3.1,height:2.2,y:.45,rotation:0,opacity:.87},
  'gbr-v2-red-125': {layer:'grain-ember',start:.06,length:1.68,width:3.5,height:1.9,y:.50,rotation:.10,opacity:.89},
  'gbr-v2-red-126': {layer:'meteor-legend-blast',start:.12,length:1.62,width:3.9,height:2.15,y:.45,rotation:-.04,opacity:.92},
  'dec11-blue-038': {layer:'grain-tide',start:.02,length:1.37,width:4.05,height:1.37,y:.42,rotation:.10,opacity:.89},
  'dec13-green-001': { layer:'named-roots', start:.06, length:1.51, width:3.06, height:1.55, y:.31, rotation:0, opacity:.86 },
  'dec13-green-015': { layer:'grain-thorn', start:.14, length:1.65, width:2.83, height:1.94, y:.55, rotation:.15, opacity:.86 },
  'dec13-green-016': { layer:'shadow', start:.13, length:1.72, width:2.66, height:1.8, y:.51, rotation:-.19, opacity:.83 },
  [EVANGELINE_VAMPIRE]: { layer:'ward', start:.09, length:1.32, width:2.25, height:1.67, y:.61, rotation:-.22, opacity:.78 },
  [ROTTEN_BLOOD_QUEEN]: { layer:'grain-thorn', start:.16, length:1.24, width:2.95, height:1.38, y:.48, rotation:.13, opacity:.72 },
  'dec12-gray-026': { layer:'clock', start:.09, length:1.32, width:2.25, height:1.67, y:.61, rotation:-.22, opacity:.78 },
  'dec12-gray-030': { layer:'steel', start:.15, length:1.57, width:2.99, height:1.09, y:.17, rotation:0, opacity:.71 },
  'dec12-gray-031': { layer:'lightning', start:.06, length:1.13, width:3.15, height:1.87, y:.57, rotation:.21, opacity:.64 },
  'dec12-gray-046': { layer:'grain-clock', start:.02, length:.83, width:3.37, height:.75, y:.29, rotation:-.23, opacity:.82 },
  'dec12-gray-058': { layer:'ward', start:.34, length:1.51, width:2.57, height:2.19, y:.83, rotation:0, opacity:.67 },
};
const baseSummonId = (id: string) => {
  const base = id.startsWith('glo-echo-') ? id.slice('glo-echo-'.length) : id;
  return base === EVANGELINE_HUMAN ? EVANGELINE_VAMPIRE : base;
};
const manorStyles: Partial<Record<string, Style>> = {
  'dec11-blue-038': {key:'BLUE',ink:'#0b817f',light:'#6cf9ea',core:'#fff2bb',sides:4,ripple:12},
  'dec11-white-051': {key:'WHITE',ink:'#967fc0',light:'#ffe1a4',core:'#fff6d9',sides:8,ripple:6},
  'dec13-eden-031': {key:'WHITE',ink:'#48698b',light:'#ffd68d',core:'#fdf6e3',sides:7,ripple:8},
  'dec13-eden-025': {key:'WHITE',ink:'#a93d3b',light:'#fa9776',core:'#fff0c5',sides:8,ripple:7},
  'dec13-eden-026': {key:'WHITE',ink:'#a36c39',light:'#fbd47d',core:'#fff5cc',sides:8,ripple:7},
  'dec13-eden-027': {key:'WHITE',ink:'#769b6c',light:'#e6eba6',core:'#f8f2cb',sides:6,ripple:7},
  'dec13-eden-028': {key:'WHITE',ink:'#987281',light:'#fadc99',core:'#fff2cd',sides:10,ripple:6},
  'dec13-time-007': {key:'GRAY',ink:'#323048',light:'#b6cfed',core:'#f4f4fd',sides:10,ripple:9},
  'dec13-ember-012': {key:'RED',ink:'#761734',light:'#ff9455',core:'#ffe8bd',sides:8,ripple:7},
  'dec13-ember-013': {key:'RED',ink:'#492046',light:'#ffb04d',core:'#fff0b4',sides:10,ripple:9},
  'dec13-ember-014': {key:'RED',ink:'#6e2820',light:'#eab060',core:'#fff2cb',sides:7,ripple:8},
  'dec13-frost-001': {key:'BLUE',ink:'#2566b9',light:'#78edee',core:'#defbff',sides:8,ripple:6},
  'dec13-green-001': {key:'GREEN',ink:'#477f3d',light:'#b9db69',core:'#f7e89d',sides:9,ripple:4},
  'dec13-green-015': {key:'GREEN',ink:'#167f69',light:'#7cf0c0',core:'#e7ffe2',sides:7,ripple:6},
  'dec13-green-016': {key:'GREEN',ink:'#275661',light:'#80d6b3',core:'#c1b5fb',sides:7,ripple:6},
  [EVANGELINE_VAMPIRE]: {key:'BLACK',ink:'#9d183e',light:'#ff7796',core:'#ffe6cb',sides:8,ripple:5},
  [ROTTEN_BLOOD_QUEEN]: {key:'BLACK',ink:'#561942',light:'#cd7f9a',core:'#ecf5cb',sides:6,ripple:9},
};

export function getLegendarySummonArtwork(cardId: string): string | undefined {
  return artworks[`./legendary-art/${cardId}.webp`] ?? artworks[`./legendary-art/${baseSummonId(cardId)}.webp`];
}
export const VAMPIRE_MANOR_MAID_ID = 'dec12-black-044';

export function getLegendarySummon(cardId: string) {
  const def = findCardDef(cardId);
  if (!def || def.type !== 'CREATURE' || (def.rarity !== 'LEGENDARY' && cardId !== VAMPIRE_MANOR_MAID_ID)) return null;
  const hues: Key[] = def.color === 'COLORLESS' ? ['COLORLESS'] :
    def.color === 'MULTI' ? def.colors : [def.color];
  const manorStyle = manorStyles[baseSummonId(cardId)];
  const timeAccent = timeAccents[baseSummonId(cardId)];
  const w7Legendary=/^w7-white-0(?:10|20|30|40)$/.test(cardId);
  const blackV2Legendary=cardId==='black-v2-158'||cardId==='manor-v2-005';
  const gbrV2Legendary=/^gbr-v2-(blue-(151|154)|red-(124|125|126))$/.test(cardId);
  const whiteCoreLegendary=/^core-white-v2-(146|152)$/.test(cardId);
  const millionYearLegendary=cardId.startsWith('million-year-');
  const tofuLegendary=cardId==='tofu-campaign-007'||cardId==='tofu-campaign-008';
  const grayV2Legendary=['dec12-gray-026','dec12-gray-031','dec12-gray-058','dec13-time-007'].includes(baseSummonId(cardId));
  const greenDissolve=tofuLegendary||millionYearLegendary||grayV2Legendary||whiteCoreLegendary||gbrV2Legendary||w7Legendary||blackV2Legendary||cardId==='dec11-blue-038'||cardId==='dec13-time-007'||EDEN_CREATURE_IDS.has(cardId)||EMBER_CREATURE_CINEMATICS.has(cardId)||cardId==='dec13-frost-001'||cardId==='dec13-green-001'||cardId==='dec13-green-015'||cardId==='dec13-green-016';
  const nativeId=MIDAS_NATIVE_SUMMON_IDS.has(baseSummonId(cardId))?baseSummonId(cardId):undefined;
  return { ...(tofuLegendary||millionYearLegendary||grayV2Legendary||whiteCoreLegendary||gbrV2Legendary||w7Legendary||blackV2Legendary||baseSummonId(cardId)==='dec11-blue-038')&&{duration:4}, url: getLegendarySummonArtwork(cardId), spriteScale: cardId === VAMPIRE_MANOR_MAID_ID ? .86 : 1,
    nativeId, greenDissolve, styles: manorStyle ? [manorStyle] : (hues.length ? hues : ['COLORLESS'] as Key[]).map(h => styles[h]), ...timeAccent && { timeAccent } };
}
export type LegendarySummon = NonNullable<ReturnType<typeof getLegendarySummon>>;

const tau = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const q = clamp01(v); return q*q*(3-2*q); };
const out = (v: number) => 1-(1-clamp01(v))**3;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v,min),max);
export const LEGENDARY_SUMMON_DURATION = 2.48;

// Low FX retains one readable wave, while narrow screens keep the canvas work bounded.
export function legendaryRenderBudget(quality: FxQuality, compact: boolean, reduced: boolean) {
  if (reduced) return { waves:0, samples:0, sparks:0, spriteResolution:0 };
  if (quality==='low') return { waves:1, samples:24, sparks:25, spriteResolution:260 };
  return compact
    ? { waves:3, samples:36, sparks:44, spriteResolution:380 }
    : { waves:4, samples:56, sparks:72, spriteResolution:560 };
}
export function shockwaveBands(summon: LegendarySummon, age: number, size: number,
    budget: ReturnType<typeof legendaryRenderBudget>) {
  if (age<=0 || age>=LEGENDARY_SUMMON_DURATION || size<=0) return [];
  return Array.from({length:budget.waves}, (_,i)=>{
    const t=(age-i*.105)/(.78+i*.135);
    const alpha=smooth(t/.24)*(1-smooth((t-.22)/.78))*(.93-i*.12);
    return {phase:t,alpha,radius:size*(.18+(1.42-i*.12)*out(t*.89)),style:summon.styles[i%summon.styles.length],index:i};
  }).filter(w=>w.phase>0 && w.phase<1 && w.alpha>.001);
}

export function summonChoreography(age: number) {
  const rise = out((age-.09)/.49);
  const settle = smooth((age-.55)/.63);
  const fade = smooth((age-1.03)/1.13);
  return {
    rise, fade, scale: .17 + .9*rise - .07*settle + .03*fade,
    alpha: smooth((age-.09)/.18) * (1-smooth((fade-.34)/.66)),
  };
}

/** Fit using a single divisor; the origin can be close to any viewport edge. */
export function fitLegendarySprite(at: Point, iw: number, ih: number, vw: number, vh: number, sizeFactor = 1) {
  const maxW = Math.min(330, vw*.76, vw-16) * sizeFactor;
  const maxH = Math.min(278, vh*.49, vh-16) * sizeFactor;
  const scale = Math.max(.001, Math.min(maxW/iw,maxH/ih));
  const w = iw*scale, h = ih*scale;
  return {x:clamp(at.x, w/2+8, vw-w/2-8), y:clamp(at.y-12,h+8,vh-8),w,h};
}


type DissolveCell = { x: number; y: number; threshold: number; angle: number; tint: string; };
const cellHash = (x: number, y: number) => {
  const n = Math.sin(x*12.9898+y*78.233)*43758.5453;
  return n-Math.floor(n);
};
/** Sample only the original sprite's opaque regions, with staggered top-to-bottom release. */
export function sampleDissolveCells(rgba: Uint8ClampedArray, width: number, height: number, divisions = 31) {
  const step=Math.max(1,Math.round(Math.max(width,height)/divisions));
  const cells:DissolveCell[]=[];
  for(let yy=0;yy<height;yy+=step) for(let xx=0;xx<width;xx+=step) {
    const sx=Math.min(width-1,xx+(step>>1)),sy=Math.min(height-1,yy+(step>>1));
    const idx=(sy*width+sx)*4;
    if(rgba[idx+3]<59) continue;
    const vx=(sx+.5)/width, vy=(sy+.5)/height, n=cellHash(sx,sy);
    cells.push({ x:vx,y:vy,threshold:.055+vy*.55+n*.26,angle:n*tau,
      tint:`rgb(${Math.min(255,rgba[idx]+82)} ${Math.min(255,rgba[idx+1]+82)} ${Math.min(255,rgba[idx+2]+82)})` });
  }
  return cells;
}
interface DissolveLayer { canvas:HTMLCanvasElement; ctx:CanvasRenderingContext2D; cells:DissolveCell[]; motes:DissolveCell[]; }
const dissolutionCache=new WeakMap<HTMLImageElement,Map<number,DissolveLayer>>();
function dissolveLayer(img: HTMLImageElement, resolution: number):DissolveLayer|undefined {
  const levels=dissolutionCache.get(img) ?? new Map<number,DissolveLayer>();
  const cached=levels.get(resolution);
  if(cached)return cached;
  if(typeof document==='undefined')return undefined;
  const layer=document.createElement('canvas');
  const ratio=Math.min(1,resolution/Math.max(img.naturalWidth,img.naturalHeight));
  layer.width=Math.max(1,Math.round(img.naturalWidth*ratio));
  layer.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx=layer.getContext('2d',{willReadFrequently:true});if(!ctx)return undefined;
  try {
    ctx.drawImage(img,0,0,layer.width,layer.height);
    const cells=sampleDissolveCells(ctx.getImageData(0,0,layer.width,layer.height).data,layer.width,layer.height);
    const stride=Math.max(1,Math.ceil(cells.length/157));
    const motes=cells.filter((_,i)=>i%stride===0);
    const result={canvas:layer,ctx,cells,motes};
    levels.set(resolution,result);dissolutionCache.set(img,levels);return result;
  } catch {return undefined;}
}
function dissolveSprite(
  stage:CanvasRenderingContext2D,img:HTMLImageElement,sprite:DissolveLayer,
  left:number,top:number,w:number,h:number,fade:number,age:number,summon:LegendarySummon,low:boolean,compact:boolean,
){
  const {canvas,ctx,cells,motes}=sprite;
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  ctx.globalCompositeOperation='destination-out';
  const cellSize=Math.max(canvas.width,canvas.height)/31;
  for(const c of cells) {
    const dissolve=smooth((fade-c.threshold)/.13);
    if(dissolve<=0)continue;
    const r=cellSize*(.53+.31*dissolve), xx=c.x*canvas.width, yy=c.y*canvas.height;
    ctx.globalAlpha=dissolve;
    ctx.beginPath();ctx.arc(xx,yy,r,0,tau);ctx.fill();
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  stage.drawImage(canvas,left,top,w,h);
  stage.shadowBlur=0;
  const base=summon.styles[0];
  const vivid=summon.greenDissolve;
  for(let i=0;i<motes.length;i+=(low?(vivid?3:4):compact?2:1)){
    const c=motes[i];
    // Delays track the same threshold used to erase the sprite, not a separate burst.
    const a=(fade-c.threshold)*1.85+(age>2.16?(age-2.16)*1.07:0);
    if(a<=0||a>=.77)continue;
    const q=a/.77, wave=out(q);
    const side=(c.x-.5)*.9+Math.cos(c.angle)*.58;
    const px=left+c.x*w+side*wave*(29+23*c.y);
    const py=top+c.y*h-wave*(18+31*c.y)+Math.sin(c.angle)*10*wave;
    const strength=smooth(q/.12)*(1-smooth((q-.36)/.64));
    const r=((low?.84:1.02)+(1-q)*(.47+cellHash(c.x*189,c.y*243)*1.12))*(vivid?1.23:1);
    if(vivid&&i%3===0) {
      stage.globalAlpha=strength*.66;stage.fillStyle=base.core;
      stage.beginPath();stage.moveTo(px,py-r*2.1);stage.quadraticCurveTo(px+r*1.55,py-r*.5,px,py+r*2.1);
      stage.quadraticCurveTo(px-r*.9,py+r*.3,px,py-r*2.1);stage.fill();
    }
    stage.globalAlpha=strength*.21;stage.fillStyle=base.ink;stage.beginPath();stage.arc(px,py,r*2.1,0,tau);stage.fill();
    stage.globalAlpha=strength*.88;stage.strokeStyle=summon.styles[i%summon.styles.length].light;stage.lineWidth=.75;
    stage.beginPath();stage.moveTo(px-side*(3+3*wave),py+4*wave);stage.lineTo(px,py);stage.stroke();
    stage.globalAlpha=strength*.97;stage.fillStyle=c.tint;stage.beginPath();stage.ellipse(px,py,r*.73,r*.42,c.angle,0,tau);stage.fill();
  }
}

const spriteCache = new Map<string, HTMLImageElement>();
export function prepareLegendaryImage(url?: string) {
  if (!url || typeof Image === 'undefined') return undefined;
  const saved = spriteCache.get(url);
  if (saved) return saved;
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  spriteCache.set(url, img);
  return img;
}

export function greenShiftEchoChoreography(ageMs:number,durationMs:number) {
  const t=ageMs/durationMs;
  const fade=smooth((t-.34)/.54);
  return {rise:smooth((t-.12)/.23),fade,opacity:.82*smooth((t-.12)/.19)*(1-smooth((fade-.42)/.58))};
}
/** The temporary large preview disperses. The actual unit/card remains rendered by the board. */
export function drawGreenShiftEcho(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,cardId:string,
  at:Point,ageMs:number,durationMs:number,vw:number,vh:number,low:boolean) {
  if(!image?.complete||!image.naturalWidth||ageMs>=durationMs||ageMs<0)return;
  const summon=getLegendarySummon(cardId);if(!summon)return;
  const phase=greenShiftEchoChoreography(ageMs,durationMs);
  if(phase.rise<=0)return;
  const box=fitLegendarySprite(at,image.naturalWidth,image.naturalHeight,vw,vh,.88);
  const scale=.64+.22*phase.rise;
  const w=box.w*scale,h=box.h*scale;
  const left=clamp(box.x-w/2,6,vw-w-6),top=clamp(box.y-h-phase.fade*19,6,vh-h-6);
  ctx.save();ctx.globalAlpha=phase.opacity;
  const layer=phase.fade>0?dissolveLayer(image,low?240:480):undefined;
  if(layer) dissolveSprite(ctx,image,layer,left,top,w,h,phase.fade,ageMs/1000,summon,low,low);
  else if(phase.opacity>.009) ctx.drawImage(image,left,top,w,h);
  ctx.restore();
}

type Particle = {a:number; dist:number; loft:number; delay:number; life:number; r:number; spin:number};
export function legendaryParticles(seed: string): Particle[] {
  let state = 2166136261;
  for (const ch of seed) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  const rng = () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state>>>0) / 0x100000000;
  };
  return Array.from({length:72}, ()=>({a:rng()*tau,dist:.24+rng()*.92,loft:18+rng()*90,delay:rng()*.53,life:.46+rng()*.88,r:.7+rng()*2.3,spin:rng()*2-1}));
}
function line(ctx: CanvasRenderingContext2D, points: Point[], closed=false) {
  ctx.beginPath();
  points.forEach(({x,y},i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y));
  if(closed) ctx.closePath();
  ctx.stroke();
}
function sigil(ctx: CanvasRenderingContext2D, p: Style, at: Point, r:number, age:number, opacity:number, mirror:number, low:boolean) {
  const xy=(a:number,rr:number):Point=>({x:at.x+Math.cos(a)*rr,y:at.y+Math.sin(a)*rr*.29});
  const phase=age*.9*mirror;
  ctx.globalAlpha=opacity;
  ctx.strokeStyle=p.light;
  ctx.lineWidth=1.55;
  ctx.beginPath(); ctx.ellipse(at.x, at.y, r*1.055, r*.306,0,0,tau);ctx.stroke();
  ctx.globalAlpha=opacity*.75; ctx.strokeStyle=p.ink;ctx.lineWidth=2.5;
  if (p.sides) {
    line(ctx,Array.from({length:p.sides},(_,i)=>xy(phase+i*tau/p.sides,r)),true);
    if(!low) {
      ctx.globalAlpha=opacity*.48;ctx.strokeStyle=p.core;ctx.lineWidth=1.1;
      line(ctx,Array.from({length:p.sides},(_,i)=>xy(-phase+i*tau/p.sides,r*.79)),true);
    }
  } else {
    const wave = p.key === 'GREEN' ? .045 : .01;
    for (const dir of (low ? [1] : [-1,1])) {
      line(ctx,Array.from({length:73},(_,i)=>{
        const a=i*tau/72;
        return xy(a,r*(.905+.066*dir+wave*Math.sin(a*(p.key==='GREEN'?9:5)+dir*3.8*age)));
      }),true);
    }
  }
  ctx.strokeStyle=p.core;ctx.lineWidth=1.25;ctx.globalAlpha=opacity*.86;
  const marks=low?8:(p.key==='GRAY'?24:16);
  for(let n=0;n<marks;n++) {
    const a=phase+n*tau/marks;
    const v=xy(a,r*.96);
    if(p.key==='RED'||p.key==='GRAY') line(ctx,[xy(a,r*.89),xy(a,r*1.01)]);
    else {
      ctx.beginPath();ctx.moveTo(v.x,v.y-2.5);ctx.lineTo(v.x+3.2,v.y);
      ctx.lineTo(v.x,v.y+2.5);ctx.lineTo(v.x-3.2,v.y);ctx.closePath();ctx.stroke();
    }
  }
}
function drawParticle(ctx:CanvasRenderingContext2D,p:Style,x:number,y:number,r:number,vx:number,vy:number,alpha:number) {
  ctx.globalAlpha=alpha;ctx.strokeStyle=p.light;ctx.fillStyle=p.ink;
  if(p.key==='RED'||p.key==='YELLOW'){
    ctx.lineWidth=r*.77;
    ctx.beginPath();ctx.moveTo(x-vx*r*4,y-vy*r*3);ctx.lineTo(x,y);ctx.stroke();
    ctx.fillStyle=p.core;ctx.fillRect(x-r*.5,y-r*.5,r,r);return;
  }
  if(p.key==='BLACK'||p.key==='COLORLESS'){
    ctx.beginPath();ctx.ellipse(x,y,r*1.26,r*.82,0,0,tau);ctx.stroke();return;
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(vx*.7+vy*.4);
  ctx.beginPath();ctx.moveTo(-r*1.75,0);ctx.lineTo(-r*.3,-r*.75);ctx.lineTo(r*1.45,-r*.28);
  ctx.lineTo(r*.52,r*.78);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.restore();
}

/** Thin bright crests over tapered, colored ribbons. Draw the rear and front halves
 * separately so the ribbons wrap around the summoned figure instead of covering it. */
function drawShockwaves(ctx:CanvasRenderingContext2D, at:Point,
    bands:ReturnType<typeof shockwaveBands>, samples:number, front:boolean, low:boolean) {
  if (!bands.length || (low && front)) return;
  ctx.save();
  ctx.globalCompositeOperation='screen';
  for(const {style,radius,alpha,phase,index} of bands){
    const n=low?samples:Math.max(12,Math.floor(samples/2));
    const span=low?tau:Math.PI;
    const start=front?0:Math.PI;
    const points = Array.from({length:n+1},(_,j)=>{
      const u=j/n, a=start+u*span, envelope=low?1:Math.sin(Math.PI*u)**.66;
      const profile=style.key==='BLUE'?.04:style.key==='RED'||style.key==='BLACK'?.091:.059;
      const crest=Math.sin(a*style.ripple-phase*8+index*.53);
      const r=radius*(1+profile*crest+.019*Math.cos(a*(style.ripple+3)+phase*7));
      return {x:at.x+Math.cos(a)*r,y:at.y+Math.sin(a)*r*.32,
        thickness:envelope*(1.4+6.2*Math.max(0,crest))*(1-.59*phase)};
    });
    if(!low){
      ctx.globalAlpha=alpha*(front?.26:.19);
      ctx.fillStyle=style.ink;
      ctx.beginPath();
      points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y-p.thickness):ctx.moveTo(p.x,p.y-p.thickness));
      for(let i=points.length-1;i>=0;i--)ctx.lineTo(points[i].x,points[i].y+points[i].thickness*.58);
      ctx.closePath();ctx.fill();
    }
    ctx.strokeStyle=index%2?style.core:style.light;
    ctx.globalAlpha=alpha*(low?.53:front?.63:.45);
    ctx.lineWidth=(low?1.16:1.38)*(1-.53*phase);
    ctx.lineJoin='round';
    line(ctx,points.map(p=>({x:p.x,y:p.y-(low?0:p.thickness*.62)})),low);
  }
  ctx.restore();
}

export function drawLegendarySummon(
  ctx: CanvasRenderingContext2D, summon: LegendarySummon, image: HTMLImageElement|undefined,
  particles: Particle[], at: Point, age:number, vw:number, vh:number, quality:FxQuality, reduced = false, authoredBackground=false,
) {
  if (age<0 || age>LEGENDARY_SUMMON_DURATION || vw<40 || vh<40) return;
  const low=quality==='low';
  const compact=Math.min(vw,vh)<560;
  if(summon.nativeId&&!reduced&&age<2.4){
    const w=Math.min(vw-16,Math.max(235,vw*.68),vh*1.25);
    const h=w*9/16;
    const x=clamp(at.x,w/2+8,vw-w/2-8);
    const y=clamp(at.y-h*.23,h/2+8,vh-h/2-8);
    if(drawLegendaryIntro(ctx,summon.nativeId,age/2.4,{x,y,w,h},false,!low))return;
  }
  const budget=legendaryRenderBudget(quality,compact,reduced);
  const radius=Math.min(144,vw*.23,vh*.25)*(.62+.38*out(age/.49));
  const power=smooth(age/.15)*(1-smooth((age-(reduced?.18:1.12))/(reduced?.23:.8)));
  const primary=summon.styles[0];
  const bands=shockwaveBands(summon,age,radius,budget);
  ctx.save();
  ctx.globalCompositeOperation='source-over';
  if(!authoredBackground && !low && !reduced && power>.01){
    const halo=ctx.createRadialGradient(at.x,at.y,0,at.x,at.y,radius*1.4);
    halo.addColorStop(0,primary.ink+'79');halo.addColorStop(.55,primary.ink+'23');halo.addColorStop(1,primary.ink+'00');
    ctx.globalAlpha=power*.50;ctx.fillStyle=halo;
    ctx.fillRect(at.x-radius*1.4,at.y-radius*1.4,radius*2.8,radius*2.8);

  }
  if(!authoredBackground)drawShockwaves(ctx,at,bands,budget.samples,false,low);
  // Optional backdrop only; keep standard legibility and avoid texture work in
  // the low-FX/reduced-motion paths. One stamp, no interpolation or overdraw.
  if (!authoredBackground && !low && !reduced && summon.timeAccent) {
    const a = summon.timeAccent;
    const t = (age-a.start)/a.length;
    if (t>=0 && t<1) {
      const layerRadius = radius * (compact ? .84 : 1);
      drawEffekseerLayer(ctx,a.layer,t,at.x,at.y-layerRadius*a.y,
        layerRadius*a.width,layerRadius*a.height,a.opacity*Math.sin(Math.PI*t),
        a.rotation,compact,false);
    }
  }
  if(!authoredBackground)summon.styles.forEach((style,i)=>sigil(ctx,style,at,radius*(1-.19*i),reduced?0:age,power*(i===0?1:.94),i===0?1:-1,low));
  if (!reduced && image?.complete && image.naturalWidth>0) {
    const box=fitLegendarySprite(at,image.naturalWidth,image.naturalHeight,vw,vh,summon.spriteScale);
    const move=summonChoreography(age);
    const w=box.w*move.scale,h=box.h*move.scale;
    const x=clamp(at.x+(box.x-at.x)*move.rise,w/2+7,vw-w/2-7);
    const y=clamp(at.y+(box.y-at.y)*move.rise-23*move.fade,h+7,vh-7);
    ctx.globalAlpha=move.alpha;
    if(!low && !compact){ctx.shadowColor=primary.ink;ctx.shadowBlur=3.6*move.alpha;}
    if(move.fade>.003) {
      const layer=dissolveLayer(image,budget.spriteResolution);
      if(layer) dissolveSprite(ctx,image,layer,x-w/2,y-h,w,h,move.fade,age,summon,low,compact);
      else ctx.drawImage(image,x-w/2,y-h,w,h);
    } else ctx.drawImage(image,x-w/2,y-h,w,h);
    ctx.shadowBlur=0;
  }
  if(!authoredBackground)drawShockwaves(ctx,at,bands,budget.samples,true,low);
  if(!reduced) {
    for(let i=0;i<Math.min(particles.length,authoredBackground?Math.ceil(budget.sparks*.38):budget.sparks);i++){
      const p=particles[i], style=summon.styles[i%summon.styles.length];
      const q=(age-p.delay)/p.life;
      if(q>0&&q<1){
        const a=p.a+p.spin*q*1.6,r=radius*p.dist*out(q);
        const x=at.x+Math.cos(a)*r,y=at.y+Math.sin(a)*r*.27-p.loft*Math.sin(q*1.88);
        drawParticle(ctx,style,x,y,p.r*(1-.45*q),Math.cos(a),-p.loft/53,Math.sin(Math.PI*q)*.85);
      }

    }
  }
  ctx.restore();
}
