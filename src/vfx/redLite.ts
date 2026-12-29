/** Lower-rarity Red spell VFX. Grok-authored moving sprites are keyed Offline,
 * not extra videos/decoders. The game events remain the source of all targets. */
import type { CardDefinition, GameEvent } from '@/engine';
import type { SpellAnchors, SpellCue, SpellKind, SpellSignature } from './spellShowcase';
import type { Point } from './types';

export type RedLiteKind='impact'|'wave'|'buff'|'armor'|'summon'|'mana'|'insight'|'bind'|'ritual'|'meteor';
export type RedLiteTier='COMMON'|'RARE'|'EPIC';
export type RedLiteMark={kind:RedLiteKind;tier:RedLiteTier};
const tiers:Record<RedLiteTier,{duration:number;size:number}>={COMMON:{duration:820,size:150},RARE:{duration:980,size:188},EPIC:{duration:1200,size:225}};
const waveRows=new Set([70,71,109,114]);
const summonRows=new Set([42,43,44,46,77,82,83,84,112]);
const buffRows=new Set([27,31,32,33,62,66,78,79,98,102,115]);
const drawRows=new Set([38,39,40,66,74,75,76,82,83,84,110,111]);
const manaRows=new Set([36,37,73,82,83,84,86]);
const armorRows=new Set([41,77,98]);
const delayedRows=new Set([37,46,103,106,107,108,114]);
const choiceRows=new Set([66,82,83,84,108]);
const deferredHits=new Set([46,82,83,84,86,103,106,107,108,114]);
export function redLiteTier(card:Pick<CardDefinition,'id'|'color'|'type'|'rarity'>):RedLiteTier|undefined{
 return card.id.startsWith('gbr-v2-red-')&&card.color==='RED'&&(card.type==='SORCERY'||card.type==='INSTANT'||card.type==='ALTAR')&&card.rarity!=='LEGENDARY'
    ?card.rarity as RedLiteTier:undefined;
}
const rowOf=(cardId:string)=>Number(cardId.slice(-3));
const kinds:Record<RedLiteKind,[SpellKind,SpellSignature]>={
 impact:['bolt','impact'],wave:['wave','surge'],buff:['growth','bloom'],armor:['shield','ward'],
 summon:['ritual','invoke'],mana:['ritual','mana'],insight:['ritual','insight'],bind:['veil','bind'],
 ritual:['ritual','countdown'],meteor:['bolt','impact'],
};
function seed(s:string){let a=2166136261;for(let i=0;i<s.length;i++)a=Math.imul(a^s.charCodeAt(i),16777619);return a>>>0;}
function makeCue(cardId:string,tier:RedLiteTier,kind:RedLiteKind,at:Point,identity:string,delay=0,from?:Point):SpellCue{
 const [spellKind,signature]=kinds[kind];
 return {cardId,kind:spellKind,signature,at,from,delay,seed:seed(identity),scale:1,
   motif:'fire',glow:'#ff7542',accent:'#ffb953',core:'#fff0ad',
   ...(kind==='impact'||kind==='meteor'?{impact:'hit' as const}:kind==='wave'?{impact:'sweep' as const}:{}),
   redLite:{kind,tier}};
}
type Cast=Extract<GameEvent,{type:'SPELL_CAST'}>;
/** Initial casts do not promise an outcome for an unconfirmed choice, a
 * scheduled hit or a full board. Draw/summon/buff signs use confirmed events. */
export function planRedLiteSpell(card:CardDefinition,cast:Cast,anchors:SpellAnchors,batch:readonly GameEvent[],resolvedOnly=false):SpellCue[]|undefined{
 const tier=redLiteTier(card);if(!tier)return undefined;
 const row=rowOf(card.id),owner=cast.playerId,own=anchors.board(owner)??anchors.hero(owner);
 if(!own)return [];
 const selected=cast.target&&anchors.target(cast.target);
 const hero=anchors.hero(owner)??own;
 const result:SpellCue[]=[];const seen=new Set<string>();
 const add=(kind:RedLiteKind,at:Point|null|undefined,identity:string,from?:Point)=>{
  if(!at||result.length>=14)return;
  const key=kind+':'+at.x+':'+at.y;if(seen.has(key))return;seen.add(key);
  result.push(makeCue(card.id,tier,kind,at,identity,Math.min(250,result.length*43),from));
 };
 const index=batch.findIndex(e=>e.id===cast.id);
 const events:GameEvent[]=[];
 for(let i=resolvedOnly?0:index+1;(resolvedOnly||index>=0)&&i<batch.length;i++){
  const e=batch[i];if(e.type==='SPELL_CAST'||e.type==='CARD_PLAYED'||e.type==='FINAL_TRIGGER_FIRED')break;events.push(e);
 }
 for(const e of events){
  switch(e.type){
   case 'DAMAGE_DEALT':
    if((e.sourceCardId===card.id&&(!e.sourceInstanceId||e.sourceInstanceId===cast.instanceId))&&(e.amount>0||(e.armorAbsorbed??0)>0)){
     const at=anchors.target(e.target);add(waveRows.has(row)?'wave':'impact',at,e.id,at&&e.target.kind==='HERO'&&e.target.playerId===owner?undefined:own);
    }break;
   case 'STATUS_APPLIED':
    if(e.sourcePlayerId===owner&&(!e.sourceCardId||e.sourceCardId===card.id)&&e.status==='burn'&&e.amount>0)add('bind',anchors.target(e.target),e.id);
    break;
   case 'STATUS_REMOVED':
    if(row===45&&e.sourcePlayerId===owner&&e.amount>0)add('buff',anchors.target(e.target),e.id);break;
   case 'MINION_SUMMONED':
    if(summonRows.has(row)&&e.playerId===owner)add('summon',anchors.slot?.(e.playerId,e.slotIndex)??anchors.target({kind:'MINION',instanceId:e.instanceId}),e.id);
    break;
   case 'MINION_BUFFED':
    if(buffRows.has(row)&&(e.attackDelta!==0||e.healthDelta!==0||e.grantedKeywords?.length)){
     add(e.attackDelta<0||e.healthDelta<0?'bind':row===98?'armor':'buff',anchors.target({kind:'MINION',instanceId:e.targetInstanceId}),e.id);
    }break;
   case 'ARMOR_GAINED':
    if(armorRows.has(row)&&e.sourcePlayerId===owner&&e.amount>0)add('armor',anchors.target(e.target),e.id);break;
   case 'RESOURCE_GAINED':
    if(manaRows.has(row)&&e.playerId===owner&&e.color==='RED'&&e.amount>0&&(!e.sourceCardId||e.sourceCardId===card.id))add('mana',anchors.resource?.(owner,'RED')??hero,e.id);break;
   case 'MANA_UPDATED':
    // Restrict mana visuals to effects that grant mana; payment and arbitrary
    // MANA_UPDATED events must not masquerade as positive mana outcomes.
    if([36,37,86].includes(row)&&e.playerId===owner)add('mana',anchors.resource?.(owner,'RED')??hero,e.id);break;
   case 'CARD_DRAWN':
    if(drawRows.has(row)&&e.playerId===owner)add('insight',anchors.draw?.(owner)??hero,e.id);break;
   case 'GRAVEYARD_UPDATED':
    if([73,75,111,113].includes(row)&&e.removedCardIds?.length)add('ritual',anchors.graveyard?.(e.playerId)??hero,e.id);break;
  }
 }
 if(result.length)return result;
 if(resolvedOnly)return [];
 // An unresolved choice or pending delayed spell is only an invocation, no
 // positive buff or fake damage/summon. A chosen slot is safe for an omen.
 if(choiceRows.has(row)||delayedRows.has(row))return [makeCue(card.id,tier,'ritual',selected??own,cast.id)];
 // No materialized outcome: a short neutral invocation, never a fake hit.
 return [makeCue(card.id,tier,'ritual',selected??own,cast.id)];
}
export function planRedLiteDeferredImpact(event:Extract<GameEvent,{type:'DAMAGE_DEALT'}>,at:Point):SpellCue|undefined{
 const id=event.sourceCardId;if(!id?.startsWith('gbr-v2-red-')||!deferredHits.has(rowOf(id))||event.amount<=0)return;
 const row=rowOf(id),tier:RedLiteTier=row<50?'COMMON':row<100?'RARE':'EPIC';
 return makeCue(id,tier,[106,107].includes(row)?'meteor':[108,114].includes(row)?'wave':'impact',at,event.id);
}

// 30 frames at 256x144: <4.5MB decoded per sheet. Cache a bounded number of
// images, no simultaneous video playback. Opacity is a smooth moving fade.
const W=256,H=144,COLS=6,FRAMES=30;
const atlases=new Map<RedLiteKind,HTMLImageElement>();
const selectedSource=new WeakMap<SpellCue,HTMLImageElement|false>();
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
export const redLiteLifetime=(mark:RedLiteMark)=>tiers[mark.tier].duration;
export function prepareRedLite(mark:RedLiteMark){
 if(typeof Image==='undefined')return;
 const found=atlases.get(mark.kind);if(found){atlases.delete(mark.kind);atlases.set(mark.kind,found);return found;}
 const img=new Image();img.decoding='async';img.src=import.meta.env.BASE_URL+'fx/red-lite/'+mark.kind+'.webp';
 atlases.set(mark.kind,img);while(atlases.size>5)atlases.delete(atlases.keys().next().value!);return img;
}
export function redLiteFrame(mark:RedLiteMark,elapsed:number,hasFlight:boolean){
 const duration=redLiteLifetime(mark),flight=hasFlight?Math.round(duration*.25):0;
 if(elapsed<flight||elapsed>=duration)return null;
 const t=clamp((elapsed-flight)/(duration-flight)),f=Math.min(FRAMES-1,Math.floor(t*FRAMES));
 return {x:(f%COLS)*W,y:Math.floor(f/COLS)*H,index:f,alpha:smooth(t/.07)*(1-smooth((t-.74)/.26))};
}
/** Tapered curved flight is a separate native path aimed at the actual target.
 * No legacy focal image or particle overlay is drawn when the atlas is active. */
function flight(ctx:CanvasRenderingContext2D,from:Point,at:Point,t:number,small:boolean){
 if(t<0||t>=1)return;
 const dx=at.x-from.x,dy=at.y-from.y,d=Math.hypot(dx,dy);if(d<8)return;
 const bend=Math.min(54,d*.17);
 const p=(u:number)=>({x:from.x+dx*u-dy/d*bend*Math.sin(Math.PI*u),y:from.y+dy*u+dx/d*bend*Math.sin(Math.PI*u)});
 const count=small?12:18,head=p(t),tail=p(Math.max(0,t-.28));
 ctx.save();ctx.globalCompositeOperation='screen';
 const grad=ctx.createLinearGradient(tail.x,tail.y,head.x,head.y);grad.addColorStop(0,'rgba(255,45,0,0)');grad.addColorStop(.65,'rgba(255,110,19,.85)');grad.addColorStop(1,'#fff5c7');
 const strip=(width:number,fill:CanvasGradient|string)=>{
  ctx.beginPath();let left:Point[]=[],right:Point[]=[];
  for(let i=0;i<=count;i++){
   const q=Math.max(0,t-.28)+Math.min(.28,t)*i/count;
   const pos=p(q),next=p(Math.min(1,q+.015)),prev=p(Math.max(0,q-.015));const vx=next.x-prev.x,vy=next.y-prev.y,n=Math.hypot(vx,vy)||1;
   const w=width*Math.sin(Math.PI*i/count)**.7;
   left.push({x:pos.x-vy/n*w,y:pos.y+vx/n*w});right.push({x:pos.x+vy/n*w,y:pos.y-vx/n*w});
  }
  ctx.moveTo(left[0].x,left[0].y);for(const v of left.slice(1))ctx.lineTo(v.x,v.y);for(const v of right.reverse())ctx.lineTo(v.x,v.y);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
 };
 ctx.shadowBlur=small?7:14;ctx.shadowColor='#ff571d';strip(small?7:12,grad);ctx.shadowBlur=0;strip(small?2:3,'#ffdf9e');ctx.restore();
}
export function drawRedLiteSpell(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,small:boolean):boolean{
 const mark=cue.redLite;if(!mark)return false;
 const duration=redLiteLifetime(mark);
 if(elapsed<0||elapsed>=duration)return true;
 let img=selectedSource.get(cue);
 if(img===undefined){
  const loaded=prepareRedLite(mark);
  if(!loaded){selectedSource.set(cue,false);return false;}
  if(!loaded.complete){if(elapsed<110)return true;selectedSource.set(cue,false);return false;}
  if(loaded.naturalWidth!==W*COLS||loaded.naturalHeight!==H*Math.ceil(FRAMES/COLS)){selectedSource.set(cue,false);return false;}
  img=loaded;selectedSource.set(cue,img);
 }
 if(!img)return false;
 const hasFlight=mark.kind==='impact'&&!!cue.from&&Math.hypot(cue.at.x-cue.from.x,cue.at.y-cue.from.y)>12;
 const travel=hasFlight?Math.round(duration*.25):0;
 if(hasFlight&&elapsed<travel){flight(ctx,cue.from!,cue.at,elapsed/travel,small);return true;}
 const frame=redLiteFrame(mark,elapsed,hasFlight);if(!frame)return true;
 const base=tiers[mark.tier].size*(small?.76:1);
 const vw=ctx.canvas.clientWidth||ctx.canvas.width,vh=ctx.canvas.clientHeight||ctx.canvas.height;
 const width=Math.min(base*(mark.kind==='wave'?1.18:1),vw*.46,vh*.65*W/H),height=width*H/W;
 // Nudge edge-local UI effects inwards rather than clipping their whole
 // sprite (hero and supplemental mana anchors can be 20px from an edge).
 const at={x:Math.max(width*.5+2,Math.min(vw-width*.5-2,cue.at.x)),
   y:Math.max(height*.57+2,Math.min(vh-height*.43-2,cue.at.y))};
 ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=frame.alpha;
 ctx.drawImage(img,frame.x,frame.y,W,H,at.x-width/2,at.y-height*.57,width,height);ctx.restore();return true;
}
