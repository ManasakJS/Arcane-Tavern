import {drawGrokPrimary} from './grokMotion';
import type {GameEvent,PlayerId} from '@/engine';
import type {SpellAnchors,SpellCue} from './spellShowcase';
import type {Point} from './types';
import {drawGrayResult,grayResultDuration,type GrayResultLine} from './grayResultSummary';
import {magicRibbon,magicCurve,magicArrival,temporalVortex,softStep} from './grayMagicMotion';

export const GRAY_V2_CINEMATIC_IDS=new Set(['gray-v2-149','gray-v2-152','gray-v2-153','gray-v2-154','gray-v2-141','gray-v2-142','gray-v2-126','dec12-gray-032','gray-v2-155','gray-v2-156']);
const GRAY_MOTION_MS=3400,GRAY_REDUCED_MOTION_MS=420;
export const GRAY_V2_CINEMATIC_MS=grayResultDuration(GRAY_MOTION_MS,false);
export const GRAY_V2_CINEMATIC_REDUCED_MS=grayResultDuration(GRAY_REDUCED_MOTION_MS,true);
type EffectRoute={at:Point;icon:Icon;kind:'damage'|'summon'|'buff'|'draw'|'clock'|'exile';value?:string};
type ContractGrant={seat:PlayerId;icon:Icon;headline:string;detail?:string;target?:Point};
export type GrayV2Mark={mode:'outside'|'fate'|'jackpot'|'wager'|'bouquet'|'work'|'slots'|'treaty'|'hourglass'|'timeline'|'timelineCast'|'outsideReturn'|'workProgress';pips?:number;outcome?:number;order?:number[];symbols?:number[];seconds?:number;won?:boolean;head?:boolean;targets:Point[];grants?:ContractGrant[];stage?:number;power?:'ROAR'|'JESTER'|'IDLE'|'GIANTS';actualCount?:number;routes?:EffectRoute[];remaining?:number;received?:number;summary?:GrayResultLine[]};
const filenames=['heads','tails','clock','die','ticket','rose','portal','chest','fish','cat','sword','leaf','hourglass','wheel','treaty','bouquet'] as const;
type Icon=typeof filenames[number];
const assets=import.meta.glob('./gray-v2-*.webp',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const images:Partial<Record<Icon,HTMLImageElement>>={};
export const grayV2IconArt=(icon:Icon)=>assets["./gray-v2-"+icon+".webp"];
export function warmGrayV2Cinematic(){
 if(typeof Image==='undefined')return;
 for(const icon of filenames){const url=assets['./gray-v2-'+icon+'.webp'];if(!url||images[icon])continue;const img=new Image();img.decoding='async';img.src=url;images[icon]=img;}
}
function motionDuration(mark:GrayV2Mark|undefined,reduced:boolean){
 if(reduced)return GRAY_REDUCED_MOTION_MS;
 if(mark?.mode==='outsideReturn')return 1450;
 if(mark?.mode==='workProgress')return mark.remaining?1250:2200;
 return GRAY_MOTION_MS;
}
export function grayV2Duration(mark:GrayV2Mark|undefined,reduced:boolean){return grayResultDuration(motionDuration(mark,reduced),reduced,mark?.summary?.length??1);}
function collectRoutes(events:readonly GameEvent[],anchors:SpellAnchors,owner:PlayerId,cardId:string):EffectRoute[]{
 const routes:EffectRoute[]=[];
 const add=(at:Point|null|undefined,icon:Icon,kind:EffectRoute['kind'],value?:string)=>{if(at)routes.push({at,icon,kind,value});};
 for(const e of events){
  if(e.type==='DAMAGE_DEALT'&&e.sourceCardId===cardId)add(anchors.target(e.target),'sword','damage','−'+e.amount);
  else if(e.type==='MINION_SUMMONED'&&e.playerId===owner)add(anchors.slot?.(e.playerId,e.slotIndex)??anchors.target({kind:'MINION',instanceId:e.instanceId}),'portal','summon');
  else if(e.type==='MINION_BUFFED'&&e.playerId===owner)add(anchors.target({kind:'MINION',instanceId:e.targetInstanceId}),'leaf','buff',`+${e.attackDelta}/+${e.healthDelta}`);
  else if(e.type==='CARD_DRAWN'&&e.playerId===owner)add(anchors.draw?.(owner,e.instanceId)??anchors.hero(owner),'ticket','draw');
  else if(e.type==='CREATURE_PHASED_OUT'||(e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE'))add(anchors.target({kind:'MINION',instanceId:e.instanceId}),'portal','exile');
  else if(e.type==='GRAY_V2_OUTSIDE_FIELD_PHASED')add(anchors.field?.(e.instanceId)??anchors.board(e.playerId),'portal','exile');
  else if(e.type==='GRAVEYARD_UPDATED'&&e.removedCardIds?.length)add(anchors.graveyard?.(e.playerId),'portal','exile','×'+e.removedCardIds.length);
 }
 return routes;
}

function resultLines(mark:GrayV2Mark,events:readonly GameEvent[],owner:PlayerId,cardId:string):GrayResultLine[]{
 const draw=events.filter(e=>e.type==='CARD_DRAWN'&&e.playerId===owner).length;
 const summoned=events.filter(e=>e.type==='MINION_SUMMONED'&&e.playerId===owner).length;
 const buffed=events.filter(e=>e.type==='MINION_BUFFED'&&e.playerId===owner).length;
 const hits=events.filter((e):e is Extract<GameEvent,{type:'DAMAGE_DEALT'}>=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===cardId);
 const damage=hits.reduce((n,e)=>n+e.amount,0);
 const phased=events.filter(e=>e.type==='CREATURE_PHASED_OUT').length;
 const fields=events.filter(e=>e.type==='GRAY_V2_OUTSIDE_FIELD_PHASED').length;
 const exiled=events.filter(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE').length;
 const grave=events.reduce((n,e)=>n+(e.type==='GRAVEYARD_UPDATED'?e.removedCardIds?.length??0:0),0);
 const who=(side:PlayerId)=>side==='player'?['เรา','You']:['คู่แข่ง','Opponent'];
 const damageLine:GrayResultLine=[`สร้างความเสียหายรวม ${damage} (${hits.length} ครั้ง)`,`Damage: ${damage} total (${hits.length} hits)`];
 switch(mark.mode){
 case 'wager':return [[`เหรียญออก${mark.head?'หัว':'ก้อย'} · ทาย${mark.won?'ถูก':'ผิด'}`,`${mark.head?'Heads':'Tails'} · ${mark.won?'Won':'Lost'}`],[`เวลา ${mark.won?'+':'−'}${mark.seconds??0} วินาที`,`Time ${mark.won?'+':'−'}${mark.seconds??0}s`]];
 case 'fate':{
  const n=mark.pips??0,detail:GrayResultLine=mark.outcome===0?[`เพิ่มเวลา ${n*10} วินาที`,`Gain ${n*10}s`]:mark.outcome===1?[`จั่ว ${draw} ใบ · ลดค่าร่าย 2`,`Draw ${draw} cards · cost −2`]:mark.outcome===2?damageLine:mark.outcome===3?[`เรียก Epic ${summoned} ตัว`,`Summon ${summoned} Epics`]:[`เพิ่ม +${n}/+${n} ให้ ${buffed} ตัว`,`Buff ${buffed} creatures +${n}/+${n}`];
  return [[`ลูกเต๋าออก ${n}`,`Die rolled ${n}`],detail];
 }
 case 'jackpot':{
  const result=events.find(e=>e.type==='GRAY_V2_JACKPOT_RESOLVED');
  const counts=result?.type==='GRAY_V2_JACKPOT_RESOLVED'?result.results:undefined;
  return (mark.order??[]).map((id,i):GrayResultLine=>{
   const v=counts?.find(x=>x.result===id),n=v?.count;
   const th=['นำการ์ดออกจากสุสาน','เฟสครีเชอร์ออก 7 เทิร์น','ได้รับการ์ดสุ่ม','จั่วการ์ด','กระจายค่าร่าย','ทิ้งการ์ด','เพิ่มเวลา'][id-1];
   const en=['Exile grave cards','Phase creatures for 7 turns','Generate cards','Draw cards','Redistribute costs','Discard cards','Gain time'][id-1];
   const suffix=id===5&&v?` +${n}/−${v.decrease??0}`:id===7?' +77s':n!==undefined?` ×${n}`:'';
   return [`${i+1}. ${th}${suffix}`,`${i+1}. ${en}${suffix}`];
  });
 }
 case 'slots':{
  const symbols=mark.symbols??[],unique=new Set(symbols).size;
  if(unique===2)return [['ได้คู่', 'Pair'],damageLine];
  if(unique!==1)return [['ไม่ได้รางวัล','No reward']];
  return [symbols[0]===0?['แจ็กพอต · เวลา +60 วินาที','Jackpot · +60s']:symbols[0]===1?[`แจ็กพอต · จั่ว ${draw} ใบ`,`Jackpot · draw ${draw}`]:symbols[0]===2?[`แจ็กพอต · +1/+1 ให้ ${buffed} ตัว`,`Jackpot · buff ${buffed} creatures +1/+1`]:[`แจ็กพอต · ได้ Epic ${draw} ใบ`,`Jackpot · gain ${draw} Epics`]];
 }
 case 'outside':return [[`เฟสครีเชอร์ ${phased} ตัว · Field ${fields} ใบ`,`Phase ${phased} creatures · ${fields} Fields`],['ทยอยกลับตามค่าร่ายต่ำสุด','Return in ascending mana cost']];
 case 'outsideReturn':return [['การ์ดกลับจากนอกกระแสเวลา 1 ใบ','1 card returned from outside time']];
 case 'bouquet':{
   const outcomes=events.filter((e):e is Extract<GameEvent,{type:'GRAY_V2_BOUQUET_RESOLVED'}>=>e.type==='GRAY_V2_BOUQUET_RESOLVED');
   const hand=outcomes.reduce((n,e)=>n+e.handRemoved,0),board=outcomes.length?outcomes.reduce((n,e)=>n+e.boardRemoved,0):exiled,graves=outcomes.length?outcomes.reduce((n,e)=>n+e.graveRemoved,0):grave;
   return [[`สนาม ${board} ตัว · สุสาน ${graves} ใบ · มือชั่วคราว ${hand} ใบ`,`Exile: ${board} board · ${graves} grave · ${hand} temporary hand`],...(['player','ai'] as const).map((side):GrayResultLine=>{
    const count=outcomes.length?(outcomes.find(e=>e.playerId===side)?.boardRemoved??0):events.filter(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE'&&e.ownerId===side).length;const [th,en]=who(side);return [`${th} ได้เวลา +${count*30} วินาที`,`${en}: +${count*30}s`];}),...(hand?[[`การ์ดจากมือกลับภายใน 3 เทิร์นเจ้าของ`,`Held hand cards return within 3 owner turns`] as const]:[]),...(buffed?[[`เจ้าสาวได้รับบัฟ (${buffed} ครั้ง)`,`Bride buffed (${buffed} times)`] as const]:[])];
 }
 case 'work':return [[`เข้า AFK ${mark.remaining??0} เทิร์นของเรา`,`AFK for ${mark.remaining??0} own turns`],['ครบกำหนดรับ Common / Rare / Epic อย่างละ 2','Receive two of each Common / Rare / Epic on completion']];
 case 'workProgress':return mark.remaining?[[`เหลืออีก ${mark.remaining} เทิร์น`,`${mark.remaining} turns remaining`]]:[[`เสร็จงาน · รับการ์ด ${mark.received??0} ใบ`,`Job complete · received ${mark.received??0} cards`]];
 case 'timelineCast':return [['แท่นกำหนดเส้นเวลา','Sacred Timeline Altar']];
 case 'timeline':{
  const n=mark.actualCount??0,stage=mark.stage??0;
  const detail:GrayResultLine=mark.power==='ROAR'?[`เพิ่ม +${stage+2}/+${stage+2} ถาวรให้ ${n} ตัว`,`Permanently buff ${n} creatures +${stage+2}/+${stage+2}`]:mark.power==='JESTER'?[`ได้รับ ${n} ใบ · ค่าร่ายเหลือ 1`,`Receive ${n} cards · cost 1`]:mark.power==='IDLE'?[`AI เล่นแทน 1 เทิร์น · รับ ${n} ใบ`,`AI plays one turn · gain ${n} cards`]:[`เฟส ${phased} ตัว · เรียกยักษ์ ${n} ตัว`,`Phase ${phased} · summon ${n} giants`];
  return [[`ถึงเวลา ${['11:15','7:30','3:45','0:45'][stage]}`,`Threshold ${['11:15','7:30','3:45','0:45'][stage]}`],detail];
 }
 case 'hourglass':case 'treaty':return (mark.grants??[]).flatMap(g=>{
  const [th,en]=who(g.seat);
  if(mark.mode==='hourglass'){
   const ownReset=events.find(e=>e.type==='HERO_HP_RESET'&&e.playerId===g.seat);
   const life=g.icon==='rose';
   return [[`${th}: ${life?'HP → 40 · จ่ายเวลาครึ่งหนึ่ง':'เวลา → 15:00 · HP เหลือ '+(ownReset?.type==='HERO_HP_RESET'?ownReset.hp:'ครึ่งหนึ่ง')}`,`${en}: ${life?'HP → 40 · pay half time':'Time → 15:00 · HP → '+(ownReset?.type==='HERO_HP_RESET'?ownReset.hp:'half')}`] as const,[`รับจากอีกฝ่าย: ${g.detail??''}`,`Incoming: ${g.detail??''}`] as const];
  }
  return [[`${th}: ${g.headline}${g.detail?' · '+g.detail:''}`,`${en}: ${g.headline}${g.detail?' · '+g.detail:''}`] as const];
 });
 }
}

export function planGrayV2Cinematic(cast:Extract<GameEvent,{type:'SPELL_CAST'}>,anchors:SpellAnchors,batch:readonly GameEvent[]):SpellCue[] {
 const {cardId,playerId}=cast;if(!GRAY_V2_CINEMATIC_IDS.has(cardId))return [];
 // Secret commitments resolve in separate action batches. Never plan their result from a cast.
 if(cardId==='dec12-gray-032'||cardId==='gray-v2-156')return [];
 const own=anchors.board(playerId),enemy=anchors.board(playerId==='player'?'ai':'player');
 const at=own&&enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own??enemy??anchors.hero(playerId);if(!at)return [];
 const start=batch.findIndex(e=>e.id===cast.id),section=start<0?batch:batch.slice(start+1);
 const end=section.findIndex(e=>e.type==='SPELL_CAST');const resolved=end>=0?section.slice(0,end):section;
 const routes=collectRoutes(resolved,anchors,playerId,cardId);
 const targets=routes.filter(v=>v.kind==='exile'||v.kind==='damage').map(v=>v.at);
 let mark:GrayV2Mark|undefined;
 if(cardId==='gray-v2-154'){const e=resolved.find(x=>x.type==='GRAY_V2_WAGER_ROLLED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_WAGER_ROLLED')mark={mode:'wager',head:e.result==='HEADS',won:e.result===e.guess,seconds:e.seconds,targets};}
 else if(cardId==='gray-v2-152'){const e=resolved.find(x=>x.type==='GRAY_V2_FATE_ROLLED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_FATE_ROLLED')mark={mode:'fate',pips:e.pips,outcome:e.outcome,targets};}
 else if(cardId==='gray-v2-153'){const e=resolved.find(x=>x.type==='GRAY_V2_JACKPOT_RESOLVED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_JACKPOT_RESOLVED')mark={mode:'jackpot',order:e.order,targets};}
 else if(cardId==='gray-v2-126'){const e=resolved.find(x=>x.type==='GRAY_V2_SLOTS_ROLLED'&&x.playerId===playerId);if(e?.type==='GRAY_V2_SLOTS_ROLLED')mark={mode:'slots',symbols:e.symbols,targets};}
 else mark={mode:cardId==='gray-v2-155'?'timelineCast':cardId==='gray-v2-149'?'outside':cardId==='gray-v2-141'?'bouquet':'work',targets};
 if(!mark)return [];
 mark.routes=routes;
 if(mark.mode==='wager'||(mark.mode==='fate'&&mark.outcome===0)){
  const p=anchors.hero(playerId);if(p)routes.push({at:p,icon:'clock',kind:'clock'});
 }
 if(mark.mode==='work'){
   const progress=resolved.find(e=>e.type==='GRAY_V2_BRIDE_WORK_PROGRESS'&&e.initial);
   if(progress?.type==='GRAY_V2_BRIDE_WORK_PROGRESS')mark.remaining=progress.remaining;
 }
 mark.summary=resultLines(mark,resolved,playerId,cardId);
 return [{kind:'ritual',cinematic:'grayV2',grayV2Mark:mark,at,width:Math.max(own?.width??0,enemy?.width??0,300),cardId,delay:0,glow:'#96baff',accent:'#e4bc7a',core:'#ecf5ff',motif:'time',signature:'invoke',scale:1.25,seed:154}];
}
/** Result-only cinematic for sealed contract ballots and individual timeline thresholds. */
export function planGrayV2ResolvedCinematic(event:GameEvent,anchors:SpellAnchors,batch:readonly GameEvent[]):SpellCue[] {
 if(event.type!=='GRAY_V2_CONTRACT_RESOLVED'&&event.type!=='GRAY_V2_TIMELINE_TRIGGER'&&event.type!=='GRAY_V2_OUTSIDE_RETURNED'&&event.type!=='GRAY_V2_BRIDE_WORK_PROGRESS')return [];
 if(event.type==='GRAY_V2_BRIDE_WORK_PROGRESS'&&event.initial)return [];
 const playerId=event.playerId,enemyId=playerId==='player'?'ai':'player',own=anchors.board(playerId),enemy=anchors.board(enemyId);
 const at=own&&enemy?{x:(own.x+enemy.x)/2,y:(own.y+enemy.y)/2}:own??enemy??anchors.hero(playerId);if(!at)return [];
 const heroAt=(side:PlayerId)=>anchors.hero(side)??anchors.board(side)??undefined;
 let mark:GrayV2Mark;
 let resultEvents=batch;
 let cardId='gray-v2-155';
 if(event.type==='GRAY_V2_OUTSIDE_RETURNED'){
   cardId='gray-v2-149';const target=anchors.target({kind:'MINION',instanceId:event.instanceId})??anchors.field?.(event.instanceId)??own;
   mark={mode:'outsideReturn',targets:target?[target]:[],routes:target?[{at:target,icon:'portal',kind:'summon'}]:[]};
 }else if(event.type==='GRAY_V2_BRIDE_WORK_PROGRESS'){
   cardId='gray-v2-142';const target=anchors.draw?.(playerId)??heroAt(playerId);
   mark={mode:'workProgress',remaining:event.remaining,received:event.received,targets:target?[target]:[],routes:target?Array.from({length:event.received},()=>({at:target,icon:'ticket',kind:'draw'} as const)):[]};
 }else if(event.type==='GRAY_V2_CONTRACT_RESOLVED'){
   cardId=event.cardId;
   const heal=(side:PlayerId)=>batch.reduce((n,e)=>n+(e.type==='HEALING_DONE'&&e.sourceCardId===cardId&&e.target.kind==='HERO'&&e.target.playerId===side?e.amount:0),0);
   const armor=(side:PlayerId)=>batch.reduce((n,e)=>n+(e.type==='ARMOR_GAINED'&&e.target.kind==='HERO'&&e.target.playerId===side?e.amount:0),0);
   if(cardId==='dec12-gray-032'){
     const choice=event.choices[0];
     const grants:ContractGrant[]=choice==='gray-treaty-self-clock'?[{seat:playerId,icon:'clock',headline:'+5:00'},{seat:enemyId,icon:'rose',headline:'+'+heal(enemyId)+' HP'}]:choice==='gray-treaty-enemy-clock'?[{seat:playerId,icon:armor(playerId)>0?'chest':'rose',headline:armor(playerId)>0?'+'+armor(playerId)+' ARMOR':'+'+heal(playerId)+' HP'},{seat:enemyId,icon:'clock',headline:'+5:00'}]:[{seat:playerId,icon:'ticket',headline:'CHRONOS',detail:'TO HAND'}];
     mark={mode:'treaty',grants:grants.map(g=>({...g,target:heroAt(g.seat)})),targets:[]};
   }else if(cardId==='gray-v2-156') {
     const grants=([playerId,enemyId] as PlayerId[]).map((seat,i):ContractGrant=>{
       const life=event.choices[i]==='gray-hourglass-life';
       const incoming=event.choices[1-i]==='gray-hourglass-life'?'+6:00':'+'+heal(seat)+' HP';
       return {seat,icon:life?'rose':'clock',headline:life?'HP → 40':'TIME → 15:00',detail:incoming,target:heroAt(seat)};
     });
     mark={mode:'hourglass',grants,targets:[]};
   }else return [];
 }else{
   const idx=batch.findIndex(e=>e.id===event.id),rest=idx<0?[]:batch.slice(idx+1),end=rest.findIndex(e=>e.type==='GRAY_V2_TIMELINE_TRIGGER');
   const section=end<0?rest:rest.slice(0,end);
   resultEvents=section;
   const targets:Point[]=[];
   for(const e of section){
      if(e.type==='MINION_BUFFED'&&e.playerId===playerId&&event.power==='ROAR'){const p=anchors.target({kind:'MINION',instanceId:e.targetInstanceId});if(p)targets.push(p);}
      if(e.type==='MINION_SUMMONED'&&e.playerId===playerId&&event.power==='GIANTS'){const p=anchors.slot?.(e.playerId,e.slotIndex)??anchors.target({kind:'MINION',instanceId:e.instanceId});if(p)targets.push(p);}
   }
   const actualCount=section.filter(e=>event.power==='ROAR'?e.type==='MINION_BUFFED'&&e.playerId===playerId:event.power==='GIANTS'?e.type==='MINION_SUMMONED'&&e.playerId===playerId:e.type==='CARD_DRAWN'&&e.playerId===playerId).length;
   mark={mode:'timeline',power:event.power,stage:event.stage,actualCount,targets,routes:collectRoutes(section,anchors,playerId,cardId)};
 }
 mark.summary=resultLines(mark,resultEvents,playerId,cardId);
 return [{kind:'ritual',cinematic:'grayV2',grayV2Mark:mark,at,width:Math.max(own?.width??0,enemy?.width??0,300),cardId,delay:0,glow:'#96baff',accent:'#e4bc7a',core:'#ecf5ff',motif:'time',signature:'invoke',scale:1.25,seed:156}];
}
const TAU=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>1-(1-clamp(n))**3;
export function drawGrayV2Sprite(ctx:CanvasRenderingContext2D,key:Icon,x:number,y:number,r:number,rotation=0,scaleX=1,alpha=1){
 const img=images[key];ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(Math.max(.025,Math.abs(scaleX)),1);ctx.globalAlpha*=alpha;
 ctx.shadowColor='#a2cbff';ctx.shadowBlur=r*.14;
 if(img?.complete&&img.naturalWidth)ctx.drawImage(img,-r,-r,r*2,r*2);
 else {ctx.strokeStyle='#dcecff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,r*.62,0,TAU);ctx.stroke();}
 ctx.restore();
}
const icon=drawGrayV2Sprite;
function ring(ctx:CanvasRenderingContext2D,r:number,s:number,rot:number){
 ctx.save();ctx.rotate(rot);ctx.strokeStyle='#e9c58b';ctx.lineWidth=Math.max(1,r*.012);ctx.globalAlpha*=s;
 for(let i=0;i<48;i++){const a=i/48*TAU,inner=r*(i%4===0?.87:.95);ctx.beginPath();ctx.moveTo(Math.cos(a)*inner,Math.sin(a)*inner);ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);ctx.stroke();}
 ctx.strokeStyle='#9cc6ff';ctx.beginPath();ctx.arc(0,0,r*1.05,0,TAU);ctx.stroke();ctx.restore();
}
function label(ctx:CanvasRenderingContext2D,text:string,y:number,r:number,color='#edf5ff'){
 ctx.save();ctx.font=`bold ${Math.max(15,Math.round(r*.14))}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#020617';ctx.shadowBlur=7;ctx.fillStyle=color;ctx.fillText(text,0,y);ctx.restore();
}
function sendArc(ctx:CanvasRenderingContext2D,key:Icon,from:Point,dest:Point,r:number,p:number,fade:number,seed:number,compact=false){
 if(p<=0||p>=1)return;
 const dx=dest.x-from.x,dy=dest.y-from.y,dist=Math.hypot(dx,dy),bend=Math.min(dist*.34,r*.82)*(seed%2?1:-1);
 const point=magicCurve(from,dest,bend),a=softStep(p);
 magicRibbon(ctx,point,Math.max(0,a-.34),a,Math.max(3,r*.048),fade*Math.sin(Math.PI*p),seed%4===0?'#f0c788':'#9bbdff',compact?15:25);
 const head=point(a),size=r*.18*(.55+.70*Math.sin(Math.PI*p));
 icon(ctx,key,head.x,head.y,size,Math.atan2(dy,dx)+.1*Math.sin(p*7),1,Math.sin(Math.PI*p));
 if(p>.67)magicArrival(ctx,dest,r*.32,(p-.67)/.33,fade,seed%4===0?'#eac286':'#a4c9ff',compact);
}
function drawRoutes(ctx:CanvasRenderingContext2D,routes:readonly EffectRoute[],x:number,y:number,r:number,t:number,fade:number,compact:boolean,start=.47,end=.95){
 for(let i=0;i<routes.length&&i<(compact?12:25);i++){
   const route=routes[i],at={x:route.at.x-x,y:route.at.y-y},center={x:0,y:0};
   const begin=start+Math.min(.15,i*.014),p=clamp((t-begin)/Math.max(.15,end-begin));
   sendArc(ctx,route.icon,route.kind==='exile'?at:center,route.kind==='exile'?center:at,r,p,fade,i,compact);
   if(route.kind!=='exile'&&p>.54){const q=clamp((p-.54)/.46);magicArrival(ctx,at,r*.36,q,fade,route.kind==='damage'?'#e29d9c':route.kind==='buff'?'#a4dba9':'#a8cfff',compact);
    if(route.value){ctx.save();ctx.globalAlpha*=Math.sin(Math.PI*q);labelAt(ctx,route.value,at.x,at.y-r*.22*q,r*.78,route.kind==='damage'?'#ffb7a9':'#bcf9ce');ctx.restore();}
   }
 }
}
function labelAt(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,r:number,color?:string){ctx.save();ctx.translate(x,0);label(ctx,text,y,r,color);ctx.restore();}
const fateIcons:Icon[]=['clock','ticket','sword','chest','leaf'];
const jackpotIcons:Icon[]=['portal','clock','chest','ticket','die','sword','heads'];
const slotIcons:Icon[]=['clock','ticket','fish','cat'];
const fateLabels=['TIME','DRAW','DAMAGE','SUMMON','BUFF'];
const jackpotLabels=['EXILE','PHASE','GENERATE','DRAW','COST ±7','DISCARD','+77s'];
export function drawGrayV2Cinematic(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,compact:boolean,reduced:boolean){
 const mark=cue.grayV2Mark;if(!mark)return;warmGrayV2Cinematic();
 const motion=motionDuration(mark,reduced),t=elapsed/motion;if(t<0)return;
 if(t>=1){drawGrayResult(ctx,mark.summary,elapsed,motion,reduced);return;}
 const vw=ctx.canvas?.clientWidth||ctx.canvas?.width||960,vh=ctx.canvas?.clientHeight||ctx.canvas?.height||540;
 const r=Math.min(vh*.405,vw*.365,Math.max(138,(cue.width??390)*.47));
 const x=Math.max(r*1.2,Math.min(vw-r*1.2,cue.at.x)),y=Math.max(r*1.2,Math.min(vh-r*1.2,cue.at.y));
 const fade=Math.min(1,t*7,(1-t)*6),reveal=reduced?1:softStep((t-.10)/.55);
 ctx.save();ctx.translate(x,y);ctx.globalAlpha=fade;
 const shade=ctx.createRadialGradient(0,0,r*.12,0,0,r*1.8);shade.addColorStop(0,'#14203bdc');shade.addColorStop(.45,'#111c3ab8');shade.addColorStop(1,'#111c3a00');
 ctx.fillStyle=shade;ctx.fillRect(-r*1.8,-r*1.8,r*3.6,r*3.6);
 const scene:Partial<Record<GrayV2Mark['mode'],string>>={outside:'phase',jackpot:'jackpot',wager:'wager',bouquet:'bouquet',work:'afk',treaty:'treaty',hourglass:'hourglass',timeline:'timeline',timelineCast:'timeline'};
 const layer=scene[mark.mode];
 const grok=!!layer&&drawGrokPrimary(ctx,layer,{x:0,y:0},Math.min(vw*.97,r*3.4),elapsed,mark.mode==='wager'?motion*.55:motion,reduced,mark);

 if(!grok&&!reduced){
   ctx.save();ctx.globalCompositeOperation='lighter';
   for(let j=0;j<3;j++){const u=(t*1.7+j/3)%1,rad=r*(.2+1.6*u);ctx.globalAlpha=fade*.23*(1-u);ctx.strokeStyle=j===1?'#ffd597':'#9dd8ff';ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=12;ctx.lineWidth=2.2*(1-u)+.6;ctx.beginPath();ctx.ellipse(0,0,rad,rad*.72,0,0,TAU);ctx.stroke();}
   for(let i=0;i<(compact?32:62);i++){const a=i*2.39996+t*2.1,life=(i*.137+t*.7)%1,d=r*(.21+1.36*life);ctx.globalAlpha=fade*(1-life)*.55;ctx.fillStyle=i%4===0?'#ffe1ad':'#a6cdff';ctx.shadowBlur=5;ctx.beginPath();ctx.arc(Math.cos(a)*d,Math.sin(a)*d*.82,1+2.2*(1-life),0,TAU);ctx.fill();}
   ctx.restore();
 }
 if(!grok&&!reduced&&mark.mode!=='outsideReturn'&&mark.mode!=='workProgress'){ctx.save();temporalVortex(ctx,r*1.06,t,fade*.52,compact,mark.mode==='outside'||mark.mode==='bouquet');ctx.restore();}
 if(!grok&&mark.mode!=='slots'&&mark.mode!=='bouquet'){ring(ctx,r*1.05,fade,reduced?0:t*1.6);ring(ctx,r*.89,fade*.65,reduced?0:-t*2);}
 if(!grok&&mark.mode==='outside'&&!reduced){
   ctx.save();ctx.globalCompositeOperation='lighter';
   const lens=ctx.createRadialGradient(0,0,r*.05,0,0,r*.92);lens.addColorStop(0,'#01020d');lens.addColorStop(.54,'#0b123cdd');lens.addColorStop(.66,'#4664bb88');lens.addColorStop(.82,'#99ceff66');lens.addColorStop(1,'#aac8ff00');
   ctx.globalAlpha=fade*.82;ctx.fillStyle=lens;ctx.fillRect(-r,-r,r*2,r*2);
   temporalVortex(ctx,r*1.06,t,fade,compact,true);ctx.restore();
 }
 if(!grok&&mark.mode==='bouquet'){
   ctx.save();for(let i=0;i<(compact?12:24);i++){const u=(i*.071+t*.87)%1,a=i*2.39996+t*3.2,rad=r*(.24+1.2*u);ctx.save();ctx.globalAlpha=fade*Math.sin(Math.PI*u)*.65;ctx.translate(Math.cos(a)*rad,Math.sin(a)*rad*.9);ctx.rotate(a+t*2);ctx.fillStyle=i%3===0?'#d8c7ff':'#e9f6ff';ctx.beginPath();ctx.ellipse(0,0,r*.035*(1-u)+1,r*.07*(1-u)+2,.4,0,TAU);ctx.fill();ctx.restore();}
   ctx.restore();
 }
 const appear=.20+.80*softStep(t*4.8);
 if(mark.mode==='wager'){
   const flight=reduced?1:softStep(grok?(t-.55)/.21:(t-.12)/.53),angle=reduced?0:(1-flight)*TAU*4.5,head=Math.cos(angle)>=0?mark.head:!mark.head;
   const jump=Math.sin(Math.PI*flight)*r*.54,coinY=-jump+r*.035*Math.sin(flight*TAU);
   if(!reduced){
    const path=(u:number)=>({x:Math.sin(u*TAU*1.25)*r*.12,y:-Math.sin(Math.PI*u)*r*.54});
    magicRibbon(ctx,path,Math.max(0,flight-.45),flight,r*.048,fade*.85,'#f1ce90');
   }
   if(!grok||t>=.55)icon(ctx,head?'heads':'tails',0,coinY,r*.78*appear,.16*Math.sin(angle),Math.cos(angle));
   if(t>(grok?.76:.61)||reduced){magicArrival(ctx,{x:0,y:0},r*.83,clamp((t-.61)/.32),fade,mark.won?'#a8dfbe':'#e1a0a0',compact);label(ctx,mark.head?'HEADS':'TAILS',r*.81,r);label(ctx,(mark.won?'+':'−')+mark.seconds+'s',r*1.03,r,mark.won?'#a9f6cd':'#ffb2ad');}
 }else if(mark.mode==='fate'){
   const target=mark.outcome??0,rot=-Math.PI/2-target*TAU/5+(1-reveal)*TAU*2.5;
   icon(ctx,'wheel',0,0,r*1.08*appear,rot+Math.PI/2);
   // The authored wheel already contains exactly five labelled sectors. Only
   // use separate symbols when that art is unavailable. A fixed gold pointer
   // identifies the authoritative winning sector at the twelve-o'clock position.
   if(!images.wheel?.complete||!images.wheel.naturalWidth)for(let i=0;i<5;i++){const a=rot+i*TAU/5;icon(ctx,fateIcons[i],Math.cos(a)*r*.59,Math.sin(a)*r*.59,r*(i===target&&reveal>.9?.24:.19),0,1,i===target||reveal<.9?1:.48);}
   ctx.save();ctx.globalAlpha=fade;const top=-r*1.08*appear;
   ctx.shadowColor='#f5c973';ctx.shadowBlur=12;ctx.fillStyle='#ffe29d';ctx.strokeStyle='#926223';ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(0,top+r*.12);ctx.lineTo(-r*.075,top-r*.055);ctx.lineTo(r*.075,top-r*.055);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
   if(reveal>.96){ctx.save();ctx.globalAlpha=fade*.88;ctx.strokeStyle='#ffd57b';ctx.lineWidth=Math.max(2,r*.018);ctx.shadowColor='#ffdb8c';ctx.shadowBlur=15;ctx.beginPath();ctx.arc(0,0,r*1.025*appear,-Math.PI/2-TAU/10,-Math.PI/2+TAU/10);ctx.stroke();ctx.restore();}
   const dieProgress=reduced?1:softStep((t-.35)/.30);
   if(dieProgress<.99)icon(ctx,'die',0,-Math.sin(Math.PI*dieProgress)*r*.40,r*.32*appear,(1-dieProgress)*TAU*2,Math.cos(dieProgress*TAU*2));
   else{
     const d=r*.24;ctx.save();ctx.shadowColor='#b6e3ff';ctx.shadowBlur=14;const fill=ctx.createLinearGradient(-d,-d,d,d);fill.addColorStop(0,'#f1f7ff');fill.addColorStop(.48,'#91afc4');fill.addColorStop(1,'#304865');
     ctx.fillStyle=fill;ctx.strokeStyle='#ffe0a6';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(-d,-d,d*2,d*2,d*.22);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
     const patterns:Record<number,number[][]>={1:[[0,0]],2:[[-1,-1],[1,1]],3:[[-1,-1],[0,0],[1,1]],4:[[-1,-1],[1,-1],[-1,1],[1,1]],5:[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],6:[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]};
     ctx.fillStyle='#112138';for(const [a,b] of patterns[mark.pips??1]){ctx.beginPath();ctx.arc(a*d*.56,b*d*.56,d*.14,0,TAU);ctx.fill();}ctx.restore();
     if(!reduced)magicArrival(ctx,{x:0,y:-r*.58},r*.30,clamp((t-.56)/.35),fade,'#f4d59c',compact);
     label(ctx,fateLabels[target]+' ×'+(mark.pips??0),r*1.08,r);
   }
 }else if(mark.mode==='jackpot'){
   const order=mark.order??[],counter=reduced?order.length:clamp((t-.15)/.67)*order.length,index=Math.min(order.length-1,Math.floor(counter));
   if(!grok)icon(ctx,'hourglass',0,0,r*.55*appear,Math.sin(t*TAU)*.10);
   for(let i=0;i<order.length;i++){
     const a=i*TAU/order.length-Math.PI/2+(1-softStep(t/.27))*TAU,px=Math.cos(a)*r*.88,py=Math.sin(a)*r*.88;
     const active=i===index,done=i<index||counter>=order.length,local=clamp(counter-i);
     if(!reduced&&active)magicArrival(ctx,{x:px,y:py},r*.35,local,fade,'#e9c68d',compact);
     icon(ctx,jackpotIcons[(order[i]??1)-1],px,py,r*(active?.30:.22),Math.sin(t*4+i)*.07,1,done||active?1:.34);
     if(done)labelAt(ctx,String(i+1),px,py+r*.25,r*.6,'#eac98c');
   }
   label(ctx,(Math.min(order.length,index+1))+' / 7',r*.42,r);
   if(index>=0)label(ctx,jackpotLabels[order[index]-1],r*1.13,r*.85);
 }else if(mark.mode==='slots'){
   ctx.save();ctx.shadowColor='#aecfff';ctx.shadowBlur=12;ctx.strokeStyle='#d8bb83';ctx.fillStyle='#14213adb';ctx.lineWidth=2;
   ctx.beginPath();ctx.roundRect(-r*1.01,-r*.43,r*2.02,r*.86,r*.10);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
   ctx.strokeStyle='#e4c894';
   for(const sep of [-r*.33,r*.33]){ctx.beginPath();ctx.moveTo(sep,-r*.42);ctx.lineTo(sep,r*.42);ctx.stroke();}
   ctx.restore();
   for(let i=0;i<3;i++){const settled=reveal>0.72+i*.11,index=settled?(mark.symbols?.[i]??0):Math.floor(t*30+i*3)%4;
     icon(ctx,slotIcons[index],(i-1)*r*.66,settled?0:Math.sin(t*32+i)*r*.08,r*.30,0,1);}
   if(reveal>.97){const n=new Set(mark.symbols).size;label(ctx,n===1?'JACKPOT':n===2?'PAIR':'NO MATCH',r*.82,r);}
 }else if(mark.mode==='treaty'||mark.mode==='hourglass'){
   // A pair of distinct sealed sigils blooms from the middle and sends real benefits to each hero.
   const grants=mark.grants??[],separation=grants.length===1?0:r*.61;
   if(!grok&&mark.mode==='hourglass'){icon(ctx,'hourglass',0,-r*.12,r*.87*appear,reduced?0:Math.sin(t*TAU)*.14,1,.68);
     if(!reduced)for(let i=0;i<(compact?8:16);i++){const u=(t*1.6+i*.13)%1,px=Math.sin(i*2.4+u*3)*r*.08*(1-u);ctx.save();ctx.globalAlpha=fade*Math.sin(Math.PI*u)*.85;ctx.fillStyle='#daeeff';ctx.beginPath();ctx.arc(px,-r*.51+u*r*.77,1.1+i%3*.55,0,TAU);ctx.fill();ctx.restore();}
   }else if(!grok)icon(ctx,'treaty',0,-r*.13,r*.99*appear,Math.sin(t*6)*.035,Math.min(1,appear*1.3),.77);
   label(ctx,mark.mode==='hourglass'?'COSMIC HOURGLASS':'CHRONOS TREATY',-r*1.12,r*.76,'#ffe0a6');
   for(let i=0;i<grants.length;i++){
     const g=grants[i],sideX=(i===0?-1:1)*separation*(reduced?1:ease(t*3)),sy=r*.04;
     ctx.save();ctx.globalAlpha*=.55+.45*reveal;ctx.translate(sideX,sy);ring(ctx,r*.38,fade,reduced?0:(i?1:-1)*t*5);ctx.restore();
     icon(ctx,reveal<.36?'ticket':g.icon,sideX,sy,r*.36*appear,reduced?0:(1-reveal)*Math.sin(t*8+i)*.24,1,1);
     labelAt(ctx,g.seat==='player'?'YOU':'OPPONENT',sideX,sy-r*.52,r*.8,'#b3daff');
     if(reveal>.4){labelAt(ctx,g.headline,sideX,sy+r*.50,r*.82,'#ecf4ff');if(g.detail)labelAt(ctx,g.detail,sideX,sy+r*.70,r*.75,'#a9f6cd');}
     if(!reduced&&g.target&&t>.43){const p=clamp((t-.43)/.45);sendArc(ctx,g.icon,{x:sideX,y:sy},{x:g.target.x-x,y:g.target.y-y},r,p,fade,i,compact);}
   }
 }else if(mark.mode==='timeline'||mark.mode==='timelineCast'){
   const iconKey:Icon=mark.power==='ROAR'?'sword':mark.power==='JESTER'?'die':mark.power==='GIANTS'?'portal':'clock';
   const name=mark.power==='ROAR'?'TIME DRAGON ROAR':mark.power==='JESTER'?'TIMELINE JESTERS':mark.power==='GIANTS'?'UNSTABLE TIMELINE':'IDLE TIME';
   const stage=mark.stage??0,count=mark.actualCount??0,threshold=['11:15','7:30','3:45','0:45'][stage]??'';
   for(let j=0;j<4;j++){
     const a=-Math.PI/2+j*TAU/4+(reduced?0:(1-ease(reveal))*TAU*1.2),active=j===stage&&mark.mode==='timeline';
     icon(ctx,'clock',Math.cos(a)*r*.8,Math.sin(a)*r*.8,r*(active?.25:.14),0,1,active?1:.45);
   }
   if(!grok||mark.mode==='timeline')icon(ctx,mark.mode==='timelineCast'?'hourglass':iconKey,0,0,r*.65*appear,reduced?0:(1-ease(reveal))*TAU*.9);
   if(reveal>.4){
      label(ctx,mark.mode==='timelineCast'?'SACRED TIMELINE':threshold,-r*1.16,r,'#ffe0a6');
      label(ctx,mark.mode==='timelineCast'?'ALTAR':name,r*.94,r*.9,'#a9f6cd');
      if(mark.mode==='timeline')label(ctx,mark.power==='ROAR'?`+${stage+2}/+${stage+2} ×${count}`:mark.power==='GIANTS'?`SUMMON ×${count}`:mark.power==='IDLE'?`AFK · +${count} CARDS`:`+${count} CARDS`,r*1.13,r*.8);
   }
 }else if(mark.mode==='outsideReturn'){
   const target=mark.targets[0];if(target){const p={x:target.x-x,y:target.y-y};icon(ctx,'portal',p.x,p.y,r*.43*appear,(1-t)*TAU*.90,1,fade);magicArrival(ctx,p,r*.64,t,fade,'#a6caff',compact);labelAt(ctx,'RETURN',p.x,p.y+r*.36,r*.68);}
 }else if(mark.mode==='work'||mark.mode==='workProgress'){
   const bars=Math.max(1,mark.remaining??3),complete=mark.mode==='workProgress'&&mark.remaining===0;
   if(!grok)icon(ctx,'hourglass',0,0,r*.76*appear,.1*Math.sin(t*5));
   for(let i=0;i<Math.min(3,bars);i++){const a=-Math.PI*.85+i*Math.PI*.35;icon(ctx,'clock',Math.cos(a)*r*.79,Math.sin(a)*r*.70,r*.20,Math.sin(t*4+i)*.1,1,.88);}
   if(complete){for(let i=0;i<(mark.received??0);i++){const a=-.95+i*.95,dist=r*(.55+.17*Math.sin(t*Math.PI));icon(ctx,'ticket',Math.sin(a)*dist,r*.03-Math.cos(a)*dist,r*.34*appear,a*.28);}
     label(ctx,'REWARD ×'+(mark.received??0),r*.98,r,'#b9eddb');}
   else{label(ctx,'AFK',r*.78,r*1.05);if(mark.remaining!==undefined)label(ctx,mark.remaining+' TURNS LEFT',r*1.02,r*.78);}
 }else if(mark.mode==='outside'||mark.mode==='bouquet'){
   const bouquet=mark.mode==='bouquet',key=bouquet?'bouquet':'portal';
   if(!grok)icon(ctx,key,0,0,r*(bouquet?.88:.92)*appear,bouquet?.15*Math.sin(t*5):t*TAU*.58);
   if(!grok&&bouquet&&!reduced){for(let i=0;i<(compact?9:17);i++){const p=(t*.82+i*.091)%1,a=i*2.39996+p*1.1,dist=r*(.30+1.20*p);icon(ctx,'rose',Math.cos(a)*dist,Math.sin(a)*dist*.75,r*.09*(1-p*.5),a+p*2,1,Math.sin(Math.PI*p)*fade*.65);}}
   if(bouquet)label(ctx,'CHAOS BOUQUET',r*1.05,r*.88);
   else label(ctx,'OUTSIDE TIME',r*1.03,r);
 }
 if(!reduced&&mark.routes?.length&&mark.mode!=='outsideReturn'){
   const start=mark.mode==='outside'||mark.mode==='bouquet'?.18:mark.mode==='jackpot'?.39:.49;
   drawRoutes(ctx,mark.routes,x,y,r,t,fade,compact,start,.91);
 }
 ctx.restore();
 drawGrayResult(ctx,mark.summary,elapsed,motion,reduced);
}
