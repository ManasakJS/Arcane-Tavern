import {noteTofuDiscard} from './tofuCampaign';
import {MIDAS_CASTLE_ID} from './midasCampaignRules';
import {findCardDef,getCardDef} from './cardRegistry';
import {
  addCardToGraveyard, allocEventId, allocInstanceId, applyDamage, applyStatus, buffCreature,
  chooseFreeBoardSlot, drawCards, emitManaUpdated, emitClockUpdated, findMinionOnBoard,
  gainArmor, gainResource, placeMinionInSlot, resolveDeaths, resolveEffects, spendSupplementalResource,
  syncActiveClockPlayer, setCreatureTapped, checkHeroDeath,
} from './effects';
import {getAdjacentMinions,getBoardMinions,getEffectiveCreatureStats,getFreeBoardSlots,isCenterSlot,isFlankSlot} from './positioning';
import {recordPermanentExile} from './grayTimeline';
import {leaveFrostAcademy} from './frostWave';
import {nextInt} from './rng';
import {getBurnStacks,setBurnStacks,consumeArmor} from './status';
import {emberLoseHP,emberInferno,emberFieldLeaves} from './redEmber';
import {MAX_MANA_PER_COLOR, type CardDefinition, type CardInstance,type AltarInstance,type GameState,type MinionInstance,type PlayerId,type TargetRef,type Keyword,type PendingBoardKeepChoice} from './types';
import type {GameEvent} from './events';
import {MANA_COLOR_ORDER} from './mana';

export const gbrRedId=(n:number)=>'gbr-v2-red-'+String(n).padStart(3,'0');
export type GbrRedAction = `GBR_${number}_${'BASE'|'TICK'|'ACTIVATE'|'DEATH'|'DESTROY_FIELD'|'OWN'|'ENEMY'}`;
export const isGbrRedAction=(a:string):a is GbrRedAction=>a.startsWith('GBR_');
const foe=(p:PlayerId):PlayerId=>p==='player'?'ai':'player';
const seats:PlayerId[]=['player','ai'];
const r=(m:MinionInstance):TargetRef=>({kind:'MINION',instanceId:m.instanceId});
const hero=(p:PlayerId):TargetRef=>({kind:'HERO',playerId:p});
const live=(s:GameState,p:PlayerId)=>getBoardMinions(s.players[p]).filter(m=>m.health>0&&getEffectiveCreatureStats(s,m).health>0);
const both=(s:GameState)=>seats.flatMap(p=>live(s,p));
const all=(s:GameState):TargetRef[]=>[...both(s).map(r),...seats.map(hero)].filter(t=>t.kind!=='HERO'||s.players[t.playerId].hero.hp>0);
const randomInt=(s:GameState,limit:number)=>{const roll=nextInt(s.rngState,limit);s.rngState=roll.nextState;return roll.value;};
const pick=<T>(s:GameState,a:readonly T[]):T|undefined=>a.length?a[randomInt(s,a.length)]:undefined;
function sample<T>(s:GameState,a:readonly T[],n:number):T[]{
 const pool=[...a],out:T[]=[];while(pool.length&&out.length<n)out.push(pool.splice(randomInt(s,pool.length),1)[0]!);return out;
}
export function isMonoRed(d?:CardDefinition){return !!d&&d.colors.length===1&&d.colors[0]==='RED';}
function alive(s:GameState,t:TargetRef){return t.kind==='HERO'?s.players[t.playerId].hero.hp>0:!!live(s,'player').concat(live(s,'ai')).find(m=>m.instanceId===t.instanceId);}
function hit(s:GameState,owner:PlayerId,source:string,id:string,t:TargetRef,amount:number,e:GameEvent[],piercing=false,combat=false){return applyDamage(s,owner,source,id,t,amount,e,{piercing,combatAttack:combat});}
function burn(s:GameState,owner:PlayerId,t:TargetRef,amount:number,e:GameEvent[]){applyStatus(s,owner,t,'burn',amount,e);}
function boost(s:GameState,m:MinionInstance|undefined,a:number,h:number,e:GameEvent[],temp=false,kw?:Keyword[]){if(m){buffCreature(s,m,a,h,temp,kw,e);if(!temp&&kw&&!m.diveState){for(const k of kw)if(!m.keywords.includes(k))m.keywords.push(k);m.tempKeywords=m.tempKeywords.filter(k=>!kw.includes(k));}}}
function reduceArmor(s:GameState,owner:PlayerId,to:PlayerId,n:number,e:GameEvent[]){const h=s.players[to].hero,spent=consumeArmor(h,n);if(spent)e.push({id:allocEventId(s),type:'ARMOR_REMOVED',sourcePlayerId:owner,target:hero(to),amount:spent,newArmor:h.armor});}
function tempMana(s:GameState,owner:PlayerId,n:number,e:GameEvent[]){s.players[owner].manaPool.RED+=n;emitManaUpdated(s,owner,e);}
function maxMana(s:GameState,owner:PlayerId,n:number,e:GameEvent[]){const p=s.players[owner];p.maxManaPool.RED=Math.min(MAX_MANA_PER_COLOR,Math.max(0,p.maxManaPool.RED+n));if(n<0)p.manaPool.RED=Math.min(p.maxManaPool.RED,p.manaPool.RED);emitManaUpdated(s,owner,e);}
function add(s:GameState,owner:PlayerId,n:number){s.players[owner].hand.push({instanceId:allocInstanceId(s),cardId:gbrRedId(n),createdToken:true});}
function summon(s:GameState,owner:PlayerId,n:number,count:number,e:GameEvent[]){
 const def=getCardDef(gbrRedId(n));
 for(let i=0;i<count;i++){const slot=chooseFreeBoardSlot(s.players[owner]);if(slot===undefined)break;
  const source=allocInstanceId(s),m=placeMinionInSlot(s,owner,def,source,slot,{isToken:true},e);
  if(s.players[owner].board[slot]!==m)continue;
  if(def.keywords.includes('ETB')&&def.targetRequirement==='NONE'){
    e.push({id:allocEventId(s),type:'BATTLECRY_TRIGGERED',playerId:owner,sourceInstanceId:source,cardId:def.id});
    resolveDeaths(s,e,resolveEffects(s,owner,def,source,undefined,e));
  }else if(n===22){const t=pick(s,[hero(foe(owner)),...live(s,foe(owner)).map(r)]);if(t)resolveEffects(s,owner,def,source,t,e);}
 }
}
function retireGrave(s:GameState,owner:PlayerId,selected:CardInstance[],e:GameEvent[]){
 if(!selected.length)return;const ids=new Set(selected.map(c=>c.instanceId));const p=s.players[owner];
 for(const c of selected)recordPermanentExile(s,owner,c);
 p.graveyard=p.graveyard.filter(c=>!ids.has(c.instanceId));
 e.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:owner,count:p.graveyard.length,removedCardIds:selected.map(c=>c.cardId)});
}
export function gbrRedDiscard(s:GameState,owner:PlayerId,c:CardInstance,e:GameEvent[]){
 if(c.cardId!==gbrRedId(86))return;
 hit(s,owner,c.instanceId,c.cardId,hero(owner),3,e);tempMana(s,owner,1,e);
}
function discard(s:GameState,owner:PlayerId,cards:CardInstance[],e:GameEvent[]){
 const p=s.players[owner],ids=new Set(cards.map(c=>c.instanceId));
 p.hand=p.hand.filter(c=>!ids.has(c.instanceId));p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
 for(const c of cards){addCardToGraveyard(s,owner,c,e,!!findCardDef(c.cardId)?.collectible);gbrRedDiscard(s,owner,c,e);noteTofuDiscard(s,owner,c,e);}
}
function destroyField(s:GameState,owner:PlayerId,e:GameEvent[],nonLegendaryOnly=false){
 const p=s.players[owner],f=p.field;if(!f)return false;const d=getCardDef(f.cardId);
 if(nonLegendaryOnly&&d.rarity==='LEGENDARY')return false;
 leaveFrostAcademy(s,owner,f,e);p.field=null;if(f.cardId===MIDAS_CASTLE_ID)p.midasCastleDestroyed=true;emberFieldLeaves(s,owner,f,e);
 addCardToGraveyard(s,owner,{instanceId:f.instanceId,cardId:f.cardId},e,d.collectible);return true;
}
/** Stored Burn is not the hero's ordinary Burn status. Reaching 10 removes the
 * field before its Final Trigger, preventing any reentrant redirect or double explosion. */
export function gbrRedStoreSolarBurn(s:GameState,owner:PlayerId,amount:number,e:GameEvent[]){
 const f=s.players[owner].field;if(f?.cardId!==gbrRedId(136)||amount<=0)return;
 f.gbrRedStoredBurn=Math.min(10,(f.gbrRedStoredBurn??0)+amount);
 if(f.gbrRedStoredBurn>=10)destroyField(s,owner,e);
}
function removeBurn(s:GameState,owner:PlayerId,t:TargetRef,e:GameEvent[]):number{
 const m=t.kind==='MINION'?findMinionOnBoard(s,t.instanceId)?.minion:undefined;
 const side=t.kind==='HERO'?t.playerId:m?.ownerId;if(!side)return 0;
 const status=t.kind==='HERO'?s.players[t.playerId].hero.statuses:m!.statuses;
 const stacks=getBurnStacks(status,foe(side)),remaining=stacks.filter(st=>st.sunlight||st.gbrSolarLock);
 const n=stacks.length-remaining.length;if(n){setBurnStacks(status,remaining,side);e.push({id:allocEventId(s),type:'STATUS_REMOVED',sourcePlayerId:owner,target:t,status:'burn',amount:n,totalStacks:status.burn});}return n;
}
function offer(s:GameState,owner:PlayerId,id:string,source:string,eligible:string[],e:GameEvent[],extra?:Partial<PendingBoardKeepChoice>){
 if(!eligible.length||s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
 s.pendingBoardKeepChoice={playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:id,outcome:'GRAY_MODE_CHOICE',limit:1,casterMustMaximize:true,opponentMustMaximize:true,eligibleInstanceIds:eligible,...extra};
 syncActiveClockPlayer(s);emitClockUpdated(s,e);
}
/** All ongoing Red rituals live on the exact Altar instance, never a shared player slot. */
const RED_ALTARS=new Set([103,104,106,107,108,110,114,116,117].map(gbrRedId));
export const isGbrRedPatchAltar=(id:string)=>RED_ALTARS.has(id);
const altarEntries=(s:GameState)=>seats.flatMap(side=>(s.players[side].altars??[]).filter((a):a is AltarInstance=>!!a&&isGbrRedPatchAltar(a.cardId)).map(a=>({side,a})));
const redAltar=(s:GameState,owner:PlayerId,source:string)=>s.players[owner].altars?.find(a=>a?.instanceId===source)??undefined;
export function gbrRedAltarFinished(s:GameState,_owner:PlayerId,a:AltarInstance){
 if(a.cardId===gbrRedId(103))return a.remaining===0||a.gbrRedSide===undefined||!s.players[a.gbrRedSide].board[a.gbrRedSlots?.[0]??-1];
 if(a.cardId===gbrRedId(108)&&s.pendingBoardKeepChoice?.sourceInstanceId===a.instanceId)return false;
 if(a.cardId===gbrRedId(117))return !seats.some(side=>(a.gbrRedCommand?.[side]?.remaining??0)>0);
 return (a.remaining??0)<=0;
}
function refreshCommandMarks(s:GameState){
 for(const side of seats){
  const p=s.players[side],commands=altarEntries(s).flatMap(({a})=>{const q=a.gbrRedCommand?.[side];return q&&q.remaining>0?[q]:[]});
  const ids=new Set(commands.flatMap(q=>q.ids));
  for(const k of [...p.hand,...p.deck]){if(ids.has(k.instanceId))k.gbrRedCommandMark=true;else delete k.gbrRedCommandMark;}
  if(commands.length){p.gbrRedCommandExpires=Math.min(...commands.map(q=>q.remaining));p.gbrRedCommandPlayed=Math.max(...commands.map(q=>q.played));}
  else {delete p.gbrRedCommandExpires;delete p.gbrRedCommandPlayed;}
 }
}
function discardMarkedZones(s:GameState,side:PlayerId,ids:Set<string>,e:GameEvent[]){
 const p=s.players[side],hand=p.hand.filter(k=>ids.has(k.instanceId)),deck=p.deck.filter(k=>ids.has(k.instanceId));
 for(const k of [...hand,...deck])delete k.gbrRedCommandMark;
 if(hand.length)discard(s,side,hand,e);
 if(deck.length){p.deck=p.deck.filter(k=>!ids.has(k.instanceId));p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
   for(const k of deck)addCardToGraveyard(s,side,k,e,!!findCardDef(k.cardId)?.collectible);}
 return hand.length+deck.length;
}
function advanceRedAltars(s:GameState,active:PlayerId,e:GameEvent[]){
 for(const {side,a} of altarEntries(s)){
  if(s.winner)return;
  const n=Number(a.cardId.slice(-3)),def=getCardDef(a.cardId),source=a.instanceId;
  if(n===103){
   const targetSide=a.gbrRedSide,slot=a.gbrRedSlots?.[0];if(targetSide===undefined||slot===undefined||a.remaining===0)continue;
   const m=s.players[targetSide].board[slot];if(!m){a.remaining=0;continue;}
   if(active===targetSide)hit(s,side,source,a.cardId,r(m),3,e);
  }else if(n===114&&(a.remaining??0)>0){
   const step=4-a.remaining!,slots=[[0,6],[1,5],[2,4],[3]][step]!;
   for(const targetSide of seats){const p=s.players[targetSide],locks={...p.slotLockedThroughTurn};for(const slot of slots){
    locks[slot]=Math.max(locks[slot]??0,s.turnNumber);const m=p.board[slot];if(m)hit(s,side,source,a.cardId,r(m),step===3?6:3,e);
   }p.slotLockedThroughTurn=locks;}
   a.remaining!--;
  }else if(n===116&&side===active&&(a.remaining??0)>0){
   // Cast on our turn. Each following caster start follows one full enemy turn.
   a.remaining!--;
  }else if(n===117){
   // Each player receives three complete turns, counting the caster's current turn.
   const previous=foe(active),q=a.gbrRedCommand?.[previous];
   if(q&&q.remaining>0&&--q.remaining<=0){discardMarkedZones(s,previous,new Set(q.ids),e);q.ids=[];}
  }else if([106,107,108,110].includes(n)&&active===side&&(a.remaining??0)>0){
   if(--a.remaining!>0)continue;
   if(n===106||n===107)resolveGbrRed(s,side,def,source,undefined,e,`GBR_${n}_TICK`);
   else if(n===108){for(const m of both(s))hit(s,side,source,a.cardId,r(m),3*(a.gbrRedGoal??1),e);}
   else {const count=discardMarkedZones(s,side,new Set(a.gbrRedDrawIds??[]),e);a.gbrRedDrawIds=[];for(let i=0;i<count;i++)hit(s,side,source,a.cardId,hero(side),3,e);}
  }
  resolveDeaths(s,e);checkHeroDeath(s,e);
 }
 if(altarEntries(s).some(({a})=>a.cardId===gbrRedId(117)))refreshCommandMarks(s);
}
function after(s:GameState,owner:PlayerId,n:number,source:string,turns:number,action:GbrRedAction){
 // A due global deadline plus owner-only guard gives exactly N subsequent owner starts.
 (s.players[owner].scheduledBlueEffects??=[]).push({cardId:gbrRedId(n),sourceInstanceId:source,turns,dueTurn:s.turnNumber+(2*turns),ownerOnly:true,effects:[{type:'RED_EMBER',action}]});
}
export function getGbrRedModeOptions(id?:string){
 if(id===gbrRedId(82)||id===gbrRedId(83)||id===gbrRedId(84)){
  const list=[{id:'gbr-safe',th:'ไม่เสี่ยง 0%',en:'Safe 0%'}];
  for(let k=1;k<=4;k++){
   list.push({id:'gbr-pressure-'+k,th:'ปรับแรงดัน '+(25*k)+'%',en:'Increase pressure to '+25*k+'%'});
   list.push({id:'gbr-stop-'+k,th:'หยุดที่ '+(25*k)+'%',en:'Stop at '+(25*k)+'%'});
  }
  return list;
 }
 if(id===gbrRedId(97))return [{id:'gbr-keep-field',th:'ไม่ทำลาย Field',en:'Keep Field'},{id:'gbr-sac-field',th:'ทำลาย Field +8/+8',en:'Destroy Field for +8/+8'}];
 if(id===gbrRedId(108))return Array.from({length:7},(_,i)=>({id:'gbr-turn-'+(i+1),th:(i+1)+' เทิร์น • '+3*(i+1)+' ดาเมจทุกครีเชอร์',en:(i+1)+' owner turns • '+3*(i+1)+' damage to all creatures'}));
 if(id===gbrRedId(134))return [{id:'gbr-heads',th:'หัว',en:'Heads'},{id:'gbr-tails',th:'ก้อย',en:'Tails'}];
 return [];
}
function pressure(s:GameState,owner:PlayerId,n:number,source:string,k:number,e:GameEvent[]){
 const p=s.players[owner];
 if(k===0){if(n===82)gainResource(s,owner,'RED',1,gbrRedId(n),e);if(n===83)drawCards(s,owner,1,e);if(n===84)after(s,owner,n,source,1,'GBR_84_TICK');return;}
 const success=randomInt(s,100)<[0,75,50,25,1][k]!;
 if(!success){
  if(k>1)hit(s,owner,source,gbrRedId(n),hero(owner),[0,0,5,10,15][k]!,e);
  if(k>=3){if(n===82)discard(s,owner,sample(s,p.hand,k-1),e);
   else if(n===83)maxMana(s,owner,-(k-1),e);
   else for(const color of MANA_COLOR_ORDER)spendSupplementalResource(s,owner,color,Math.min(p.resources[color],k-1),e);}
  return;
 }
 if(n===82){gainResource(s,owner,'RED',[0,1,2,3,8][k]!,gbrRedId(n),e);drawCards(s,owner,[0,1,1,2,3][k]!,e);
  if(k===2||k===3)summon(s,owner,13,k-1,e);if(k===4)summon(s,owner,17,2,e);
 }else if(n===83){drawCards(s,owner,k,e);if(k===2||k===3)summon(s,owner,22,k-1,e);if(k===4)summon(s,owner,25,2,e);
   (p.scheduledBlueEffects??=[]).push({cardId:gbrRedId(n),sourceInstanceId:source,turns:1,dueTurn:s.turnNumber+2,ownerOnly:true,effects:[{type:'GAIN_COLOR_MANA',color:'RED',amount:[0,1,1,2,3][k]!,temporaryUntilTurnEnd:true}]});
 }else{gainResource(s,owner,'RED',[0,1,1,2,3][k]!,gbrRedId(n),e);if(k===2||k===3)summon(s,owner,51,k-1,e);if(k===4)summon(s,owner,56,2,e);
  (p.scheduledBlueEffects??=[]).push({cardId:gbrRedId(n),sourceInstanceId:source,turns:1,dueTurn:s.turnNumber+2,ownerOnly:true,effects:[{type:'GAIN_COLOR_MANA',color:'RED',amount:k,temporaryUntilTurnEnd:true}]});
 }
}
export function applyGbrRedModeChoice(s:GameState,owner:PlayerId,id:string,mode:string,e:GameEvent[],source:string,pending?:PendingBoardKeepChoice){
 const n=Number(id.slice(-3));
 if(n===82||n===83||n===84){
  if(mode==='gbr-safe')pressure(s,owner,n,source,0,e);
  else if(mode.startsWith('gbr-pressure-')){const k=Number(mode.slice(-1));offer(s,owner,id,source,[`gbr-stop-${k}`,...(k<4?[`gbr-pressure-${k+1}`]:[])],e);}
  else if(mode.startsWith('gbr-stop-'))pressure(s,owner,n,source,Number(mode.slice(-1)),e);return;
 }
 if(n===97){if(mode==='gbr-sac-field'&&destroyField(s,owner,e))boost(s,findMinionOnBoard(s,source)?.minion,8,8,e);return;}
 if(n===108){const turns=Number(mode.slice(-1)),a=redAltar(s,owner,source);
  if(a&&turns>=1&&turns<=7){a.remaining=turns;a.gbrRedGoal=turns;}return;
 }
 if(n===134){
  if(pending?.damage===undefined){offer(s,foe(owner),id,source,['gbr-heads','gbr-tails'],e,{damage:mode==='gbr-heads'?0:1,casterId:owner});return;}
  const guess=mode==='gbr-heads'?0:1,roll=randomInt(s,2);
  // Both guesses are private until locked. Emit the real shared flip once, before any damage.
  const faces=['heads','tails'] as const;
  const guesses:Record<PlayerId,'heads'|'tails'>={player:'heads',ai:'heads'};
  guesses[owner]=faces[pending.damage===0?0:1];guesses[foe(owner)]=faces[guess];
  e.push({id:allocEventId(s),type:'FATE_SUN_RESOLVED',playerId:owner,cardId:id,instanceId:source,result:faces[roll as 0|1],guesses});

  for(const [side,g] of [[owner,pending.damage],[foe(owner),guess]] as const){
   for(const m of live(s,g===roll?foe(side):side))hit(s,side,source,id,r(m),9,e);
  }
 }
}
export function resolveGbrRed(s:GameState,owner:PlayerId,c:CardDefinition,source:string,target:TargetRef|undefined,e:GameEvent[],action:GbrRedAction,departedSlot?:number){
 const [,number,...phases]=action.split('_');const phase=phases.join('_'),n=Number(number),p=s.players[owner],enemy=s.players[foe(owner)],self=findMinionOnBoard(s,source)?.minion;
 const selected=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
 const h=(t:TargetRef,amount:number,piercing=false)=>hit(s,owner,source,c.id,t,amount,e,piercing);
 const b=(t:TargetRef,amount:number)=>burn(s,owner,t,amount,e);
 const allCreatures=(amount:number)=>{for(const m of both(s))h(r(m),amount);};
 const repeatRandom=(count:number,amount:number,creaturesOnly=false)=>{for(let i=0;i<count;i++){const t=pick(s,creaturesOnly?both(s).map(r):all(s));if(!t)break;h(t,amount);resolveDeaths(s,e);}};
 switch(n){
 case 21:if(p.resources.RED>=2){spendSupplementalResource(s,owner,'RED',2,e);boost(s,self,2,1,e);}return;
 case 26:reduceArmor(s,owner,foe(owner),3,e);return;
 case 36:b(hero(owner),3);maxMana(s,owner,1,e);return;
 case 37:if(p.hero.hp>4){emberLoseHP(s,owner,4,e);tempMana(s,owner,1,e);}return;
 case 38:{const drawn=drawCards(s,owner,3,e),chosen=pick(s,drawn);if(chosen){chosen.gbrRedExpiryTurn=s.turnNumber+6;chosen.gbrRedExpiryExile=true;}return;}
 case 40:{const drawn=drawCards(s,owner,3,e);if(drawn.length&&!s.pendingBoardKeepChoice&&!s.pendingDrawHandChoice){s.pendingBoardKeepChoice={casterId:owner,playerId:owner,sourceInstanceId:source,casterCardId:c.id,outcome:'GBR_RED_HAND_EXILE',limit:Math.min(2,drawn.length),casterMustMaximize:true,privateCards:drawn.map(x=>({...x}))};syncActiveClockPlayer(s);}return;}
 case 46:if(randomInt(s,100)<60){h(hero(owner),4,true);summon(s,owner,13,1,e);}return;
 case 50:case 51:if(p.hand.length&&!s.pendingDrawHandChoice&&!s.pendingBoardKeepChoice){s.pendingDrawHandChoice={playerId:owner,destination:'DISCARD',sourceInstanceId:source};syncActiveClockPlayer(s);}return;
 case 53:for(const side of seats)reduceArmor(s,owner,side,3,e);return;
 case 56:{const victim=pick(s,both(s).filter(m=>m!==self&&!m.diveState));if(self&&victim){const atk=getEffectiveCreatureStats(s,self).attack,retaliation=getEffectiveCreatureStats(s,victim).attack;hit(s,owner,source,c.id,r(victim),atk,e,false,true);hit(s,victim.ownerId,victim.instanceId,victim.cardId,r(self),retaliation,e,false,true);}return;}
 case 60:{const card=pick(s,p.hand.filter(k=>findCardDef(k.cardId)?.type==='CREATURE'));if(card)card.handAttackBonus=(card.handAttackBonus??0)+5;return;}
 case 61:if(destroyField(s,owner,e))boost(s,self,4,4,e);return;
 case 66:if(selected&&p.hand.length>=2&&!s.pendingBoardKeepChoice&&!s.pendingDrawHandChoice){s.pendingBoardKeepChoice={casterId:owner,playerId:owner,sourceInstanceId:source,casterCardId:c.id,outcome:'GBR_RED_DISCARD_BUFF',limit:2,casterMustMaximize:true,privateCards:p.hand.map(k=>({...k})),gbrRedTargetId:selected.instanceId};syncActiveClockPlayer(s);}return;
 case 70:for(const side of seats){const m=s.players[side].board[3];if(m)h(r(m),8);}return;
 case 72:repeatRandom(6,2);return;
 case 73:{const chosen=sample(s,p.graveyard.filter(k=>isMonoRed(findCardDef(k.cardId))),4);if(chosen.length===4){retireGrave(s,owner,chosen,e);gainResource(s,owner,'RED',4,c.id,e);}return;}
 case 75:{const chosen=sample(s,p.graveyard.filter(k=>findCardDef(k.cardId)?.emberMoltenArmor),4);if(chosen.length===4){retireGrave(s,owner,chosen,e);drawCards(s,owner,3,e);}return;}
 case 77:if(p.hero.armor>=8){reduceArmor(s,owner,owner,8,e);summon(s,owner,17,2,e);}return;
 case 78:{const ids=new Set(Object.entries(s.combat?.blockers??{}).filter(([a])=>isMonoRed(findCardDef(findMinionOnBoard(s,a)?.minion.cardId??''))&&findMinionOnBoard(s,a)?.ownerId===owner).flatMap(([,b])=>b));for(const m of sample(s,live(s,foe(owner)).filter(m=>ids.has(m.instanceId)),2))boost(s,m,-4,0,e,true);return;}
 case 79:for(const m of sample(s,live(s,foe(owner)).filter(m=>getEffectiveCreatureStats(s,m).keywords.includes('WALL')),2))boost(s,m,-2,-2,e,true);return;
 case 80:for(const m of live(s,foe(owner)))if(getCardDef(m.cardId).rarity!=='LEGENDARY'){m.keywords=m.keywords.filter(k=>k!=='FIRST_STRIKE');m.tempKeywords=m.tempKeywords.filter(k=>k!=='FIRST_STRIKE');}return;
 case 81:if(selected)applyStatus(s,owner,r(selected),'burn',3,e,undefined,undefined,undefined,true);return;
 case 82:case 83:case 84:if(phase==='TICK')tempMana(s,owner,1,e);else offer(s,owner,c.id,source,['gbr-safe','gbr-pressure-1'],e);return;
 case 85:{const f=p.field;if(!f)return;const used=f.gbrRedPatternTurn===s.turnNumber?(f.gbrRedPatternMask??0):0;
  const chosen=pick(s,[0,1,2].filter(i=>!(used&(1<<i))));if(chosen===undefined)return;
  f.gbrRedPatternMask=used|(1<<chosen);f.gbrRedPatternTurn=s.turnNumber;
  for(const side of seats)for(const slot of [[0,3,6],[0,1,5,6],[2,3,4]][chosen]!)if(s.players[side].board[slot])b(r(s.players[side].board[slot]!),1);
  const count=randomInt(s,4)+(chosen===1?1:0);for(let i=0;i<count;i++)h(hero(owner),1);return;}
 case 86:gbrRedDiscard(s,owner,{instanceId:source,cardId:c.id},e);return;
 case 91:add(s,owner,98);return;
 case 92:p.gbrRedFlameBonus=(p.gbrRedFlameBonus??0)+1;return;
 case 95:{let removed=0;for(const t of all(s))removed+=removeBurn(s,owner,t,e);boost(s,self,removed,removed,e);return;}
 case 97:if(p.field)offer(s,owner,c.id,source,['gbr-keep-field','gbr-sac-field'],e);return;
 case 103:{const a=redAltar(s,owner,source);if(a&&selected){a.gbrRedSide=selected.ownerId;a.gbrRedSlots=[selected.slotIndex];}return;}
 case 104:if(phase==='DESTROY_FIELD'&&target&&destroyField(s,owner,e))h(target,12);return;
 case 106:case 107:if(phase==='BASE'){const a=redAltar(s,owner,source);if(a)a.remaining=3;}else if(n===106)allCreatures(15);else repeatRandom(15,3,true);return;
 case 108:offer(s,owner,c.id,source,Array.from({length:7},(_,i)=>`gbr-turn-${i+1}`),e);return;
 case 109:allCreatures(destroyField(s,owner,e,true)?10:5);return;
 case 110:{const a=redAltar(s,owner,source);if(a&&p.field){a.gbrRedDrawIds=drawCards(s,owner,6,e).map(k=>k.instanceId);a.remaining=3;}return;}
 case 113:{const chosen=sample(s,seats.flatMap(side=>s.players[side].graveyard.map(k=>({side,k}))),12);for(const side of seats)retireGrave(s,side,chosen.filter(x=>x.side===side).map(x=>x.k),e);return;}
 case 114:{const a=redAltar(s,owner,source);if(a)a.remaining=4;return;}
 case 115:{
  for(const m of live(s,foe(owner))){
   if(m.diveState?.level==='ABYSSAL')continue;
   const stats=getEffectiveCreatureStats(s,m),lost=Math.max(0,stats.maxHealth-stats.health);
   const amount=Math.floor(stats.attack*lost/stats.maxHealth);
   if(amount>0){
    const previous=m.gbrRedWillBreakTurn===s.turnNumber?(m.gbrRedWillBreakAmount??0):0;
    m.gbrRedWillBreakTurn=s.turnNumber;m.gbrRedWillBreakAmount=previous+amount;
   }
  }return;
 }
 case 116:{const slots=sample(s,getFreeBoardSlots(enemy),2),a=redAltar(s,owner,source);if(a&&slots.length){a.gbrRedSide=foe(owner);a.gbrRedSlots=slots;a.remaining=3;}return;}
 case 117:{const a=redAltar(s,owner,source);if(a){a.gbrRedCommand={};for(const side of seats)a.gbrRedCommand[side]={remaining:3,played:0,ids:s.players[side].hand.map(k=>k.instanceId)};refreshCommandMarks(s);}return;}
 case 118:if(phase==='DEATH'){for(let i=0;i<12;i++){const t=pick(s,all(s));if(t)b(t,1);resolveDeaths(s,e);}}else for(const m of sample(s,live(s,foe(owner)),3))b(r(m),1);return;
 case 119:if(departedSlot!==undefined)for(const m of getAdjacentMinions(p.board,departedSlot))h(r(m),3);return;
 case 124:{
  const remaining=Math.max(0,4-(self?.gbrRedValkarianDiscarded??0));if(self&&remaining&&p.hand.length&&!s.pendingBoardKeepChoice){s.pendingBoardKeepChoice={casterId:owner,playerId:owner,sourceInstanceId:source,casterCardId:c.id,outcome:'GBR_RED_VALKARIAN_HAND',limit:Math.min(remaining,p.hand.length),privateCards:p.hand.map(x=>({...x}))};syncActiveClockPlayer(s);}return;}
 case 125:repeatRandom(11,2);return;
 case 126:gbrRedGorvath(s,owner,source,c.id,phase==='DEATH'?4:2,e);return;
 case 131:resolveEffects(s,owner,c,source,undefined,e,0,[{type:'SET_TIME_OF_DAY',timeOfDay:'DAY',force:true}]);s.gbrRedSolarOwner=owner;for(const m of [...both(s),...seats.flatMap(side=>s.players[side].phasedOut.map(entry=>entry.minion))])gbrRedSolarBurn(s,m,e,owner);return;
 case 132:{
  const first=phase==='OWN'?owner:foe(owner);let index=0;
  // The marker is emitted for every slot, even an empty or immune slot; damage remains authoritative.
  for(const [side,pattern,order] of [[first,[1,3,6,12,6,3,1],[3,2,4,1,5,0,6]],[foe(first),[12,6,3,1,3,6,12],[0,6,1,5,2,4,3]]] as const){
   for(const i of order){
    const power=pattern[i]!;
    e.push({id:allocEventId(s),type:'INFERNAL_PILLAR_ERUPTED',playerId:owner,ownerId:side,cardId:c.id,instanceId:source,slotIndex:i,index:index++,power});
    const m=s.players[side].board[i];if(m)h(r(m),power);
   }
  }
  return;}
 case 133:s.gbrRedSolarWallUntil=s.turnNumber+2;return;
 case 134:offer(s,owner,c.id,source,['gbr-heads','gbr-tails'],e);return;
 case 135:{const k=(randomInt(s,6)+1) as 1|2|3|4|5|6;
  e.push({id:allocEventId(s),type:'SUN_DICE_ROLLED',playerId:owner,cardId:c.id,instanceId:source,face:k});
  if(k===1)for(const side of seats){const seat=s.players[side];while(seat.deck.length&&getCardDef(seat.deck[0]!.cardId).rarity==='LEGENDARY')drawCards(s,side,1,e);const top=seat.deck.shift();if(top)addCardToGraveyard(s,side,top,e,!!findCardDef(top.cardId)?.collectible);}
  else if(k===2)for(const side of seats)for(const t of sample(s,s.players[side].hand,2)){t.gbrRedExpiryTurn=s.turnNumber+4;t.gbrRedExpiryDamage=0;}
  else if(k===3){for(const side of seats)if(s.clock.remainingMs[side]>=180000)s.clock.remainingMs[side]-=180000;emitClockUpdated(s,e);}
  else if(k===4)allCreatures(4);else if(k===5)for(const m of both(s))boost(s,m,5,0,e);else for(const side of seats)h(hero(side),6);return;}
 case 136:if(phase==='BASE'){maxMana(s,owner,-10,e);return;}if(phase==='DEATH'){allCreatures(20);h(hero(owner),20);return;}
  if(p.field?.cardId===gbrRedId(136)){
   const m=pick(s,live(s,owner).filter(m=>isMonoRed(findCardDef(m.cardId))));if(!m)return;boost(s,m,4,4,e);boost(s,m,0,0,e,true,['HASTE','TRAMPLE']);gbrRedStoreSolarBurn(s,owner,3,e);}return;
 }
 throw new Error('Unknown GBR Red effect '+action);
}
export function isGbrRedHandChoice(outcome:string){return outcome==='GBR_RED_HAND_EXILE'||outcome==='GBR_RED_DISCARD_BUFF'||outcome==='GBR_RED_VALKARIAN_HAND';}
export function settleGbrRedHandChoice(s:GameState,owner:PlayerId,ids:string[],e:GameEvent[]){
 const pending=s.pendingBoardKeepChoice;if(!pending||!isGbrRedHandChoice(pending.outcome))throw new Error('Missing Red hand choice');
 const p=s.players[owner],chosen=p.hand.filter(k=>ids.includes(k.instanceId));if(chosen.length!==ids.length)throw new Error('Choose current hand cards');
 if(pending.outcome==='GBR_RED_HAND_EXILE'){for(const k of chosen)recordPermanentExile(s,owner,k);p.hand=p.hand.filter(k=>!ids.includes(k.instanceId));p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;}
 else if(pending.outcome==='GBR_RED_VALKARIAN_HAND'){
  const m=findMinionOnBoard(s,pending.sourceInstanceId)?.minion;
  if(!m||m.ownerId!==owner||m.cardId!==gbrRedId(124)||m.health<=0)throw new Error('Valkarian is no longer in play');
  const used=m.gbrRedValkarianDiscarded??0;
  if(chosen.length<1||chosen.length>4-used)throw new Error('Valkarian total lifetime discard limit is four');
  const hp=chosen.reduce((sum,k)=>sum+(findCardDef(k.cardId)?.cost??0),0);
  discard(s,owner,chosen,e);m.gbrRedValkarianDiscarded=used+chosen.length;boost(s,m,0,hp,e);
 }
 else {discard(s,owner,chosen,e);boost(s,findMinionOnBoard(s,pending.gbrRedTargetId??'')?.minion,4,0,e);}
 delete s.pendingBoardKeepChoice;
}
export function gbrRedOverheat(s:GameState,owner:PlayerId,c:CardDefinition,source:string,target:TargetRef|undefined,e:GameEvent[]){
 const m=findMinionOnBoard(s,source)?.minion,selected=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
 switch(c.id){
 case gbrRedId(16):boost(s,m,1,1,e);return;
 case gbrRedId(52):boost(s,m,0,2,e);return;
 case gbrRedId(54):boost(s,m,2,0,e,true);return;
 case gbrRedId(72):for(let i=0;i<4;i++){const t=pick(s,all(s));if(!t)break;hit(s,owner,source,c.id,t,2,e);resolveDeaths(s,e);}return;
 case gbrRedId(73):gainResource(s,owner,'RED',2,c.id,e);return;
 case gbrRedId(98):boost(s,selected,0,3,e);return;
 case gbrRedId(102):boost(s,selected,0,0,e,false,['HASTE']);return;
 case gbrRedId(125):boost(s,m,0,0,e,false,sample<Keyword>(s,['LIFELINK','VIGILANCE','REACH','UNTIRING'],2));return;
 }
}
export function gbrRedGorvath(s:GameState,owner:PlayerId,source:string,id:string,damage:number,e:GameEvent[]){
 const targets=all(s).filter(t=>t.kind!=='MINION'||t.instanceId!==source);for(const t of targets)hit(s,owner,source,id,t,damage,e);
 for(const t of targets)if(alive(s,t))burn(s,owner,t,damage/2,e);
}
export function gbrRedEntry(s:GameState,m:MinionInstance,e:GameEvent[]){
 if(m.cardId===gbrRedId(59)&&isCenterSlot(m.slotIndex)){m.gbrRedPositionBuff=true;boost(s,m,2,3,e);}
 if(m.cardId===gbrRedId(97)&&isFlankSlot(m.slotIndex)){m.gbrRedPositionBuff=true;boost(s,m,0,4,e);}
 if(s.players[m.ownerId].gbrRedMarkedSlots?.includes(m.slotIndex))burn(s,foe(m.ownerId),r(m),1,e);
 for(const {side,a} of altarEntries(s))if(a.cardId===gbrRedId(116)&&(a.remaining??0)>0&&a.gbrRedSide===m.ownerId&&a.gbrRedSlots?.includes(m.slotIndex))burn(s,side,r(m),1,e);
 if(s.gbrRedSolarOwner!==undefined)gbrRedSolarBurn(s,m,e);
}
export function gbrRedSolarBurn(s:GameState,m:MinionInstance,e:GameEvent[],castOwner?:PlayerId){
 if(s.gbrRedSolarOwner===undefined||s.timeOfDay!=='DAY'||m.health<=0)return;
 const active=seats.flatMap(side=>(s.players[side].altars??[]).filter(a=>a?.cardId===gbrRedId(131)).map(()=>side));
 const owners=castOwner?[castOwner]:active.length?active:[s.gbrRedSolarOwner];
 for(const owner of owners){
  const stack={sourcePlayerId:owner,ticksLeft:3,ownElapsedMs:0,opposingElapsedMs:0,permanent:true as const,gbrSolarLock:true as const};
  setBurnStacks(m.statuses,[...getBurnStacks(m.statuses,foe(m.ownerId)),stack],m.ownerId);
  e.push({id:allocEventId(s),type:'STATUS_APPLIED',sourcePlayerId:owner,target:r(m),status:'burn',amount:1,totalStacks:m.statuses.burn});
 }
}
export function gbrRedNight(s:GameState,e:GameEvent[]){
 if(s.gbrRedSolarOwner===undefined||s.timeOfDay==='DAY')return;
 delete s.gbrRedSolarOwner;
 for(const side of seats)for(const m of [...getBoardMinions(s.players[side]),...s.players[side].phasedOut.map(x=>x.minion)]){
  const prior=getBurnStacks(m.statuses,foe(side)),next=prior.filter(k=>!k.gbrSolarLock),amount=prior.length-next.length;
  if(amount){setBurnStacks(m.statuses,next,side);e.push({id:allocEventId(s),type:'STATUS_REMOVED',sourcePlayerId:side,target:r(m),status:'burn',amount,totalStacks:m.statuses.burn});}
 }
}
export function gbrRedStartTurn(s:GameState,owner:PlayerId,e:GameEvent[]){
 const p=s.players[owner];
 advanceRedAltars(s,owner,e);
 if(s.winner)return;
 if(p.field?.cardId===gbrRedId(136)){p.field.gbrRedStoredBurn=Math.max(0,(p.field.gbrRedStoredBurn??0)-1);}
 if(p.gbrRedClosingFlames!==undefined){const step=p.gbrRedClosingFlames,slots=[[0,6],[1,5],[2,4],[3]][step];if(slots){const locks={...p.slotLockedThroughTurn};for(const slot of slots){locks[slot]=s.turnNumber;const m=p.board[slot];if(m)hit(s,foe(owner),gbrRedId(114),gbrRedId(114),r(m),step===3?6:3,e);}p.slotLockedThroughTurn=locks;}if(step>=3)delete p.gbrRedClosingFlames;else p.gbrRedClosingFlames=step+1;}
 for(const [slot,value] of Object.entries(p.gbrRedRaySlots??{}))if(value){const m=p.board[Number(slot)];if(!m)delete p.gbrRedRaySlots![Number(slot)];else hit(s,foe(owner),gbrRedId(103),gbrRedId(103),r(m),3,e);}
 if(p.gbrRedMarkedTurns!==undefined){if(p.gbrRedMarkedTurns<=0){delete p.gbrRedMarkedTurns;delete p.gbrRedMarkedSlots;}else p.gbrRedMarkedTurns--;}
 for(const m of live(s,owner)){
  if(m.cardId===gbrRedId(97)){
   if(p.field)m.gbrRedNoFieldTurns=0;
   else if((m.gbrRedNoFieldTurns=(m.gbrRedNoFieldTurns??0)+1)>=3){resolveDeaths(s,e,new Set([m.instanceId]));continue;}
  }
  if(s.gbrRedSolarOwner!==undefined)gbrRedSolarBurn(s,m,e);
  if(m.gbrRedAfterburnDone||m.enteredBoardAtTurn===undefined||m.enteredBoardAtTurn>=s.turnNumber)continue;
  const n=Number(m.cardId.startsWith('gbr-v2-red-')?m.cardId.slice(-3):NaN);if(![14,55,58,93,94,126].includes(n))continue;
  m.gbrRedAfterburnDone=true;
  if(n===14)boost(s,m,2,1,e);
  else if(n===55){for(const other of both(s))if(other!==m)hit(s,owner,m.instanceId,m.cardId,r(other),1,e);}
  else if(n===58){boost(s,m,2,3,e);boost(s,m,0,0,e,true,['HASTE']);}
  else if(n===93)for(const other of live(s,foe(owner)))burn(s,owner,r(other),1,e);
  else if(n===94)for(const t of [...live(s,foe(owner)).map(r),hero(foe(owner))]){if(removeBurn(s,owner,t,e))hit(s,owner,m.instanceId,m.cardId,t,3,e);}
  else if(n===126)gbrRedGorvath(s,owner,m.instanceId,m.cardId,4,e);
  resolveDeaths(s,e);checkHeroDeath(s,e);if(s.winner)return;
 }
}
export function gbrRedCleanEmptyRay(s:GameState){
 for(const {a} of altarEntries(s))if(a.cardId===gbrRedId(103)&&a.gbrRedSide!==undefined&&a.gbrRedSlots?.length&&!s.players[a.gbrRedSide].board[a.gbrRedSlots[0]])a.remaining=0;
 for(const side of seats){const p=s.players[side];for(const slot of Object.keys(p.gbrRedRaySlots??{}))if(!p.board[Number(slot)])delete p.gbrRedRaySlots![Number(slot)];}
}
export function gbrRedSync(s:GameState,e:GameEvent[]){
 gbrRedNight(s,e);gbrRedCleanEmptyRay(s);
 for(const side of seats)for(const m of live(s,side)){
  if(m.cardId===gbrRedId(25)&&!m.gbrRedThresholdBuff&&getEffectiveCreatureStats(s,m).attack>8){m.gbrRedThresholdBuff=true;boost(s,m,0,2,e);}
  if(m.cardId===gbrRedId(59)&&!m.gbrRedPositionBuff&&isCenterSlot(m.slotIndex)){m.gbrRedPositionBuff=true;boost(s,m,2,3,e);}
  if(m.cardId===gbrRedId(97)&&!m.gbrRedPositionBuff&&isFlankSlot(m.slotIndex)){m.gbrRedPositionBuff=true;boost(s,m,0,4,e);}
  if(m.gbrRedInfernoDone||!emberInferno(s,side))continue;
  if(m.cardId===gbrRedId(94)){m.gbrRedInfernoDone=true;boost(s,m,0,0,e,false,['HASTE']);}
  else if(m.cardId===gbrRedId(126)){m.gbrRedInfernoDone=true;gbrRedGorvath(s,side,m.instanceId,m.cardId,2,e);resolveDeaths(s,e);checkHeroDeath(s,e);}
 }
}
const valkarianWave=new WeakSet<GameState>();
export function gbrRedHeroHpLoss(s:GameState,owner:PlayerId,loss:number,e:GameEvent[]){
 if(loss>0&&live(s,owner).some(m=>m.cardId===gbrRedId(124)))gainArmor(s,owner,hero(owner),loss,e);
}
export function gbrRedAfterDamage(s:GameState,_sourceId:string|undefined,victim:MinionInstance|undefined,_target:TargetRef,dealt:number,e:GameEvent[],received=dealt){
 if(received>0&&victim?.cardId===gbrRedId(124)&&!valkarianWave.has(s)){
  valkarianWave.add(s);
  try{for(const m of both(s)){if(isMonoRed(findCardDef(m.cardId)))applyStatus(s,victim.ownerId,r(m),'moltenArmor',1,e);else hit(s,victim.ownerId,victim.instanceId,victim.cardId,r(m),1,e);}}
  finally{valkarianWave.delete(s);}
 }
 if(dealt<=0)return;
 if(victim?.cardId===gbrRedId(96)){
  const target=pick(s,live(s,foe(victim.ownerId)).map(r))??hero(foe(victim.ownerId));
  hit(s,victim.ownerId,victim.instanceId,victim.cardId,target,3,e);
 }
}
export function gbrRedCommandLethal(s:GameState,e:GameEvent[]){for(const m of both(s))boost(s,m,-2,0,e);}
export function gbrRedExpiry(s:GameState,active:PlayerId,e:GameEvent[]){
 const p=s.players[active];
 const expire=(k:CardInstance)=>k.gbrRedExpiryTurn!==undefined&&k.gbrRedExpiryTurn<=s.turnNumber;
 for(const zone of ['hand','deck'] as const){
  const expired=p[zone].filter(expire);if(!expired.length)continue;p[zone]=p[zone].filter(k=>!expire(k));
  p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
  for(const k of expired){if(k.gbrRedExpiryExile){recordPermanentExile(s,active,k,false);}else if(k.gbrRedExpiryDamage){addCardToGraveyard(s,active,k,e,!!getCardDef(k.cardId).collectible);hit(s,active,k.instanceId,gbrRedId(110),hero(active),k.gbrRedExpiryDamage,e);}else discard(s,active,[k],e);}
 }
 if(!altarEntries(s).some(({a})=>a.cardId===gbrRedId(117))&&p.gbrRedCommandExpires!==undefined&&--p.gbrRedCommandExpires<=0){discard(s,active,p.hand.filter(k=>k.gbrRedCommandMark),e);const doomed=p.deck.filter(k=>k.gbrRedCommandMark);p.deck=p.deck.filter(k=>!k.gbrRedCommandMark);for(const k of doomed)addCardToGraveyard(s,active,k,e,!!findCardDef(k.cardId)?.collectible);delete p.gbrRedCommandExpires;delete p.gbrRedCommandPlayed;}
}
export function gbrRedPlayed(s:GameState,side:PlayerId,c:CardInstance){
 const sources=altarEntries(s);for(const {side:owner,a} of sources){
  if(owner===side&&a.gbrRedDrawIds?.includes(c.instanceId))a.gbrRedDrawIds=a.gbrRedDrawIds.filter(id=>id!==c.instanceId);
  const q=a.gbrRedCommand?.[side];if(!q||q.remaining<=0||!q.ids.includes(c.instanceId))continue;
  q.ids=q.ids.filter(id=>id!==c.instanceId);if(++q.played>=3){q.remaining=0;q.ids=[];}
 }
 if(sources.some(({a})=>a.cardId===gbrRedId(117))){delete c.gbrRedCommandMark;refreshCommandMarks(s);return;}
 if(!c.gbrRedCommandMark)return;const p=s.players[side];if(p.gbrRedCommandExpires===undefined)return;
 p.gbrRedCommandPlayed=(p.gbrRedCommandPlayed??0)+1;
 if(p.gbrRedCommandPlayed>=3){for(const zone of ['hand','deck'] as const)for(const k of p[zone])delete k.gbrRedCommandMark;delete p.gbrRedCommandExpires;delete p.gbrRedCommandPlayed;}
}
export function gbrRedCombatAllowed(s:GameState,m:MinionInstance,e:GameEvent[]):boolean{
 if(s.gbrRedSolarWallUntil===undefined||s.turnNumber>s.gbrRedSolarWallUntil)return true;
 const hp=getEffectiveCreatureStats(s,m).health,start=e.length;boost(s,m,-4,-Math.min(4,Math.max(0,hp-1)),e);
 const canceled=getEffectiveCreatureStats(s,m).health<=1;
 // Mark only the real MINION_BUFFED event emitted by this wall, never infer from stat values.
 const penalty=e.slice(start).find(ev=>ev.type==='MINION_BUFFED'&&ev.targetInstanceId===m.instanceId);
 if(penalty?.type==='MINION_BUFFED')penalty.solarWall={canceled};
 if(canceled){setCreatureTapped(s,m.ownerId,m,false,e);return false;}return true;
}
export function gbrRedPlayRequirement(s:GameState,side:PlayerId,card:CardDefinition):string|undefined{
 const p=s.players[side],n=card.id.startsWith('gbr-v2-red-')?Number(card.id.slice(-3)):0;
 switch(n){
  case 66:if(p.hand.length<3)return 'Discard two other cards';break;
  case 73:if(p.graveyard.filter(k=>isMonoRed(findCardDef(k.cardId))).length<4)return 'Need four mono-Red graveyard cards';break;
  case 75:if(p.graveyard.filter(k=>findCardDef(k.cardId)?.emberMoltenArmor).length<4)return 'Need four Molten Armor cards in graveyard';break;
  case 77:if(p.hero.armor<8)return 'Need eight hero armor';break;
  case 95:if(p.board.some(m=>m?.cardId===card.id))return 'Only one Obsidian Flame Thief per side';break;
  case 104:case 110:if(!p.field)return 'Requires your own Field';break;
  case 111:if(p.graveyard.filter(k=>{const d=findCardDef(k.cardId);return d?.type==='CREATURE'&&d.keywords.includes('HASTE');}).length<7)return 'Need seven Haste creatures in graveyard';break;
 }
 return;
}
