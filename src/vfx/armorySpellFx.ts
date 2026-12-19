import {findCardDef} from '@/engine/cardRegistry';
import type {SpellCue} from './spellShowcase';

export const paletteStyles={
 sun:{size:232,elevation:47,rim:'#e3aa5c'},
 iron:{size:218,elevation:44,rim:'#c1b6a5'},
 frost:{size:227,elevation:42,rim:'#91dfff'},
 cuirass:{size:240,elevation:55,rim:'#bcc5df'},
 blade:{size:229,elevation:45,rim:'#dab2e0'},
 siege:{size:249,elevation:47,rim:'#d2b17c'},
 rail:{size:222,elevation:38,rim:'#b7bad1'},
 tool:{size:219,elevation:41,rim:'#b9bccb'},
 vessel:{size:228,elevation:48,rim:'#e5c284'},
} as const;
type Style=keyof typeof paletteStyles;
// Roles affect presentation only, including cases where a single spell has
// both an enemy hit and a separate defensive cue on the caster.
type Role='protect'|'target'|'shatter'|'device'|'formation';
type ArmoryFx={style:Style;role:Role};
const groups:ReadonlyArray<readonly [Style,Role,readonly string[]]>=[
 ['sun','protect',['radiant_aegis_x','dec11-white-003','divine_intervention_heal','ex-white-010','ex-white-018','ex-white-020','ex-white-021',
   'ex-white-028','ex-white-029','glo-ctl-wht-06','glo-ctl-wht-12','glo-ctl-wht-13','ex-multi-026']],
 ['iron','protect',['ccr-yellow-026','ccr-yellow-029','valiant_stance','glo-ctl-yel-01','glo-ctl-yel-11','glo-ctl-yel-14','glo-pdf-yel-war-prep','ex-multi-015','ex-neutral-030']],
 ['iron','formation',['ccr-yellow-032','ccr-yellow-033','glo-ctl-yel-05','glo-pdf-yel-shield-charge']],
 ['iron','device',['glo-pdf-yel-shields']],
 ['frost','protect',['glo-ctl-blu-05']],
 ['frost','target',['dec11-blue-030']],
 ['frost','device',['dec11-blue-012']],
 ['frost','shatter',['ccr-blue-082','ex-multi-009']],
 ['cuirass','protect',['ex-gray-009','ex-gray-012','ex-gray-030','dec12-gray-020','glo-ctl-gry-06','glo-ctl-gry-10','ex-neutral-007']],
 ['blade','target',['radiant_smite','dec11-white-018','murder_blade','glo-ctl-blk-12','dec11-blue-046']],
 ['blade','shatter',['ex-white-026','ex-black-015']],
 ['blade','formation',['ccr-yellow-028','glo-ctl-yel-13']],
 ['siege','formation',['ccr-yellow-030']],
 ['siege','target',['glo-pdf-yel-archery']],
 ['siege','device',['dec11-blue-023']],
 ['rail','protect',['ex-neutral-019','ex-neutral-032']],
 ['rail','formation',['ex-neutral-031']],
 ['rail','target',['ex-white-019']],
 ['tool','shatter',['ex-neutral-010','ex-neutral-020']],
 ['tool','device',['ex-neutral-035']],
 ['vessel','protect',['ex-multi-007','ex-multi-019']],
 ['vessel','device',['dec11-blue-044']],
 ['vessel','target',['red-rework-explosive-collar','ex-red-015']],
];
const armoryIds=new Map<string,ArmoryFx>();
for(const [style,role,ids] of groups) for(const id of ids)armoryIds.set(id,{style,role});
export const ARMORY_CARD_IDS=Array.from(armoryIds.keys()).filter(id=>!findCardDef(id)?.retired);

export function armoryFxFor(c:SpellCue):ArmoryFx|undefined {
 const mapped=armoryIds.get(c.cardId??'');
 if(!mapped)return;
 switch(mapped.role){
  case 'protect': if(c.kind!=='shield'&&c.kind!=='growth')return;break;
  case 'device': if(c.kind!=='ritual')return;break;
  case 'formation': if(c.kind!=='wave'&&c.kind!=='growth')return;break;
  case 'target':
  case 'shatter': if(c.kind==='wave'||c.kind==='ritual'||c.kind==='shield'||c.kind==='growth')return;break;
 }
 return mapped;
}
const tile=192,cols=6,frames=24;
const assets=new Map<Style,HTMLImageElement>();
const fallback=new WeakSet<SpellCue>();
const clamp=(t:number)=>Math.min(1,Math.max(0,t));
const curve=(t:number)=>{const u=clamp(t);return u*u*(3-2*u);};
export function prepareArmorySpell(c:SpellCue){
 const f=armoryFxFor(c);
 if(!f||typeof Image==='undefined')return;
 const h=assets.get(f.style);if(h)return h;
 const im=new Image();im.decoding='async';im.src=import.meta.env.BASE_URL+'fx/effekseer/armory-'+f.style+'.webp';assets.set(f.style,im);return im;
}
export function armoryFrame(f:ArmoryFx,c:SpellCue,t:number,compact:boolean){
 const style=paletteStyles[f.style];
 const size=style.size*(compact?.63:1)*(.90+c.scale*.10);
 // Disarm spells first show the assembled equipment, then run the
 // assembly in reverse so the metal peels away instead of growing armor.
 const progress=f.role==='shatter'?clamp(.61+.30*t-.90*curve((t-.31)/.60)):clamp(t);
 let frame=Math.min(frames-1,Math.floor(progress*frames));
 if(compact)frame-=frame%2;
 return {frame,size,y:c.at.y-style.elevation*(compact?.70:1),opacity:f.role==='shatter'?curve(t/.08)*(1-curve((t-.78)/.22)):1};
}
/** Art, not hit markers: wider glints are retained around the confirmed cue;
 * the number/position of targets and damage are not modified. */
export function drawArmorySpell(ctx:CanvasRenderingContext2D,c:SpellCue,t:number,compact:boolean){
 const f=armoryFxFor(c);if(!f||fallback.has(c))return false;
 const im=prepareArmorySpell(c);if(!im)return false;
 if(!im.complete||im.naturalWidth!==tile*cols||im.naturalHeight!==tile*4){
  if(!im.complete&&t<.12)return true;
  fallback.add(c);
  return false;
 }
 const {frame,size,y,opacity}=armoryFrame(f,c,t,compact);
 const wide=!!c.width&&c.width>=230;
 const count=wide&&!compact?3:1;
 const baseX=c.at.x;
 const style=paletteStyles[f.style];
 const stamp=(q:number,x:number,y:number,w:number,alpha:number,rotation:number)=>{
  if(q<0||q>=frames||alpha<=.018)return;
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=alpha;ctx.translate(x,y);
  if(rotation)ctx.rotate(rotation);
  ctx.drawImage(im,q%cols*tile,Math.floor(q/cols)*tile,tile,tile,-w/2,-w/2,w,w);ctx.restore();
 };
 const swash=curve(t/.23)*(1-curve((t-.48)/.51));
 if(!compact && swash>.027){
  const span=wide?Math.min(c.width!*.58,400):size*.83;
  ctx.save();ctx.globalCompositeOperation='screen';ctx.translate(baseX,c.at.y+14);ctx.scale(span,size*.22);
  const halo=ctx.createRadialGradient(0,0,0,0,0,1);
  halo.addColorStop(0,style.rim+'79');halo.addColorStop(.43,style.rim+'26');halo.addColorStop(1,style.rim+'00');
  ctx.fillStyle=halo;ctx.globalAlpha=swash*.79;ctx.fillRect(-1,-1,2,2);ctx.restore();
  const rays=f.role==='shatter'?3:4;
  for(let i=0;i<rays;i++){
   const sign=i%2?1:-1,k=Math.floor(i/2),q=curve((t-i*.022)/.54);
   const sx=baseX+sign*size*(.08+q*(.31+k*.085)),sy=c.at.y+21-size*(.02+q*(.36+k*.13));
   const w=size*(.084+k*.017),rise=size*(.42+k*.11)*swash;
   if(rise<4)continue;
   ctx.save();ctx.globalCompositeOperation='screen';ctx.translate(sx,sy);
   const plume=ctx.createLinearGradient(0,rise*.10,sign*w*2.7,-rise);
   plume.addColorStop(0,style.rim+'63');plume.addColorStop(.36,c.glow+'30');plume.addColorStop(1,c.glow+'00');
   ctx.globalAlpha=swash*(.71-k*.12);ctx.fillStyle=plume;ctx.beginPath();ctx.moveTo(-w*.50,rise*.12);
   ctx.bezierCurveTo(-w*.9,-rise*.24,sign*w*2.4,-rise*.58,sign*w*2.7,-rise);
   ctx.bezierCurveTo(sign*w*1.84,-rise*.50,w*.77,-rise*.20,w*.44,rise*.08);ctx.closePath();ctx.fill();ctx.restore();
  }
 }
 for(let i=0;i<count;i++){
  const k=count===1?0:i-1,space=wide?Math.min(c.width!*.33,206):0;
  const live=k===0?frame:Math.max(0,frame-(k<0?2:4));
  const uniform=k===0?1:.77;
  stamp(live,baseX+k*space,y+Math.abs(k)*13,size*uniform,opacity*(k===0?.99:.83),k*.09);
 }
 return true;
}
