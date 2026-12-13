/** Always presents only the artwork layer; each spell still owns its resolved targets. */
export const LEGENDARY_REFRESH_IDS: ReadonlySet<string> = new Set([
  'dec11-grn-hydra-carrion-feast','glo-clr-grn-03','glo-ctl-grn-15',
  'dec11-blue-037','dec11-blue-019','glo-clr-gry-03','dec12-gray-059',
  'dec12-gray-033','dec12-gray-029','dec12-black-034',
]);
export const MIDAS_NATIVE_PROP_IDS: ReadonlySet<string>=new Set(['dec13-midas-013','dec13-midas-037','dec13-midas-048']);
export const MIDAS_NATIVE_SUMMON_IDS: ReadonlySet<string> = new Set(['dec13-midas-001','dec13-midas-036','dec13-midas-039','dec13-midas-046']);
export const TEMPORAL_DRAGON_BREATH_ID = 'dec12-gray-052';
export const hasBakedSpellIntro = (id: string) => id === TEMPORAL_DRAGON_BREATH_ID || LEGENDARY_REFRESH_IDS.has(id);
const cached = new Map<string,{low:HTMLImageElement;high?:HTMLImageElement[]}>();
const load=(key:string,base:string)=>{
  const img=new Image();
  img.decoding='async';
  const midas=MIDAS_NATIVE_SUMMON_IDS.has(key)||MIDAS_NATIVE_PROP_IDS.has(key);
  const folder=key===TEMPORAL_DRAGON_BREATH_ID?'temporal-dragon':'legendary-refresh/'+key;
  img.src=import.meta.env.BASE_URL+'fx/effekseer/'+(midas?key+'-'+base:folder+'/'+base)+'.webp';
  void img.decode?.().catch(()=>{});
  return img;
};
const loaded=(img:HTMLImageElement|undefined,w:number,h:number)=>Boolean(img?.complete&&img.naturalWidth===w&&img.naturalHeight===h);

/** Bounded residency: never keep the decoded HD sheets for all eleven spells at once. */
export function warmLegendaryIntro(id:string|undefined,hi:boolean){
  if(!id||(!hasBakedSpellIntro(id)&&!MIDAS_NATIVE_SUMMON_IDS.has(id)&&!MIDAS_NATIVE_PROP_IDS.has(id))||typeof Image==='undefined')return;
  const state=cached.get(id)??{low:load(id,'low')};
  if(hi)state.high??=[load(id,'hd-1'),load(id,'hd-2')];
  cached.delete(id);
  cached.set(id,state);
  if(cached.size>3){ const earliest=cached.keys().next().value;if(earliest)cached.delete(earliest); }
}

export function refreshFrame(t:number,ready:readonly boolean[]){
  if(!Number.isFinite(t)||t<0||t>=1)return;
  const n=Math.floor(t*36),page=Math.floor(n/18);
  if(ready[page]){
    const f=n%18;return {page,x:f%3*768,y:Math.floor(f/3)*432,width:768,height:432};
  }
  return {page:-1,x:n%6*384,y:Math.floor(n/6)*216,width:384,height:216};
}

export function drawLegendaryIntro(ctx:CanvasRenderingContext2D,id:string,t:number,
  box:{x:number;y:number;w:number;h:number},reduced:boolean,hi:boolean,opacity=1){
  if(reduced)return false;
  const images=cached.get(id);
  if(!images)return false;
  const f=refreshFrame(t,hi?images.high?.map(im=>loaded(im,2304,2592))??[]:[]);
  if(!f)return false;
  const image=f.page<0?images.low:images.high?.[f.page];
  if(!image||(f.page<0&&!loaded(image,2304,1296)))return false;
  const w=Math.min(box.w,box.h*16/9),h=w*9/16;
  ctx.save();
  ctx.globalAlpha=opacity;
  if(MIDAS_NATIVE_SUMMON_IDS.has(id)||MIDAS_NATIVE_PROP_IDS.has(id))ctx.globalCompositeOperation='source-over';
  ctx.drawImage(image,f.x,f.y,f.width,f.height,box.x-w/2,box.y-h/2,w,h);
  ctx.restore();
  return true;
}
