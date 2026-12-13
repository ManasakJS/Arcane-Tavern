import manifest from '@/data/green-legendary-vfx.json';
import type { Point } from './types';

export type GreenLegendaryClip =
  | 'turtle-arrival' | 'queen-arrival' | 'queen-night' | 'queen-dawn'
  | 'sanctuary-arrival' | 'hydra-feast';

export type NativeAtlasTier = {
  width: number; height: number; columns: number; rows: number; pages: string[];
  fps?: number; frames?: number;
};
export type NativeAtlas = {
  fps: number; frames: number; high: NativeAtlasTier; low: NativeAtlasTier;
  /** Effect origin in normalized source-frame coordinates. */
  origin?: { x:number; y:number };
};

const clips = manifest as Partial<Record<GreenLegendaryClip, NativeAtlas>>;
const imageCache=new Map<string, Map<number,HTMLImageElement>>();
const maxCachedClips=4;
const baseUrl=import.meta.env.BASE_URL+'fx/green-legendary/';
export const greenLegendaryArrival = (id:string):GreenLegendaryClip|undefined =>
  id==='dec13-green-001'?'turtle-arrival':
  id==='dec13-green-015'||id==='dec13-green-016'?'queen-arrival':undefined;
export const greenLegendaryShift=(intoNight:boolean):GreenLegendaryClip=>intoNight?'queen-night':'queen-dawn';
export const greenLegendaryCardClip=(id:string|undefined):GreenLegendaryClip|undefined=>
  id==='dec13-green-012'?'sanctuary-arrival':id==='dec11-grn-hydra-carrion-feast'?'hydra-feast':
  id?greenLegendaryArrival(id):undefined;

export function greenLegendaryDuration(key:GreenLegendaryClip,fallback:number) {
  const clip=clips[key];
  return clip?.fps&&clip.frames ? clip.frames/clip.fps*1000 : fallback;
}

export function greenLegendaryFrameAt(tier:NativeAtlasTier, elapsedMs:number, fps:number, frames:number) {
  const rate=tier.fps??fps,total=tier.frames??frames;
  const pageSize=tier.columns*tier.rows;
  if (!Number.isFinite(elapsedMs)||elapsedMs<0||rate<=0||total<=0||pageSize<=0) return;
  const index=Math.floor(elapsedMs*rate/1000);
  if(index>=total)return;
  const page=Math.floor(index/pageSize);
  if(page>=tier.pages.length)return;
  const local=index%pageSize;
  return {page,x:(local%tier.columns)*tier.width,y:Math.floor(local/tier.columns)*tier.height};
}

export function greenLegendaryBounds(origin:Point,tier:Pick<NativeAtlasTier,'width'|'height'>,
  viewWidth:number,viewHeight:number,limitWidth:number,limitHeight:number,
  pivot={x:.5,y:.68}) {
  const scale=Math.min(limitWidth/tier.width,limitHeight/tier.height,
    (viewWidth-8)/tier.width,(viewHeight-8)/tier.height);
  if (!Number.isFinite(scale)||scale<=0) return;
  const w=tier.width*scale,h=tier.height*scale;
  return {w,h,x:Math.max(4,Math.min(viewWidth-w-4,origin.x-w*pivot.x)),
    y:Math.max(4,Math.min(viewHeight-h-4,origin.y-h*pivot.y))};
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

function cacheFor(key:GreenLegendaryClip, hd:boolean) {
  const id=key+(hd?':hd':':low');
  const cache=imageCache.get(id)??new Map<number,HTMLImageElement>();
  imageCache.delete(id);imageCache.set(id,cache);
  if(imageCache.size>maxCachedClips) imageCache.delete(imageCache.keys().next().value!);
  return cache;
}

export function warmGreenLegendary(key:GreenLegendaryClip|undefined,hd:boolean) {
  if(!key)return;
  const clip=clips[key];if(!clip)return;
  const tier=hd?clip.high:clip.low;
  const cache=cacheFor(key,hd);
  pageFor(cache,tier,0);
  pageFor(cache,tier,1);
}

/** False leaves the procedural fallback active while a page is loading or absent. */
export function drawGreenLegendary(ctx:CanvasRenderingContext2D,key:GreenLegendaryClip,ms:number,at:Point,
  vw:number,vh:number,hd:boolean,limitW:number,limitH:number) {
  const clip=clips[key];if(!clip)return false;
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
