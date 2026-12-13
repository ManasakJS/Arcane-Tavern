import grayManifest from '@/data/gray-time-vfx.json';
import manifest from '@/data/eden-legendary-vfx.json';
import emberManifest from '@/data/ember-legendary-vfx.json';
import type { Point } from './types';
import {greenLegendaryFrameAt,greenLegendaryBounds,type NativeAtlas,type NativeAtlasTier} from './greenLegendaryNative';

export const EDEN_GARDEN_ID='dec13-eden-039';
export const EDEN_WARNING_ID='dec11-white-052';
export const EDEN_CREATURE_IDS:ReadonlySet<string>=new Set([
  'dec11-white-051','dec13-eden-025','dec13-eden-026','dec13-eden-027','dec13-eden-028','dec13-eden-031',
]);
export const EDEN_SPELL_IDS:ReadonlySet<string>=new Set([
  EDEN_WARNING_ID,'dec11-white-041','dec13-eden-017',
]);
const clips={...manifest,...emberManifest,...grayManifest} as Readonly<Partial<Record<string,NativeAtlas>>>;
const imageCache=new Map<string,Map<number,HTMLImageElement>>();
const maxCachedClips=4;
const baseUrl=(key:string)=>import.meta.env.BASE_URL+'fx/'+(key.startsWith('dec13-ember-')?'ember-legendary':key.startsWith('dec13-time-')?'gray-time':'eden-legendary')+'/';
export const edenLegendaryCardClip=(id:string|undefined):string|undefined=>id&&clips[id]?id:undefined;

export function edenLegendaryDuration(key:string,fallback:number) {
  const clip=clips[key];
  return clip?.fps&&clip.frames ? clip.frames/clip.fps*1000 : fallback;
}

function pageFor(key:string,cache:Map<number,HTMLImageElement>,tier:NativeAtlasTier,page:number) {
  const path=tier.pages[page];
  if(!path||typeof Image==='undefined')return;
  let img=cache.get(page);
  if(!img) {
    img=new Image();img.decoding='async';img.src=baseUrl(key)+path;
    void img.decode?.().catch(()=>{});
    cache.set(page,img);
  }
  return img;
}

function cacheFor(key:string, hd:boolean) {
  const id=key+(hd?':hd':':low');
  const cache=imageCache.get(id)??new Map<number,HTMLImageElement>();
  imageCache.delete(id);imageCache.set(id,cache);
  if(imageCache.size>maxCachedClips) imageCache.delete(imageCache.keys().next().value!);
  return cache;
}

export function warmEdenLegendary(key:string|undefined,hd:boolean) {
  if(!key)return;
  const clip=clips[key];if(!clip)return;
  const tier=hd?clip.high:clip.low;
  const cache=cacheFor(key,hd);
  pageFor(key,cache,tier,0);
  pageFor(key,cache,tier,1);
}

/** False leaves the procedural fallback active while a page is loading or absent. */
export function drawEdenLegendary(ctx:CanvasRenderingContext2D,key:string,ms:number,at:Point,
  vw:number,vh:number,hd:boolean,limitW:number,limitH:number) {
  const clip=clips[key];if(!clip)return false;
  const tier=hd?clip.high:clip.low;
  const frame=greenLegendaryFrameAt(tier,ms,clip.fps,clip.frames);
  if(!frame)return false;
  const bounds=greenLegendaryBounds(at,tier,vw,vh,limitW,limitH,clip.origin);
  if(!bounds)return false;
  const cache=cacheFor(key,hd);
  const img=pageFor(key,cache,tier,frame.page);
  pageFor(key,cache,tier,frame.page+1);
  for(const page of cache.keys())if(page<frame.page||page>frame.page+1)cache.delete(page);
  if(!img?.complete||img.naturalWidth!==tier.width*tier.columns||img.naturalHeight!==tier.height*tier.rows)return false;
  ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  ctx.drawImage(img,frame.x,frame.y,tier.width,tier.height,bounds.x,bounds.y,bounds.w,bounds.h);
  ctx.restore();
  return true;
}

