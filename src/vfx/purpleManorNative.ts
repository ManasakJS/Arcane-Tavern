import recipes from '@/data/purple-manor-vfx.json';
import type {Point} from './types';

export type PurpleNativeKey='eva-dawn'|'eva-dusk'|'eva-summon-day'|'eva-summon-night'|'queen-summon'|'chamber-entry'|'chamber-activate';
type AtlasTier={
  width:number; height:number; columns:number; rows:number; pages:string[];
  fps?:number; frames?:number;
};
type Recipe={frames:number;fps:number;low:AtlasTier;high:AtlasTier};
type Cache=Map<number,HTMLImageElement>;
const manifest=recipes as Partial<Record<PurpleNativeKey,Recipe>>;
const resident=new Map<string,Cache>();
const LIMIT=2;

export function purpleNativeDuration(key:PurpleNativeKey,fallback:number):number {
  const r=manifest[key];
  return r&&r.frames>0&&r.fps>0 ? r.frames*1000/r.fps : fallback;
}
const getPage=(cache:Cache,tier:AtlasTier,page:number)=>{
  const path=tier.pages[page];
  if(!path)return;
  let image=cache.get(page);
  if(!image){
    image=new Image();image.decoding='async';
    image.src=import.meta.env.BASE_URL+'fx/effekseer/purple-manor/'+path;
    void image.decode?.().catch(()=>{});
    cache.set(page,image);
  }
  return image;
};
const cacheKey=(key:PurpleNativeKey,hd:boolean)=>key+(hd?':hd':':low');
/** Warm the first two pages; only fetch the selected quality. */
export function warmPurpleNative(key:PurpleNativeKey,hd:boolean) {
  const recipe=manifest[key];
  if(!recipe||typeof Image==='undefined')return;
  const id=cacheKey(key,hd),cache=resident.get(id)??new Map<number,HTMLImageElement>();
  const tier=hd?recipe.high:recipe.low;
  getPage(cache,tier,0);getPage(cache,tier,1);
  resident.delete(id);resident.set(id,cache);
  while(resident.size>LIMIT)resident.delete(resident.keys().next().value!);
}
export function purpleNativeFrame(index:number,tier:Pick<AtlasTier,'width'|'height'|'columns'|'rows'|'pages'>) {
  const pageSize=tier.columns*tier.rows;
  if(!Number.isInteger(index)||index<0||!pageSize)return;
  const page=Math.floor(index/pageSize);
  if(page>=tier.pages.length)return;
  const local=index%pageSize;
  return {page,x:(local%tier.columns)*tier.width,y:Math.floor(local/tier.columns)*tier.height,width:tier.width,height:tier.height};
}
function available(image:HTMLImageElement|undefined,tier:AtlasTier){
  return !!image?.complete && image.naturalWidth===tier.width*tier.columns
    && image.naturalHeight===tier.height*tier.rows;
}
/** True only when the authored animation actually drew; caller must not layer its fallback on top. */
export function drawPurpleNative(ctx:CanvasRenderingContext2D,key:PurpleNativeKey,ms:number,at:Point,
  box:{width:number;height:number},hd:boolean,reduced:boolean,opacity=1):boolean {
  if(reduced||!Number.isFinite(ms)||ms<0||box.width<=0||box.height<=0)return false;
  const r=manifest[key];
  if(!r||ms>=purpleNativeDuration(key,0))return false;
  const tier=hd?r.high:r.low,id=cacheKey(key,hd);
  if(!resident.has(id))warmPurpleNative(key,hd);
  const cache=resident.get(id);
  const f=purpleNativeFrame(Math.min((tier.frames??r.frames)-1,Math.floor(ms*(tier.fps??r.fps)/1000)),tier);
  if(!cache||!f)return false;
  const image=getPage(cache,tier,f.page);
  getPage(cache,tier,f.page+1);
  for(const page of cache.keys())if(page<f.page||page>f.page+1)cache.delete(page);
  if(!image||!available(image,tier))return false;
  const ratio=f.width/f.height;
  const width=Math.min(box.width,box.height*ratio),height=width/ratio;
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=opacity;
  ctx.drawImage(image,f.x,f.y,f.width,f.height,at.x-width/2,at.y-height/2,width,height);
  ctx.restore();
  return true;
}
