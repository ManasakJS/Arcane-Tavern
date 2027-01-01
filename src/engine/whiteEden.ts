import {noteTofuDiscard} from './tofuCampaign';
import {manaCapFor} from './mana';
import {findCardDef} from './cardRegistry';
import {addCardToGraveyard, allocEventId, allocInstanceId, applyDamage, bounceCreature, buffCreature,
  drawCards, emitManaUpdated, exileCreature, moveCreatureToOwnGraveyard, findMinionOnBoard, healTarget, removeCreatureFromCombatTracking, syncActiveClockPlayer, emitClockUpdated} from './effects';
import type {GameEvent} from './events';
import {recordPermanentExile} from './grayTimeline';
import {withInstanceManaCost} from './mana';
import {getBoardMinions,getEffectiveCreatureStats} from './positioning';
import {nextInt,shuffleWithRng} from './rng';
import {type CardDefinition,type CardInstance,type GameState,type ManaColor,type PlayerId,type TargetRef} from './types';
import {getOpponentId} from './validation';

export type EdenAction = 'EDICT'|'DRAW_CHEF'|'GRANT_HASTE'|'COOK_POT'|'COOK_KITCHEN'|'CREATE_COOKWARE'|
  'RETURN_TOFU'|'SWAP_TOFU'|'SCATTER'|'BRING_HOME'|'DOUBLE_MENU'|'DISCARD_TWO'|'ANGRY_TOFU'|'SULK'|'FAREWELL'|
  'REFRESH_MANA'|'RANDOM_MAX'|'BURNT_DEBUFF'|'FRIED_RICE'|'RAQUEL'|'POST_OFFICE'|'GARDEN_RELEASE'|'ARCHANGEL_ORDER';
export type EdenHandChoice='EDEN_POT'|'EDEN_DOUBLE'|'EDEN_DISCARD';
export const edenId=(row:number)=>'dec13-eden-'+String(row-4).padStart(3,'0');
export const EDEN_LETTER=edenId(37), EDEN_GARDEN=edenId(43), EDEN_BURNT=edenId(34);
const TOFU_MENU=Array.from({length:7},(_,i)=>edenId(22+i));
const LEGENDARY_MENU=['tofu-campaign-012','tofu-campaign-013','tofu-campaign-014','tofu-campaign-015'];
const MANA_COLORS:ManaColor[]=['WHITE','BLUE','RED','GREEN','YELLOW','BLACK','GRAY'];
export const isTofu=(id:string)=>findCardDef(id)?.name.includes('เต้าหู้')===true;
const isTofuCreature=(id:string)=>findCardDef(id)?.type==='CREATURE'&&isTofu(id);
export const isEdenHandChoice=(mode:string):mode is EdenHandChoice=>mode==='EDEN_POT'||mode==='EDEN_DOUBLE'||mode==='EDEN_DISCARD';
export const edenBlocksCard=(s:GameState,owner:PlayerId,id:string)=>s.players[owner].edenTofuBanned===true&&isTofu(id);
const roll=(s:GameState,cap:number)=>{const r=nextInt(s.rngState,cap);s.rngState=r.nextState;return r.value;};
const random=<T>(s:GameState,pool:readonly T[])=>pool.length?pool[roll(s,pool.length)]:undefined;
const shuffled=<T>(s:GameState,arr:T[])=>{const r=shuffleWithRng(arr,s.rngState);s.rngState=r.nextState;return r.items;};
const fresh=(s:GameState,cardId:string):CardInstance=>({instanceId:allocInstanceId(s),cardId});
const addHand=(s:GameState,owner:PlayerId,cardId:string)=>{if(!edenBlocksCard(s,owner,cardId))s.players[owner].hand.push(fresh(s,cardId));};
const touch=(s:GameState,owner:PlayerId)=>{const p=s.players[owner];p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;};
const discount=(c:CardInstance,color:ManaColor,n:number)=>{c.coloredManaDiscount={...c.coloredManaDiscount,[color]:(c.coloredManaDiscount?.[color]??0)+n};};
const hero=(playerId:PlayerId):TargetRef=>({kind:'HERO',playerId});
const notifyHero=(s:GameState,playerId:PlayerId,events:GameEvent[])=>{
  const {hp,maxHp}=s.players[playerId].hero;
  events.push({id:allocEventId(s),type:'HERO_HP_RESET',playerId,hp,maxHp});
};
const syncGrave=(s:GameState,playerId:PlayerId,events:GameEvent[])=>{
  const grave=s.players[playerId].graveyard;
  events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId,count:grave.length});
};
type Cookware = 'pan'|'pot'|'kitchen';
export function edenCookingOutcome(kind:Cookware,chefs:number,chance:number){
  const legendary=Math.min(100,1+25*chefs);
  if(chance<legendary)return 'legendary';
  const total=100-legendary;
  const rice=kind==='pot'?Math.min(1,total):Math.max(0,total-9);
  const burnt=Math.min(kind==='pot'?8:kind==='pan'?5:0,total-rice);
  if(chance<legendary+rice)return 'rice';
  if(chance>=100-burnt)return 'burnt';
  return 'menu';
}
function cook(s:GameState,owner:PlayerId,kind:Cookware){
  const chefs=getBoardMinions(s.players[owner]).filter(m=>m.cardId===edenId(10)&&!m.myrSeal).length;
  for(let i=0;i<2;i++){
    const outcome=edenCookingOutcome(kind,chefs,roll(s,100));
    const menu=outcome==='legendary'?random(s,LEGENDARY_MENU)!:outcome==='rice'?edenId(33):outcome==='burnt'?EDEN_BURNT:
      random(s,kind==='kitchen'?[...TOFU_MENU,EDEN_BURNT]:TOFU_MENU)!;
    addHand(s,owner,menu);
  }
}
export function edenHandCandidates(s:GameState,owner:PlayerId,mode:EdenHandChoice):CardInstance[]{
  return s.players[owner].hand.filter(c=>mode==='EDEN_DISCARD'||
    (mode==='EDEN_POT'?isTofu(c.cardId):TOFU_MENU.includes(c.cardId)));
}
export function edenHandBounds(s:GameState,owner:PlayerId,mode:EdenHandChoice){
  const length=edenHandCandidates(s,owner,mode).length;
  if(mode==='EDEN_POT')return length>=4?{min:4,max:4}:{min:0,max:0};
  const count=Math.min(mode==='EDEN_DOUBLE'?1:2,length);
  return {min:count,max:count};
}
export function validEdenHandChoice(s:GameState,owner:PlayerId,mode:EdenHandChoice,ids:unknown):ids is string[]{
  const {min,max}=edenHandBounds(s,owner,mode), valid=new Set(edenHandCandidates(s,owner,mode).map(c=>c.instanceId));
  return Array.isArray(ids)&&ids.length>=min&&ids.length<=max&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&valid.has(id));
}
export function settleEdenHandChoice(s:GameState,owner:PlayerId,mode:EdenHandChoice,ids:string[],events:GameEvent[]){
  const p=s.players[owner], chosen=new Set(ids), cards=p.hand.filter(c=>chosen.has(c.instanceId));
  delete s.pendingDrawHandChoice;
  if(mode==='EDEN_DOUBLE'){
    for(const c of cards)c.edenDoubleThroughTurn=s.turnNumber;
  }else{
    p.hand=p.hand.filter(c=>!chosen.has(c.instanceId));
    if(cards.length)touch(s,owner);
    if(mode==='EDEN_POT'){
      for(const c of cards)recordPermanentExile(s,owner,c);
      if(cards.length===4)cook(s,owner,'pot');
    }else{
      for(const c of cards){addCardToGraveyard(s,owner,c,events,findCardDef(c.cardId)?.collectible===true);noteTofuDiscard(s,owner,c,events);}
    }
  }
  events.push({id:allocEventId(s),type:'DRAW_HAND_CHOICE_RESOLVED',playerId:owner,destination:mode,...(mode==='EDEN_DISCARD'&&{discardedCount:cards.length})});
  syncActiveClockPlayer(s);
}
function offerChoice(s:GameState,owner:PlayerId,mode:EdenHandChoice,sourceInstanceId:string,events:GameEvent[]){
  if(s.pendingDrawHandChoice||s.pendingBoardKeepChoice||edenHandBounds(s,owner,mode).max===0)return;
  s.pendingDrawHandChoice={playerId:owner,sourceInstanceId,destination:mode};
  syncActiveClockPlayer(s);emitClockUpdated(s,events);
}
export function bankEdenHealing(s:GameState,owner:PlayerId,id:string|undefined,actual:number){
  const field=s.players[owner].field;
  if(field?.cardId!==EDEN_GARDEN||id===EDEN_GARDEN||actual<2)return;
  field.edenGardenStoredHealing=Math.min(80,(field.edenGardenStoredHealing??0)+Math.floor(actual/2));
}
export function resolveEdenEffect(s:GameState,owner:PlayerId,cardDef:CardDefinition,source:string,target:TargetRef|undefined,events:GameEvent[],action:EdenAction){
  const p=s.players[owner],opponent=getOpponentId(owner),enemy=s.players[opponent];
  const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
  switch(action){
    case 'EDICT': {
      if(p.hero.hp>=15)return;
      healTarget(s,owner,cardDef.id,hero(owner),30,events);
      for(const c of p.hand){
        const def=findCardDef(c.cardId);
        if(!def||(def.manaCost.colored.WHITE??0)===0)continue;
        const colors=Object.entries(withInstanceManaCost(def,c,s,owner).manaCost.colored).filter(([,n])=>(n??0)>0).map(([color])=>color as ManaColor);
        const color=random(s,colors);
        if(color)discount(c,color,6);
      }
      return;
    }
    case 'DRAW_CHEF':{
      const c=random(s,p.deck.filter(c=>findCardDef(c.cardId)?.name.includes('พ่อครัว')&&!edenBlocksCard(s,owner,c.cardId)));
      if(c){p.deck=p.deck.filter(it=>it.instanceId!==c.instanceId);p.hand.push(c);touch(s,owner);}
      return;
    }
    case 'GRANT_HASTE':
      if(m?.ownerId===owner&&isTofu(m.cardId)&&!m.keywords.includes('HASTE')&&!findCardDef(m.cardId)?.whiteAurelia){
        m.keywords.push('HASTE');
        buffCreature(s,m,0,0,false,undefined,events);
      }
      return;
    case 'CREATE_COOKWARE': addHand(s,owner,random(s,[edenId(8),edenId(9)])!);return;
    case 'COOK_KITCHEN':cook(s,owner,cardDef.id===edenId(8)?'pan':'kitchen');return;
    case 'COOK_POT':offerChoice(s,owner,'EDEN_POT',source,events);return;
    case 'DOUBLE_MENU':offerChoice(s,owner,'EDEN_DOUBLE',source,events);return;
    case 'DISCARD_TWO':offerChoice(s,owner,'EDEN_DISCARD',source,events);return;
    case 'RETURN_TOFU':{
      if(m?.ownerId!==owner||!isTofuCreature(m.cardId))return;
      p.board[m.slotIndex]=null;
      removeCreatureFromCombatTracking(s,m.instanceId);
      const {instanceId,cardId,coloredManaDiscount,fixedManaPip,activatedUseCount}=m;
      p.deck=shuffled(s,[...p.deck,{instanceId,cardId,coloredManaDiscount,fixedManaPip,activatedUseCount}]);touch(s,owner);
      events.push({id:allocEventId(s),type:'CREATURE_LEFT_BOARD',ownerId:owner,instanceId,cardId,destination:'DECK_SHUFFLE'});
      drawCards(s,owner,3,events);
      return;
    }
    case 'SWAP_TOFU':{
      if(m?.ownerId!==owner||!isTofuCreature(m.cardId))return;
      const stats=getEffectiveCreatureStats(s,m);
      buffCreature(s,m,stats.health-stats.attack,stats.attack-stats.health,true,undefined,events);
      return;
    }
    case 'SCATTER':{
      const candidates=shuffled(s,p.deck.filter(c=>isTofuCreature(c.cardId)));
      const selected=candidates.slice(0,roll(s,10)+1),ids=new Set(selected.map(c=>c.instanceId));
      p.deck=p.deck.filter(c=>!ids.has(c.instanceId));if(ids.size)touch(s,owner);
      const ownCount=roll(s,selected.length+1);
      selected.forEach((c,i)=>addCardToGraveyard(s,owner,c,events,false,i<ownCount?owner:opponent));
      return;
    }
    case 'BRING_HOME':{
      const own=shuffled(s,p.graveyard.filter(c=>isTofuCreature(c.cardId))).slice(0,2);
      const theirs=shuffled(s,enemy.graveyard.filter(c=>isTofuCreature(c.cardId))).slice(0,roll(s,4)+1);
      const take=[...own,...theirs].filter(c=>!edenBlocksCard(s,owner,c.cardId));
      const ids=new Set(take.map(c=>c.instanceId));
      if(!ids.size)return;
      p.graveyard=p.graveyard.filter(c=>!ids.has(c.instanceId));enemy.graveyard=enemy.graveyard.filter(c=>!ids.has(c.instanceId));
      p.deck=shuffled(s,[...p.deck,...take.map(({graveyardOriginalOwnerId:_,...card})=>card)]);touch(s,owner);
      syncGrave(s,owner,events);syncGrave(s,opponent,events);if(theirs.length)drawCards(s,owner,1,events);
      return;
    }
    case 'ANGRY_TOFU':{
      const victims=getBoardMinions(p).filter(c=>isTofuCreature(c.cardId)&&c.edenAttackLoweredFrom!==undefined&&getEffectiveCreatureStats(s,c).attack<c.edenAttackLoweredFrom);
      if(victims.length!==1)return;
      const victim=victims[0]!,atk=getEffectiveCreatureStats(s,victim).attack;
      moveCreatureToOwnGraveyard(s,victim,events);
      applyDamage(s,owner,source,cardDef.id,hero(opponent),Math.ceil(atk/2),events);
      applyDamage(s,owner,source,cardDef.id,hero(owner),Math.floor(atk/2),events);
      return;
    }
    case 'BURNT_DEBUFF': if(m?.ownerId===owner)buffCreature(s,m,-5,-5,false,undefined,events);return;
    case 'SULK': if(roll(s,100)<80)bounceCreature(s,source,events);return;
    case 'FAREWELL':{
      const counted=new Set<string>();
      const remove=(zone:PlayerId,c:CardInstance)=>{
        if(!isTofuCreature(c.cardId)||(c.graveyardOriginalOwnerId??zone)!==owner)return true;
        if(!counted.has(c.instanceId)){recordPermanentExile(s,zone,c);counted.add(c.instanceId);}
        return false;
      };
      p.hand=p.hand.filter(c=>remove(owner,c));p.deck=p.deck.filter(c=>remove(owner,c));
      p.graveyard=p.graveyard.filter(c=>remove(owner,c));enemy.graveyard=enemy.graveyard.filter(c=>remove(opponent,c));
      for(const live of getBoardMinions(p).filter(c=>isTofuCreature(c.cardId))){
        if(!counted.has(live.instanceId)){exileCreature(s,live.instanceId,events);counted.add(live.instanceId);}
      }
      p.phasedOut=p.phasedOut.filter(entry=>remove(owner,entry.minion));
      p.edenTofuBanned=true;
      if(counted.size){
        touch(s,owner);syncGrave(s,owner,events);syncGrave(s,opponent,events);
        p.hero.maxHp+=counted.size;notifyHero(s,owner,events);
        healTarget(s,owner,cardDef.id,hero(owner),counted.size,events);
      }
      return;
    }
    case 'REFRESH_MANA':case 'FRIED_RICE': {
      const max=Math.max(...Object.values(p.maxManaPool));if(max<=0){if(action==='FRIED_RICE')events.push({id:allocEventId(s),type:'FRIED_RICE_RESOLVED',playerId:owner,instanceId:source,color:null,amount:0});return;}
      const color=random(s,MANA_COLORS.filter(c=>p.maxManaPool[c]===max));
      if(!color)return;
      if(action==='REFRESH_MANA'){
        p.manaPool[color]=Math.max(p.manaPool[color],Math.min(p.maxManaPool[color],p.manaPool[color]+2));
      }else {const gain=roll(s,4)+1;p.manaPool[color]+=gain;p.edenTemporaryMana={...p.edenTemporaryMana,[color]:(p.edenTemporaryMana?.[color]??0)+gain};events.push({id:allocEventId(s),type:'FRIED_RICE_RESOLVED',playerId:owner,instanceId:source,color,amount:gain});}
      emitManaUpdated(s,owner,events);return;
    }
    case 'RANDOM_MAX': {
      const color=random(s,MANA_COLORS.filter(c=>p.maxManaPool[c]<manaCapFor(p,c)));if(!color)return;
      p.maxManaPool[color]++;emitManaUpdated(s,owner,events);return;
    }
    case 'RAQUEL':{
      const first=p.hero.hp>enemy.hero.hp?owner:p.hero.hp<enemy.hero.hp?opponent:undefined;
      if(first)drawCards(s,first,4,events);
      const total=Math.max(0,p.hero.hp)+Math.max(0,enemy.hero.hp);
      for(const side of [owner,opponent]){
        const ph=s.players[side].hero;
        ph.hp=side===first?Math.ceil(total/2):Math.floor(total/2);
        ph.maxHp=Math.max(ph.maxHp,ph.hp);notifyHero(s,side,events);
        for(const creature of getBoardMinions(s.players[side])){
          if(findCardDef(creature.cardId)?.rarity==='LEGENDARY')continue;
          const before=getEffectiveCreatureStats(s,creature);
          creature.edenStatsLocked=true;
          creature.attack=creature.health=creature.maxHealth=4;
          creature.tempAttackBonus=creature.tempHealthBonus=0;
          creature.combatHealthBonus=undefined;
          creature.expireGrantedHealth=undefined;
          events.push({id:allocEventId(s),type:'MINION_BUFFED',playerId:side,
            targetInstanceId:creature.instanceId,attackDelta:4-before.attack,healthDelta:4-before.maxHealth,
            newAttack:4,newHealth:4,newMaxHealth:4});
        }
      }
      return;
    }
    case 'POST_OFFICE':{
      for(const [side,count] of [[owner,4],[opponent,2]] as const){
        const recipient=s.players[side];
        recipient.deck=shuffled(s,[...recipient.deck,...Array.from({length:count},()=>fresh(s,EDEN_LETTER))]);
        touch(s,side);
      }
      return;
    }
    case 'GARDEN_RELEASE':{
      const field=p.field;if(field?.cardId!==EDEN_GARDEN)return;
      const eligible=p.hand.filter(c=>{
        const def=findCardDef(c.cardId);return def&&(withInstanceManaCost(def,c,s,owner).manaCost.colored.WHITE??0)>0;
      });
      const c=random(s,eligible);if(c)discount(c,'WHITE',2);
      const amount=Math.min(field.edenGardenStoredHealing??0,roll(s,4)+1);
      if(amount<=0)return;
      const prior=p.hero.hp;
      healTarget(s,owner,EDEN_GARDEN,hero(owner),amount,events);
      field.edenGardenStoredHealing=Math.max(0,(field.edenGardenStoredHealing??0)-Math.max(0,p.hero.hp-prior));
      return;
    }
    case 'ARCHANGEL_ORDER':
      for(const creature of getBoardMinions(p)){
        const base=getEffectiveCreatureStats(s,creature).attack;
        if(isTofu(creature.cardId)&&base>0)creature.edenAttackLoweredFrom??=base;
        const prior=creature.turnAttackReduction?.turnNumber===s.turnNumber?creature.turnAttackReduction.amount:0;
        creature.turnAttackReduction={turnNumber:s.turnNumber,amount:prior+6};
        buffCreature(s,creature,0,0,true,findCardDef(creature.cardId)?.whiteAurelia?undefined:['FLYING'],events);
      }
  }
}
