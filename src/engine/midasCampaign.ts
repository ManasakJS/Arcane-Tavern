import { findCardDef, getCardDef, getAllCards } from './cardRegistry';
import { addCardToGraveyard, allocInstanceId, applyDamage, buffCreature, drawCards, emitManaUpdated, exileCreature, findMinionOnBoard, gainArmor, gainResource, healTarget, placeAltar, placeMinionInSlot, resolveDeaths, syncActiveClockPlayer, resolveEffects, spendSupplementalResource } from './effects';
import { getBoardMinions, getFreeBoardSlots, getEffectiveCreatureStats } from './positioning';
import { nextInt, shuffleWithRng } from './rng';
import { recordPermanentExile } from './grayTimeline';
import { gainedMidasLetter } from './midas';
import { manaCapFor, instanceManaCost, withInstanceManaCost } from './mana';
import type { GameEvent } from './events';
import type { CardDefinition, CardInstance, GameState, MinionInstance, PlayerId, PlayerState, TargetRef, PendingBoardKeepChoice } from './types';
import { clampMidasRebel, MIDAS_CASTLE_ID, MIDAS_KING_ID, MIDAS_SMALL_GOLD_ID, MIDAS_LARGE_GOLD_ID, MIDAS_GOLD_CRATE_ID, MIDAS_GOLD_MELT_VALUES, MIDAS_QUEEN_ID, midasRebelEffects, midasCurrentCost, hasMidasMine, isMidasWorker } from './midasCampaignRules';
const id=(n:number)=>'midas-campaign-'+String(n).padStart(3,'0');
const aux=(n:number)=>'midas-campaign-aux-'+n;
const MINE_INNER=id(28), KNIGHT='glo-yel-007', EXCALIBUR='dec13-midas-037';
const CROWN='dec13-midas-034';
const letters=['028','029','030','031'].map(x=>'dec13-midas-'+x);
const treasures=['032','033','034','035'].map(x=>'dec13-midas-'+x);

const workerBoard=(p:PlayerState)=>getBoardMinions(p).filter(m=>isMidasWorker(m.cardId)&&!m.myrSeal&&!m.diveState&&m.health>0);
const isYellow=(d:CardDefinition|undefined)=>d?.colors.length===1&&d.colors[0]==='YELLOW'&&d.manaCost.generic===0;
const rand=(s:GameState,n:number)=>{const r=nextInt(s.rngState,n);s.rngState=r.nextState;return r.value;};
const chance=(s:GameState,pct:number)=>pct>=100||(pct>0&&rand(s,10000)<pct*100);
function add(s:GameState,owner:PlayerId,cardId:string){
 if(findCardDef(cardId))s.players[owner].hand.push({cardId,instanceId:allocInstanceId(s),createdToken:true});
}
export function changeMidasRebel(p:PlayerState,delta:number){
 if(hasMidasMine(p))p.midasRebel=clampMidasRebel((p.midasRebel??0)+delta);
}
function takeHand(s:GameState,o:PlayerId,cardIds:readonly string[],events:GameEvent[],grave=false){
 const p=s.players[o];const ids=new Set(cardIds);
 const taken=p.hand.filter(c=>ids.has(c.instanceId));
 p.hand=p.hand.filter(c=>!ids.has(c.instanceId));
 if(grave)for(const c of taken)addCardToGraveyard(s,o,c,events,false);
 return taken;
}
function noteGoldHandGains(p:PlayerState){
 const held=p.hand.filter(c=>MIDAS_GOLD_MELT_VALUES[c.cardId]!==undefined),previous=new Set(p.midasGoldHandIds??[]);
 for(const c of held)if(!previous.has(c.instanceId))p.midasKingCost=Math.max(0,(p.midasKingCost??120)-getCardDef(c.cardId).cost);
 p.midasGoldHandIds=held.map(c=>c.instanceId);
}
export function mergeMidasGold(s:GameState,owner:PlayerId,events:GameEvent[]){
 const p=s.players[owner];noteGoldHandGains(p);
 for(const [from,to] of [[MIDAS_SMALL_GOLD_ID,MIDAS_LARGE_GOLD_ID],[MIDAS_LARGE_GOLD_ID,MIDAS_GOLD_CRATE_ID]]){
  let cs=p.hand.filter(c=>c.cardId===from);
  while(cs.length>=3){takeHand(s,owner,cs.slice(0,3).map(c=>c.instanceId),events);add(s,owner,to);noteGoldHandGains(p);cs=cs.slice(3);}
 }
}
function giveGold(s:GameState,o:PlayerId,kind:'small'|'large'|'crate',n:number,e:GameEvent[]){
 const p=s.players[o],card=kind==='small'?MIDAS_SMALL_GOLD_ID:kind==='large'?MIDAS_LARGE_GOLD_ID:MIDAS_GOLD_CRATE_ID;
 for(let i=0;i<n;i++){
  if(p.field?.cardId===MINE_INNER&&kind!=='crate'){const cost=kind==='small'?2:5;if((p.midasInnerMinePoints??0)<cost)break;p.midasInnerMinePoints!-=cost;}
  add(s,o,card);
  if(p.field?.cardId===MINE_INNER)changeMidasRebel(p,-1);
 }
 mergeMidasGold(s,o,e);
}
function giveLetter(s:GameState,o:PlayerId,n=1){for(let i=0;i<n;i++)gainedMidasLetter(s,o);}
function maxMana(s:GameState,o:PlayerId,n:number,e:GameEvent[]){
 const p=s.players[o];p.maxManaPool.YELLOW=Math.min(manaCapFor(p,'YELLOW'),p.maxManaPool.YELLOW+n);
 emitManaUpdated(s,o,e);
}
function moveToHand(p:PlayerState,c:CardInstance,discount=0){p.deck=p.deck.filter(x=>x.instanceId!==c.instanceId);if(discount)c.coloredManaDiscount={...c.coloredManaDiscount,YELLOW:(c.coloredManaDiscount?.YELLOW??0)+discount};p.hand.push(c);p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;}
function summon(s:GameState,o:PlayerId,cardId:string,e:GameEvent[],atk?:number,hp?:number){
 const slot=getFreeBoardSlots(s.players[o])[0],d=findCardDef(cardId);
 if(slot===undefined||!d||d.type!=='CREATURE')return undefined;
 const def=atk===undefined?d:{...d,attack:atk,health:hp??atk};
 const m=placeMinionInSlot(s,o,def,allocInstanceId(s),slot,{isToken:true},e);
 if(d.effects.length&&d.keywords.includes('ETB')){
  const marked=resolveEffects(s,o,d,m.instanceId,undefined,e);
  resolveDeaths(s,e,marked);
 }
 return m;
}
function randomWorker(s:GameState,rarity:'COMMON'|'RARE'){
 const pool=getAllCards().filter(c=>isMidasWorker(c.id)&&c.rarity===rarity&&!c.retired);
 return pool.length?pool[rand(s,pool.length)]!.id:null;
}
function replaceWorker(m:MinionInstance){const d=getCardDef(KNIGHT);m.cardId=d.id;m.baseAttack=d.attack!;m.baseHealth=d.health!;m.attack=d.attack!;m.health=d.health!;m.maxHealth=d.health!;m.keywords=[...d.keywords];m.combatWear=d.combatWear?{...d.combatWear}:undefined;m.coloredManaDiscount={...m.coloredManaDiscount,YELLOW:3};}
export function crownTransform(s:GameState,o:PlayerId){
 const p=s.players[o];for(const z of [p.hand,p.deck,p.graveyard])for(const c of z)if(isMidasWorker(c.cardId)){c.cardId=KNIGHT;c.coloredManaDiscount={...c.coloredManaDiscount,YELLOW:3};delete c.handAttackBonus;delete c.handHealthBonus;}
 for(const m of [...getBoardMinions(p),...p.phasedOut.map(x=>x.minion)])if(isMidasWorker(m.cardId))replaceWorker(m);
}
export function advanceMidasCampaignTurn(s:GameState,o:PlayerId,e:GameEvent[]){
 const p=s.players[o];
 changeMidasRebel(p,-2);
 if(p.field?.cardId===MIDAS_CASTLE_ID)p.midasCastleBurn=Math.max(0,(p.midasCastleBurn??0)-1);
 if(p.altars?.some(a=>a?.cardId===CROWN))crownTransform(s,o);
 if(!hasMidasMine(p))return;
 changeMidasRebel(p,workerBoard(p).length);
 const rebelAtStart=p.midasRebel??0;const f=midasRebelEffects(rebelAtStart);
 if(f.initialGold)giveGold(s,o,'large',f.initialGold.count,e);
 else if(f.smallPercent||f.largePercent){const r=rand(s,100);if(r<f.smallPercent)giveGold(s,o,'small',1,e);else if(r<f.smallPercent+f.largePercent)giveGold(s,o,'large',1,e);}
 if(f.handCostIncrease){const pool=p.hand.filter(c=>isYellow(findCardDef(c.cardId)));for(let i=0;i<2&&pool.length;i++){const [c]=pool.splice(rand(s,pool.length),1);c.coloredManaDiscount={...c.coloredManaDiscount,YELLOW:(c.coloredManaDiscount?.YELLOW??0)-1};}}
 giveLetter(s,o,f.letters);
 for(const m of workerBoard(p)){const tiers=rebelAtStart>=28?[25,50,75]:rebelAtStart>=24?[25,50]:rebelAtStart>=20?[25]:[];const rolls=tiers.map(percent=>chance(s,percent));if(rolls.some(Boolean))exileCreature(s,m.instanceId,e);}
 if(p.field?.cardId===MINE_INNER){const r=rand(s,200);const rebel=p.midasRebel??0;if(r<rebel*2)giveGold(s,o,'small',1,e);else if(r<rebel*3)giveGold(s,o,'large',1,e);}
 applyMidasStrikeAura(s,o,e);

}
/** Permanent +1/+2 once per worker and living strike-leader instance, when Rebel reaches 12. */
export function applyMidasStrikeAura(s:GameState,o:PlayerId,e:GameEvent[]){
 const p=s.players[o];if(!hasMidasMine(p)||(p.midasRebel??0)<12)return;
 for(const m of workerBoard(p))if(m.cardId===id(22)){
  for(const target of workerBoard(p)){
   const applied=target.midasStrikeSources??[];
   if(!applied.includes(m.instanceId)){target.midasStrikeSources=[...applied,m.instanceId];buffCreature(s,target,1,2,false,undefined,e);}
  }
 }
 }
export function midasCampaignSpellCast(s:GameState,o:PlayerId,def:CardDefinition,e:GameEvent[],castInstanceId?:string){
 if(def.id===MIDAS_LARGE_GOLD_ID&&castInstanceId&&!Object.values(s.players).some(p=>p.midasCastLargeGoldIds?.includes(castInstanceId))){const p=s.players[o];p.midasCastLargeGoldIds=[...new Set([...(p.midasCastLargeGoldIds??[]),castInstanceId])];}
 if(def.id===MIDAS_GOLD_CRATE_ID&&castInstanceId&&!Object.values(s.players).some(p=>p.midasCastCrateIds?.includes(castInstanceId))){
  const p=s.players[o];p.midasCastCrateIds=[...new Set([...(p.midasCastCrateIds??[]),castInstanceId])];
 }
 if(!isYellow(def)||!['SORCERY','INSTANT'].includes(def.type))return;
 const p=s.players[o];
 for(const a of p.altars??[]){
  if(a?.cardId===id(11)&&s.activePlayer===o){
   if(a.midasTurn!==s.turnNumber){a.midasTurn=s.turnNumber;a.midasUses=0;}
   if((a.midasUses??0)>=3)continue;
   const board=getBoardMinions(p).filter(m=>m.health>0&&!m.myrSeal&&!m.diveState);
   if(board.length){a.midasUses=(a.midasUses??0)+1;const amount=Math.floor(def.cost/2);buffCreature(s,board[rand(s,board.length)]!,amount,amount,false,undefined,e);}
  }
  if(a?.cardId===id(16)&&def.cost>=10){
   const foods=getAllCards().filter(c=>c.food&&!c.retired&&!c.foodRandomExcluded);
   if(foods.length)for(let i=0;i<(instanceManaCost(getCardDef(a.cardId),a,s,o).cost>=16?2:1);i++)add(s,o,foods[rand(s,foods.length)]!.id);
  }
 }
}
export type MidasPick = 'MELT'|'COAT'|'RECRUIT'|'EXILE_WORKERS'|'FOOD'|'GUARD_GOLD';
export type MidasMode = {id:string;th:string;en:string};
const label=(id:string,th:string,en:string):MidasMode=>({id,th,en});
export function midasModeOptions(cardId?:string):MidasMode[]{
 switch(cardId){
  case MIDAS_CASTLE_ID:return [label('midas-melt','หลอมทอง','Melt gold'),label('midas-coat','เคลือบทอง','Coat card')];
  case id(8):return [label('midas-small','ทองเล็ก: +0/+1','Small nugget: +0/+1'),label('midas-large','ทองใหญ่: +1/+2','Large nugget: +1/+2'),label('midas-crate','ลังทองคำ: +2/+2','Gold crate: +2/+2')];
  case id(9):case id(14):return Array.from({length:41},(_,i)=>label('midas-x-'+i,'จ่ายทรัพยากรเหลือง '+i,'Pay '+i+' Yellow resources'));
  case id(13):return [label('midas-draw','จั่วต่อเพื่อลุ้นลดค่าร่าย','Draw again for discount'),label('midas-stop','หยุดจั่ว','Stop drawing')];
  case id(32):return [17,18,19,20,21].map(n=>label('midas-worker-'+n,findCardDef(id(n))?.name??'คนงาน',findCardDef(id(n))?.nameEn??'Worker'));
  case aux(69):return [label('midas-worker-heal','ฟื้น HP คนงาน 2','Heal worker 2'),label('midas-hero-heal','ฟื้น HP ฮีโร่ 1 และ Rebel +1','Heal hero 1 and Rebel +1')];
  default:return [];
 }
}
function offerMode(s:GameState,o:PlayerId,d:CardDefinition,source:string,choices:string[],step=0,targetId?:string){
 if(!choices.length)return;
 s.pendingBoardKeepChoice={casterId:o,playerId:o,sourceInstanceId:source,casterCardId:d.id,outcome:'GRAY_MODE_CHOICE',limit:1,casterMustMaximize:true,eligibleInstanceIds:choices,midasPaidCost:d.cost,midasStep:step,...(targetId?{midasTargetId:targetId}:{})};
 syncActiveClockPlayer(s);
}
function offerPick(s:GameState,o:PlayerId,d:CardDefinition,source:string,kind:MidasPick,cards:CardInstance[],limit:number,exact=false){
 if(!cards.length)return;
 s.pendingBoardKeepChoice={casterId:o,playerId:o,sourceInstanceId:source,casterCardId:d.id,outcome:'GRAY_V2_PICK',limit,...(exact?{casterMustMaximize:true as const}:{}),privateCards:cards.map(c=>({...c})),midasPick:kind,midasPaidCost:d.cost};
 syncActiveClockPlayer(s);
}
function burnCastle(s:GameState,o:PlayerId,e:GameEvent[]){
 const p=s.players[o];if(p.field?.cardId!==MIDAS_CASTLE_ID)return;
 p.midasCastleBurn=(p.midasCastleBurn??0)+3;
 if(p.midasCastleBurn>=12){const f=p.field;p.field=null;p.midasCastleDestroyed=true;addCardToGraveyard(s,o,{instanceId:f.instanceId,cardId:f.cardId},e,true);}
}
export function settleMidasCampaignPick(s:GameState,o:PlayerId,pending:PendingBoardKeepChoice,ids:readonly string[],e:GameEvent[]){
 const p=s.players[o],d=getCardDef(pending.casterCardId!);
 delete s.pendingBoardKeepChoice;
 if(pending.midasPick==='MELT'){
  const selected=p.hand.filter(c=>ids.includes(c.instanceId)&&(MIDAS_GOLD_MELT_VALUES[c.cardId]!==undefined));
  if(selected.length){takeHand(s,o,selected.map(c=>c.instanceId),e,true);p.midasMoltenGold=Math.min(100,(p.midasMoltenGold??0)+selected.reduce((sum,c)=>sum+(MIDAS_GOLD_MELT_VALUES[c.cardId]??0),0));burnCastle(s,o,e);}
 }else if(pending.midasPick==='GUARD_GOLD'){
  const m=findMinionOnBoard(s,pending.sourceInstanceId)?.minion;if(m?.ownerId===o){const cards=takeHand(s,o,ids,e,true);m.activatedUseCount=(m.activatedUseCount??1)+Math.max(0,cards.length-1);for(const c of cards)buffCreature(s,m,c.cardId===MIDAS_SMALL_GOLD_ID?0:c.cardId===MIDAS_LARGE_GOLD_ID?1:2,c.cardId===MIDAS_SMALL_GOLD_ID?1:2,false,undefined,e);}
 }else if(pending.midasPick==='COAT'){
  const c=p.hand.find(c=>c.instanceId===ids[0]);if(c&&isYellow(findCardDef(c.cardId))){const amount=withInstanceManaCost(getCardDef(c.cardId),c,s,o).cost;
   if(amount>0&&amount<=(p.midasMoltenGold??0)){p.midasMoltenGold!-=amount;c.midasCoatingCost=(c.midasCoatingCost??0)+amount;burnCastle(s,o,e);}
  }
 }else if(pending.midasPick==='RECRUIT'){
  for(const c of p.deck.filter(c=>ids.includes(c.instanceId)&&isMidasWorker(c.cardId)))moveToHand(p,c);
 }else if(pending.midasPick==='EXILE_WORKERS'){
  const cs=p.graveyard.filter(c=>ids.includes(c.instanceId)&&isMidasWorker(c.cardId));p.graveyard=p.graveyard.filter(c=>!ids.includes(c.instanceId));
  for(const c of cs){recordPermanentExile(s,o,c);p.deck.push({cardId:aux(31),instanceId:allocInstanceId(s),createdToken:true});}
  changeMidasRebel(p,((pending.midasPaidCost??d.cost)>=12?-1:1)*cs.length);
  const shuffled=shuffleWithRng(p.deck,s.rngState);p.deck=shuffled.items;s.rngState=shuffled.nextState;
 }else if(pending.midasPick==='FOOD'){
  const target=findMinionOnBoard(s,ids[0]??'')?.minion;
  if(target&&target.ownerId===o&&isMidasWorker(target.cardId))healTarget(s,o,d.id,{kind:'MINION',instanceId:target.instanceId},2,e);
 }
}
export function resolveMidasCampaignMode(s:GameState,o:PlayerId,cardId:string,mode:string,pending:PendingBoardKeepChoice,e:GameEvent[]){
 const p=s.players[o],d={...getCardDef(cardId),cost:pending.midasPaidCost??getCardDef(cardId).cost};
 const src=pending.sourceInstanceId;
 switch(cardId){
 case MIDAS_CASTLE_ID:
  if(p.field?.instanceId!==src)return;
  if(mode==='midas-melt')offerPick(s,o,d,src,'MELT',p.hand.filter(c=>MIDAS_GOLD_MELT_VALUES[c.cardId]!==undefined),p.hand.length);
  else offerPick(s,o,d,src,'COAT',p.hand.filter(c=>{const def=getCardDef(c.cardId);const n=withInstanceManaCost(def,c,s,o).cost;return isYellow(def)&&n>0&&n<=(p.midasMoltenGold??0);}),1,true);
  return;
 case id(8):{
  const goldId=mode==='midas-small'?MIDAS_SMALL_GOLD_ID:mode==='midas-large'?MIDAS_LARGE_GOLD_ID:mode==='midas-crate'?MIDAS_GOLD_CRATE_ID:undefined;
  const c=p.hand.find(c=>c.cardId===goldId);
  const m=findMinionOnBoard(s,src)?.minion;if(c&&m?.ownerId===o){takeHand(s,o,[c.instanceId],e,true);buffCreature(s,m,mode==='midas-small'?0:mode==='midas-large'?1:2,mode==='midas-small'?1:2,false,undefined,e);}return;
 }
 case id(9):case id(14):resolveMidasCampaignEffect(s,o,d,src,cardId===id(9)?9:14,'CAST',undefined,e,Number(mode.split('-').pop()));return;
 case id(13):{
  if(mode==='midas-stop'||!p.deck.length)return;
  const step=(pending.midasStep??0)+1;const cs=drawCards(s,o,1,e);const c=cs[cs.length-1];if(c&&p.hand.some(h=>h.instanceId===c.instanceId)){
   const cost=instanceManaCost(getCardDef(c.cardId),c,s,o);
   if(chance(s,100/2**step)){const color=cost.colors.find(c=>(cost.manaCost.colored[c]??0)>0);const n=(4+2*step)*(d.cost>=8?2:1);c.coloredManaDiscount={...c.coloredManaDiscount,[color??'GENERIC']:(c.coloredManaDiscount?.[color??'GENERIC']??0)+n};}
   else {const colors=cost.colors.filter(c=>(cost.manaCost.colored[c]??0)>0);const color=colors.length?colors[rand(s,colors.length)]!:'GENERIC';const current=color==='GENERIC'?cost.manaCost.generic:cost.manaCost.colored[color]??0;const increase=Math.min(Math.max(0,40-current),current);c.coloredManaDiscount={...c.coloredManaDiscount,[color]:(c.coloredManaDiscount?.[color]??0)-increase};giveLetter(s,o);}
  }
  if(step<3&&p.deck.length)offerMode(s,o,d,src,['midas-draw','midas-stop'],step);return;
 }
 case id(32):{const n=Number(mode.split('-').pop());if(n>=17&&n<=21)for(let i=0;i<3;i++)summon(s,o,id(n),e);return;}
 case aux(69):if(mode==='midas-hero-heal'){healTarget(s,o,d.id,{kind:'HERO',playerId:o},1,e);changeMidasRebel(p,1);}else{
  const candidates=workerBoard(p);if(candidates.length)offerPick(s,o,d,src,'FOOD',candidates.map(m=>({cardId:m.cardId,instanceId:m.instanceId})),1,true);
 }return;
 }
}
export function resolveMidasNewWorkerDraw(s:GameState,o:PlayerId,e:GameEvent[]):void{
 const p=s.players[o],c=randomWorker(s,chance(s,70)?'COMMON':'RARE');
 if(c&&getFreeBoardSlots(p).length&&hasMidasMine(p))summon(s,o,c,e);
 else if(chance(s,2*(p.midasRebel??0)))giveLetter(s,o);
}
function statue(m:MinionInstance,cost:number,keepBonus:boolean){
 const original=getCardDef(m.cardId);const a=keepBonus?m.attack:original.attack??0,h=keepBonus?m.maxHealth:original.health??1;
 m.cardId=aux(52);m.baseAttack=a;m.baseHealth=h;m.attack=a;m.maxHealth=h;m.health=keepBonus?m.health:h;m.keywords=['WALL','FINAL_TRIGGER'];m.tempKeywords=[];m.combatWear=undefined;m.midasStatueCost=cost;
}
/** Implemented single-step effects. Multi-selection and explicit choice effects are wired separately. */
export function resolveMidasCampaignEffect(s:GameState,o:PlayerId,def:CardDefinition,source:string,number:number,stage:'CAST'|'START'|'ACTIVATE'|'FINAL',target:TargetRef|undefined,e:GameEvent[],x:number,departedAttack?:number){
 const p=s.players[o],r=p.midasRebel??0;
 const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
 const own= m?.ownerId===o?m:undefined;
 const self=findMinionOnBoard(s,source)?.minion;
 const b=(t:MinionInstance|undefined,a:number,h:number)=>{if(t)buffCreature(s,t,a,h,false,undefined,e);};
 const hero:TargetRef={kind:'HERO',playerId:o};const rb=(n:number)=>changeMidasRebel(p,n);
 const gold=(k:'small'|'large'|'crate',n=1)=>giveGold(s,o,k,n,e);
 const pay=(n:number)=>{if(n>p.resources.YELLOW)return false;spendSupplementalResource(s,o,'YELLOW',n,e);return true;};
 switch(number){
  case 1: if(stage==='CAST'){const n=p.resources.YELLOW;if(pay(n))b(self,2*n,2*n);}else if(stage==='FINAL'){
   const ls=p.hand.filter(c=>letters.includes(c.cardId));const count=ls.reduce((n,c)=>n+letters.indexOf(c.cardId)+1,0);
   takeHand(s,o,ls.map(c=>c.instanceId),e,true);const pool=treasures.filter(c=>!(p.midasRewardsSeen??[]).includes(c));
   const got:string[]=[];for(let i=0;i<count&&pool.length;i++){const picked=pool.splice(rand(s,pool.length),1)[0]!;add(s,o,picked);got.push(picked);}
   p.midasRewardsSeen=[...new Set([...(p.midasRewardsSeen??[]),...got])];
  }return;
  case 2:if(stage==='FINAL'){
   const free=(p.altars??[]).findIndex(a=>!a);
   const item={cardId:EXCALIBUR,instanceId:allocInstanceId(s),createdToken:true as const};
   if(free<0&&p.altars?.length){const i=rand(s,p.altars.length);const a=p.altars[i];if(a)addCardToGraveyard(s,o,a,e,!!findCardDef(a.cardId)?.collectible);p.altars[i]=item;}
   else placeAltar(p,item);
  }return;
  case 3:if(stage==='CAST'){p.midasMoltenGold=20;p.midasCastleBurn=0;}else if(stage==='FINAL')p.midasCastleDestroyed=true;else if(stage==='ACTIVATE'){const choices:string[]=[];if(p.hand.some(c=>MIDAS_GOLD_MELT_VALUES[c.cardId]!==undefined))choices.push('midas-melt');if(p.hand.some(c=>{const d=getCardDef(c.cardId),n=withInstanceManaCost(d,c,s,o).cost;return isYellow(d)&&n>0&&n<=(p.midasMoltenGold??0)}))choices.push('midas-coat');offerMode(s,o,def,source,choices);}return;
  case 5:if(stage==='CAST'){rb(-6);for(const w of workerBoard(p)){applyDamage(s,o,source,def.id,{kind:'MINION',instanceId:w.instanceId},1,e);if(getEffectiveCreatureStats(s,w).health<=0)rb(1);}}else if(stage==='ACTIVATE'){const pool=[47,45,42,41,43,44];add(s,o,id(pool[rand(s,pool.length)]!));}return;
  case 6:if(stage==='FINAL')giveLetter(s,o);else if(stage==='ACTIVATE'){const c=p.hand.find(c=>c.cardId===MIDAS_LARGE_GOLD_ID);if(c){takeHand(s,o,[c.instanceId],e,true);rb(-3);if(chance(s,2*(p.midasRebel??0)))add(s,o,id(15));}}return;
  case 7:if(stage==='CAST')p.midasResourceArmorBonus=(p.midasResourceArmorBonus??0)+2;else p.midasResourceExtraUses=(p.midasResourceExtraUses??0)+1;return;
  case 8:if(stage==='ACTIVATE'&&self)offerPick(s,o,def,source,'GUARD_GOLD',p.hand.filter(c=>MIDAS_GOLD_MELT_VALUES[c.cardId]!==undefined),Math.max(1,6-(self.activatedUseCount??1)));return;
  case 9:{if(x<0){offerMode(s,o,def,source,Array.from({length:Math.min(def.cost>=10?40:20,p.resources.YELLOW)+1},(_,i)=>'midas-x-'+i));return;}const limit=def.cost>=10?40:20;const spent=Math.min(limit,Math.max(0,x));if(pay(spent)){add(s,o,'dec13-midas-003');p.hand[p.hand.length-1]!.midasGauntletBonus=spent;}}return;
  case 10:for(const t of getBoardMinions(p)){b(t,def.cost>=14?4:2,def.cost>=14?8:4);statue(t,midasCurrentCost(getCardDef(t.cardId).cost,t)*(def.cost>=14?2:1),true);}return;
  case 12:{
   if(p.field?.cardId!==MIDAS_CASTLE_ID||(p.midasMoltenGold??0)<12)return;
   const molten=p.midasMoltenGold??0,high=def.cost>=24&&molten>=24,mid=def.cost>=12&&molten>=20;
   p.midasMoltenGold=molten-(high?24:mid?20:12);
   const targets=[...getBoardMinions(p),...getBoardMinions(s.players[o==='player'?'ai':'player'])].filter(m=>m.health>0&&!m.diveState&&!m.myrSeal);
   const dead=new Set<string>();for(const t of targets){applyDamage(s,o,source,def.id,{kind:'MINION',instanceId:t.instanceId},high?(t.ownerId===o?4:8):mid?8:6,e);if(getEffectiveCreatureStats(s,t).health<=0){dead.add(t.instanceId);if(t.ownerId!==o)t.denyDeathResources=true;}}
   const before=e.length;resolveDeaths(s,e);if(high)for(const t of targets){if(!dead.has(t.instanceId)||!e.slice(before).some(x=>x.type==='MINION_DIED'&&x.instanceId===t.instanceId))continue;if(t.ownerId!==o)gold('crate');const roll=rand(s,100);if(roll<50)gold('small');else if(roll<75)gold('large');}
  }return;
  case 13:{const castle=p.deck.find(c=>c.cardId===MIDAS_CASTLE_ID);if(castle)moveToHand(p,castle,def.cost>=8?8:4);if(p.deck.length)offerMode(s,o,def,source,['midas-draw','midas-stop']);}return;
  case 14:{if(x<0){offerMode(s,o,def,source,Array.from({length:Math.min(8,p.resources.YELLOW)},(_,i)=>'midas-x-'+(i+1)));return;}const n=def.cost>=16?10:def.cost>=8?5:2;const spent=Math.min(8,Math.max(1,x));const actual=Math.min(n,getFreeBoardSlots(p).length);if(actual&&pay(spent)){const total=n*spent;for(let i=0;i<actual;i++){const a=Math.floor(total/actual)+(i<total%actual?1:0);const m=summon(s,o,aux(30),e,a,a);if(m)m.coloredManaDiscount={YELLOW:-spent};}}}return;
  case 15:offerPick(s,o,def,source,'EXILE_WORKERS',p.graveyard.filter(c=>isMidasWorker(c.cardId)),6);return;
  case 17:if(stage==='START'&&s.timeOfDay==='NIGHT'&&chance(s,r))gold('large');return;
  case 18:if(stage==='START'){add(s,o,aux(51));if(chance(s,2*r)){giveLetter(s,o);for(const w of getBoardMinions(p).filter(w=>w.cardId===id(18)))exileCreature(s,w.instanceId,e);for(const key of ['hand','deck','graveyard'] as const){for(const c of p[key].filter(c=>c.cardId===id(18)))recordPermanentExile(s,o,c);p[key]=p[key].filter(c=>c.cardId!==id(18));}}}return;
  case 19:{const f=p.deck.find(c=>c.cardId===MINE_INNER);if(f)moveToHand(p,f,getCardDef(MINE_INNER).cost);else add(s,o,MINE_INNER);}return;
  case 20:rb(-4);if((p.midasRebel??0)>=4&&(p.midasRebel??0)<=12){const v=rand(s,100);if(v<25)gold('small');else if(v<40)gold('large');}return;
  case 21:{const cs=p.hand.filter(c=>c.cardId===MIDAS_SMALL_GOLD_ID);if(cs.length>=2){takeHand(s,o,cs.slice(0,2).map(c=>c.instanceId),e,true);gold('large');}}return;
  case 23:{const up=def.cost>4;if(up)rb(4);for(const w of workerBoard(p))b(w,up?2:1,up?2:1);}return;
  case 24:for(const w of workerBoard(p))if(workerBoard(p).some(a=>Math.abs(a.slotIndex-w.slotIndex)===1))b(w,1,2);return;
  case 25:if(own&&isMidasWorker(own.cardId)){const up=def.cost>6;if(up)rb(-4);b(own,up?8:4,up?8:4);}return;
  case 26:if(chance(s,2*r))giveLetter(s,o);else for(const w of workerBoard(p))b(w,Math.floor(r/4),Math.floor(r/4));return;
  case 27:if(m&&m.ownerId!==o){const d=getCardDef(m.cardId);if(midasCurrentCost(d.cost,m)<=def.cost){if(d.rarity==='LEGENDARY')m.midasWeakenedPermanent=true;else statue(m,midasCurrentCost(d.cost,m),false);}}return;
  case 28:if(stage==='CAST')p.midasInnerMinePoints=50;else if(stage==='ACTIVATE'&&pay(2)){if(chance(s,2*r))giveGold(s,o,'small',1,e);if(chance(s,r))giveGold(s,o,'large',1,e);}return;
  case 29:maxMana(s,o,1,e);rb(3);return;
  case 30:offerPick(s,o,def,source,'RECRUIT',p.deck.filter(c=>isMidasWorker(c.cardId)),2,true);return;
  case 31:for(const rarity of ['COMMON','COMMON','RARE'] as const){const c=rarity==='RARE'&&s.timeOfDay==='NIGHT'?id(17):randomWorker(s,rarity);if(c)summon(s,o,c,e);}return;
  case 32:offerMode(s,o,def,source,[17,18,19,20,21].map(n=>'midas-worker-'+n));return;
  case 33:if(r>=4){rb(-4);for(const side of ['player','ai'] as const)s.players[side].midasNoAttackThrough=s.turnNumber+1;}return;
  case 34:case 35:rb(1);return;
  case 36:case 37:rb(2);if((p.midasRebel??0)>=4)gold('small');return;
  case 38:rb(1);add(s,o,aux(69));return;
  case 39:rb(1);if(chance(s,5*(p.midasRebel??0)))gold('small',2);return;
  case 41:if(own){b(own,2,2);rb(-1);}return;
  case 42:if(own){b(own,1,3);rb(1);}return;
  case 43:if(own){b(own,3,3);rb(4);}return;
  case 44:if(own){b(own,5,5);own.combatWear={attackDelta:-2,healthDelta:-2};rb(-2);}return;
  case 45:gainResource(s,o,'YELLOW',3,def.id,e);if(chance(s,5*r)){if(p.resources.YELLOW>0)pay(1);giveLetter(s,o);}else{gainResource(s,o,'YELLOW',3,def.id,e);rb(-2);}return;
  case 46:drawCards(s,o,2,e);if(chance(s,5*r)){giveLetter(s,o);rb(1);}else{drawCards(s,o,2,e);rb(-2);}return;
  case 47:if(own){const ref:TargetRef={kind:'MINION',instanceId:own.instanceId};healTarget(s,o,def.id,ref,4,e);healTarget(s,o,def.id,hero,4,e);if(chance(s,5*r)){exileCreature(s,own.instanceId,e);rb(1);}else{healTarget(s,o,def.id,ref,4,e);healTarget(s,o,def.id,hero,4,e);rb(-2);}}return;
  case 48:for(let i=0;i<2;i++){const c=randomWorker(s,'COMMON');if(c)summon(s,o,c,e);}rb(1);return;
  case 111:gainArmor(s,o,hero,50,e);return;
  case 112:gainResource(s,o,'YELLOW',100,def.id,e);return;
  case 113:crownTransform(s,o);return;
  case 114:{const q=p.deck.find(c=>c.cardId===MIDAS_QUEEN_ID);if(q)moveToHand(p,q,12);else add(s,o,MIDAS_QUEEN_ID);for(const c of p.hand.filter(c=>c.cardId!==MIDAS_QUEEN_ID))c.coloredManaDiscount={...c.coloredManaDiscount,YELLOW:(c.coloredManaDiscount?.YELLOW??0)+12};}return;
  case 130:gainArmor(s,o,hero,Math.floor((departedAttack??0)/2),e);return;
  case 151:{const all=[...p.hand,...p.deck].filter(c=>{const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&d.rarity==='LEGENDARY'&&isYellow(d);}).sort((a,b)=>instanceManaCost(getCardDef(b.cardId),b,s,o).cost-instanceManaCost(getCardDef(a.cardId),a,s,o).cost);const c=all[0];if(c?.cardId===MIDAS_KING_ID)giveLetter(s,o);else if(c)c.coloredManaDiscount={...c.coloredManaDiscount,YELLOW:(c.coloredManaDiscount?.YELLOW??0)+1};}return;
  case 152:if(stage==='ACTIVATE'&&self){resolveDeaths(s,e,new Set([self.instanceId]));}return; // Payout on physical death.
  case 169:offerMode(s,o,def,source,[...(workerBoard(p).length?['midas-worker-heal']:[]),'midas-hero-heal']);return;
  case 171:return;
 }
}

export function resolveMidasStatueDeath(s:GameState,o:PlayerId,m:MinionInstance,e:GameEvent[]){
 if(m.cardId!==aux(52)||m.midasSuppressStatueReward)return;
 for(let i=0;i<Math.floor((m.midasStatueCost??0)/4);i++)giveGold(s,o,chance(s,70)?'small':'large',1,e);
}
