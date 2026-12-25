import {drawGrokMotion} from './grokMotion';
import manifest from '@/data/frost-legendary-vfx.json';
import type { Point } from './types';
import {greenLegendaryFrameAt,greenLegendaryBounds,type NativeAtlas,type NativeAtlasTier} from './greenLegendaryNative';

export type FrostLegendaryClip = 'qingling-arrival' | 'academy-arrival' | 'academy-activate';
export const QINGLING_ID = 'dec13-frost-001', FROST_ACADEMY_ID = 'dec13-frost-002';

const clips = manifest as Partial<Record<FrostLegendaryClip, NativeAtlas>>;
const imageCache=new Map<string, Map<number,HTMLImageElement>>();
const maxCachedClips=4;
const baseUrl=import.meta.env.BASE_URL+'fx/frost-legendary/';
export const frostLegendaryCardClip = (id: string | undefined): FrostLegendaryClip | undefined =>
  id === QINGLING_ID ? 'qingling-arrival' : id === FROST_ACADEMY_ID ? 'academy-arrival' : undefined;

export function frostLegendaryDuration(key:FrostLegendaryClip,fallback:number) {
  const clip=clips[key];
  return clip?.fps&&clip.frames ? clip.frames/clip.fps*1000 : fallback;
}

function pageFor(cache:Map<number,HTMLImageElement>,tier:NativeAtlasTier,page:number) {
  const path=tier.pages[page];
  if(!path||typeof Image==='undefined')return;
  let img=cache.get(page);
  if(!img) {
    img=new Image();img.decoding='async';img.src=baseUrl+path;
    void img.decode?.().catch(()=>{});
    cache.set(page,img);
  }
  return img;
}

function cacheFor(key:FrostLegendaryClip, hd:boolean) {
  const id=key+(hd?':hd':':low');
  const cache=imageCache.get(id)??new Map<number,HTMLImageElement>();
  imageCache.delete(id);imageCache.set(id,cache);
  if(imageCache.size>maxCachedClips) imageCache.delete(imageCache.keys().next().value!);
  return cache;
}

export function warmFrostLegendary(key:FrostLegendaryClip|undefined,hd:boolean) {
  if(!key)return;
  const clip=clips[key];if(!clip)return;
  const tier=hd?clip.high:clip.low;
  const cache=cacheFor(key,hd);
  pageFor(cache,tier,0);
  pageFor(cache,tier,1);
}

/** False leaves the procedural fallback active while a page is loading or absent. */
export function drawFrostLegendary(ctx:CanvasRenderingContext2D,key:FrostLegendaryClip,ms:number,at:Point,
  vw:number,vh:number,hd:boolean,limitW:number,limitH:number) {
  const clip=clips[key];if(!clip)return false;
  if(key.startsWith('academy')&&drawGrokMotion(ctx,'academy',at,Math.min(vw*.96,limitW),ms,frostLegendaryDuration(key,0),false))return true;
  const tier=hd?clip.high:clip.low;
  const frame=greenLegendaryFrameAt(tier,ms,clip.fps,clip.frames);
  if(!frame)return false;
  const bounds=greenLegendaryBounds(at,tier,vw,vh,limitW,limitH,clip.origin);
  if(!bounds)return false;
  const cache=cacheFor(key,hd);
  const img=pageFor(cache,tier,frame.page);
  pageFor(cache,tier,frame.page+1);
  for(const page of cache.keys())if(page<frame.page||page>frame.page+1)cache.delete(page);
  if(!img?.complete||img.naturalWidth!==tier.width*tier.columns||img.naturalHeight!==tier.height*tier.rows)return false;
  ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  ctx.drawImage(img,frame.x,frame.y,tier.width,tier.height,bounds.x,bounds.y,bounds.w,bounds.h);
  ctx.restore();
  return true;
}

/** Separate painted building layer; the native atlas supplies the frost gates and blades. */
export function drawFrostAcademyPortrait(ctx:CanvasRenderingContext2D,image:HTMLImageElement,age:number,at:Point,
  width:number,height:number) {
  if (!image.complete||!image.naturalWidth||!image.naturalHeight||age<140||age>=1710) return;
  const unit=(n:number)=>Math.max(0,Math.min(1,n));
  const ramp=(x:number)=>{const t=unit(x);return t*t*(3-2*t);};
  const rise=ramp((age-140)/430),leave=ramp((age-1040)/670);
  const s=.82+.18*rise;
  const b=greenLegendaryBounds(
    {x:at.x,y:at.y-height*.035-13*rise}, {width:image.naturalWidth,height:image.naturalHeight},
    width,height,Math.min(width*.65,410)*s,Math.min(height*.45,280)*s,{x:.5,y:.73},
  );
  if (!b) return;
  ctx.save();
  ctx.globalAlpha=rise*(1-leave)*.94;
  ctx.drawImage(image,b.x,b.y,b.w,b.h);
  ctx.restore();
}
