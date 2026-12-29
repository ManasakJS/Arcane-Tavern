import {LEVIATHAN_ID,leviathanQuota} from './glojoConfirmed';
import {manaCapFor} from './mana';
import { findCardDef,getCardDef } from './cardRegistry';
import { allocEventId,allocInstanceId,applyDamage,applyStatus,addCardToGraveyard,drawCards,emitManaUpdated,findMinionOnBoard,resolveDeaths,resolveEffects,spendSupplementalResource,placeMinionInSlot,chooseFreeBoardSlot,setCreatureTapped } from './effects';
import { getEffectiveCreatureStats,getBoardMinions,getFreeBoardSlots } from './positioning';
import { nextInt,shuffleWithRng } from './rng';
import { isFrozen,type ActivatedAbility,type CardDefinition,type CardEffect,type CardInstance,type FieldInstance,type GameState,type PlayerId,type TargetRef } from './types';
import { getOpponentId,getTargetRejectionReason,getValidTargetsForRequirement,hasKeyword } from './validation';
import { getWhiteZone } from './whiteTime';
import { recordPermanentExile } from './grayTimeline';
import type { GameEvent } from './events';

const F=(n:number)=>'dec13-frost-'+String(n).padStart(3,'0');
export const FROST_QINGLING=F(1), FROST_ACADEMY=F(2),FROST_AVATAR_RITUAL=F(16);
export const FROST_WATER_KNIFE='dec11-blue-046', FROST_ICE_KNIFE=F(21), FROST_WATER_SWORD='dec12-blue-021';
export const FROST_BLADE_IDS=[FROST_WATER_KNIFE,FROST_ICE_KNIFE,FROST_WATER_SWORD] as const;
const ALL_BLADES=new Set<string>(FROST_BLADE_IDS);
export const FROST_COMBO_RECIPES: readonly [string,string,string][]=[
  ['ccr-blue-124','ccr-blue-133','ccr-blue-139'],
  ['ccr-blue-132','ccr-blue-125','ccr-blue-140'],
  ['ccr-blue-033','ccr-blue-034','ccr-blue-059'],
  ['ccr-blue-049','ccr-blue-050','ccr-blue-056'],
  ['ccr-blue-096','ccr-blue-097','ccr-blue-103'],
  ['gbr-v2-blue-100','gbr-v2-blue-101','gbr-v2-blue-102'],
  [F(4),F(5),F(6)],['dec12-blue-018',F(10),F(11)],['dec12-blue-019',F(18),F(19)],['dec12-blue-023',F(22),F(23)],
];
const COMBOS = FROST_COMBO_RECIPES;
export const FROST_COMBO_PARTS=new Set(COMBOS.flatMap(([a,b])=>[a,b]));
export type FrostAction='SECRET_MANUAL'|'TRAIN'|'FREE_BLADES'|'STONE_SCHEDULE'|'STONE_START'|'SEARCH_COMBO'|'VOLLEY'|'DUAL_EDGE'|'KNIFE_RAIN_BOTH'|'RAIN'|'AVATARS'|'MASTER_ETB'|'KNIFE'|'SPEED'|'QINGLING'|'ACADEMY';
export type FrostMode='FREEZE'|'MIXED'|'MIX_FROZEN'|'WATER_DAMAGE';
type FrostEffect=Extract<CardEffect,{type:'FROST_WAVE'}>;

export function combineFrostHand(state:GameState, owner:PlayerId, discountFor?:string):void {
  const p=state.players[owner];
  for(const [a,b,into] of COMBOS) {
    for (;;) {
      const i=p.hand.findIndex(c=>c.cardId===a);const j=p.hand.findIndex(c=>c.cardId===b);
      if(i<0||j<0)break;
      const plate:CardInstance={cardId:into,instanceId:allocInstanceId(state)};
      if(p.hand[i].instanceId===discountFor||p.hand[j].instanceId===discountFor) {
        const color=getCardDef(into).colors[0]!;
        plate.coloredManaDiscount={[color]:1};
      }
      p.hand[Math.min(i,j)]=plate;
      p.hand.splice(Math.max(i,j),1);
    }
  }
}

export function getFrostAbilityCost(ability:ActivatedAbility, source:FieldInstance|{activatedUseCount?:number;diveState?:{level:'DEEP'|'ABYSSAL'}}) {
  if(ability.id===LEVIATHAN_ID+'-tap'){
    const q=leviathanQuota('diveState'in source?source:undefined);
    return {colored:{BLUE:q===4?0:q===2?4:8},generic:0};
  }
  if(ability.id==='gbr-blue-school')return {colored:{BLUE:Math.min(24,2+(source.activatedUseCount??0)*3)},generic:0};
  if(ability.id!=='frost-arcane-academy')return undefined;
  return {colored:{BLUE:Math.min(20,2+(source.activatedUseCount??0)*3)},generic:0};
}

export function hasFrostBladeInHand(state:GameState,owner:PlayerId):boolean {
  return state.players[owner].hand.some(c=>ALL_BLADES.has(c.cardId));
}

export function getFrostAvatarOptions(state:GameState,owner:PlayerId):number[] {
  const p=state.players[owner];
  const choices:number[]=[];
  const cap=Math.min(3,Math.floor(p.maxManaPool.BLUE/4),getFreeBoardSlots(p).length);
  for(let count=1;count<=cap;count++) {
    for(let drops=1;drops<=Math.min(6,p.resources.BLUE);drops++) choices.push((count-1)*6+drops);
  }
  return choices;
}

export function enterFrostAcademy(state:GameState,owner:PlayerId,events:GameEvent[]) {
  const p=state.players[owner];
  if(p.field?.cardId!==FROST_ACADEMY)return;
  const bonus=Math.min(2,manaCapFor(p,'BLUE')-p.maxManaPool.BLUE);
  p.field.frostMaxManaBonus=bonus;
  p.maxManaPool.BLUE+=bonus;
  // Like most max-mana growth effects, aura increases capacity, not current mana.
  if(bonus)emitManaUpdated(state,owner,events);
}

export function leaveFrostAcademy(state:GameState,owner:PlayerId,field:FieldInstance,events:GameEvent[]) {
  if(field.cardId!==FROST_ACADEMY||!field.frostMaxManaBonus)return;
  resolveEffects(state,owner,getCardDef(field.cardId),field.instanceId,undefined,events,0,
    [{type:'MODIFY_COLOR_MAX_MANA',color:'BLUE',amount:-field.frostMaxManaBonus}]);
}

export function settleFrostStoneTurn(state:GameState, owner:PlayerId,events:GameEvent[]):void {
  const p=state.players[owner];const reward=p.frostStoneReward;
  if(!reward || reward.turn!==state.turnNumber)return;
  delete p.frostStoneReward;
  const spent=p.blueManaSpent??0;
  if(p.manaPool.BLUE>=2&&spent>reward.spentBefore) {
    resolveEffects(state,owner,getCardDef(F(7)),'frost-stone',undefined,events,0,
      [{type:'MODIFY_COLOR_MAX_MANA',color:'BLUE',amount:2*reward.rewards}]);
  }
  p.manaPool.BLUE=Math.max(0,p.manaPool.BLUE-Math.max(0,reward.temporary-(spent-reward.spentBefore)));
  emitManaUpdated(state,owner,events);
}

/** Resolve only the supplied snapshot of blades, once to grave per blade and without mana. */
export function castFrostKnives(s:GameState,side:PlayerId,blades:readonly CardInstance[],events:GameEvent[],repetitions=1):number {
  const p=s.players[side],opposite=getOpponentId(side),enemy=s.players[opposite];
  const dead=new Set<string>();
  const living=()=>getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(s,m).health>0);
  const choicesFor=(def:CardDefinition)=>getValidTargetsForRequirement(s,side,def.targetRequirement)
    .filter(t=>!getTargetRejectionReason(s,side,def,t)&&(t.kind==='HERO'?t.playerId===opposite:living().some(m=>m.instanceId===t.instanceId)));
  for(const blade of blades) {
    if(!p.hand.some(c=>c.instanceId===blade.instanceId))continue;
    const def=getCardDef(blade.cardId);
    if(!choicesFor(def).length)continue;
    p.hand=p.hand.filter(c=>c.instanceId!==blade.instanceId);
    let cast=false;
    for(let i=0;i<repetitions;i++){
      const choices=choicesFor(def);if(!choices.length||enemy.hero.hp<=0)break;
      const roll=nextInt(s.rngState,choices.length);s.rngState=roll.nextState;
      const target=choices[roll.value]!;
      if(!cast){events.push({id:allocEventId(s),type:'SPELL_CAST',playerId:side,instanceId:blade.instanceId,cardId:blade.cardId,target});cast=true;}
      const before=events.length;
      const doomed=resolveEffects(s,side,def,blade.instanceId,target,events);
      resolveDeaths(s,events,doomed);
      for(const event of events.slice(before))if(event.type==='MINION_DIED'&&event.ownerId===opposite)dead.add(event.instanceId);
    }
    if(cast)addCardToGraveyard(s,side,blade,events,false);
    else p.hand.push(blade);
    if(enemy.hero.hp<=0)break;
  }
  return dead.size;
}

export function resolveFrostEffect(
  state:GameState,owner:PlayerId,card:CardDefinition,source:string,target:TargetRef|undefined,events:GameEvent[],x:number,effect:FrostEffect,
):void {
  const p=state.players[owner];const opposite=getOpponentId(owner); const enemy=state.players[opposite];
  const enemyHero={kind:'HERO',playerId:opposite} as const;
  const ref=(instanceId:string)=>({kind:'MINION',instanceId}) as const;
  const living=()=>getBoardMinions(enemy).filter(m=>getEffectiveCreatureStats(state,m).health>0);
  const roll=(n:number)=>{const r=nextInt(state.rngState,n);state.rngState=r.nextState;return r.value;};
  const status=(target:TargetRef,key:'wet'|'freeze',amount:number)=>applyStatus(state,owner,target,key,amount,events);
  const dealt=(target:TargetRef,amount:number)=>applyDamage(state,owner,source,card.id,target,amount,events);
  const gen=(id:string,count:number,free=false)=>{
    for(let i=0;i<count;i++) p.hand.push({cardId:id,instanceId:allocInstanceId(state),...(free && {frostFreeCastTurn:state.turnNumber})});
  };
  const remove=(cards:CardInstance[],from:'hand'|'graveyard')=>{
    if(!cards.length)return;
    const ids=new Set(cards.map(c=>c.instanceId));
    p[from]=p[from].filter(c=>!ids.has(c.instanceId));
    if(from==='graveyard') {
      for(const c of cards)recordPermanentExile(state,owner,c);
      events.push({id:allocEventId(state),type:'GRAVEYARD_UPDATED',playerId:owner,count:p.graveyard.length,removedCardIds:cards.map(c=>c.cardId)});
    } else for(const c of cards)addCardToGraveyard(state,owner,c,events,false);
  };
  const hasState=(t:TargetRef,key:'freeze'|'wet')=>{
    const st=t.kind==='HERO'?state.players[t.playerId].hero.statuses:findMinionOnBoard(state,t.instanceId)?.minion.statuses;
    return !!st && (key==='freeze'?isFrozen(st):st.wet>0);
  };

  switch(effect.action) {
    case 'SECRET_MANUAL': {
      const actual=drawCards(state,owner,card.id==='ccr-blue-131'?4:8,events);
      for(const c of actual){
        const creature=findCardDef(c.cardId)?.type==='CREATURE';
        const id=creature?FROST_WATER_KNIFE:FROST_ICE_KNIFE;
        if(card.id==='ccr-blue-131'){
          resolveEffects(state,owner,card,source,undefined,events,0,[{type:'ADD_GENERATED_CARD_TO_HAND',cardId:id,count:creature?2:1}]);
        }else for(let n=0;n<(creature?2:1);n++)p.deck.push({cardId:id,instanceId:allocInstanceId(state)});
      }
      if(actual.length&&card.id!=='ccr-blue-131'){
        const shuffled=shuffleWithRng(p.deck,state.rngState);p.deck=shuffled.items;state.rngState=shuffled.nextState;
        p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;
      }
      return;
    }
    case 'TRAIN': {
      for(const m of getBoardMinions(p)) {
        if(m.tapped||isFrozen(m.statuses)||(m.summoningSickness&&!hasKeyword(m,'HASTE',state))||hasKeyword(m,'UNTAPPABLE',state)||getWhiteZone(state,m,'BOUNDARY'))continue;
        setCreatureTapped(state,owner,m,true,events);
        if(m.tapped)gen(roll(2)===0?FROST_WATER_KNIFE:FROST_ICE_KNIFE,2);
      }
      return;
    }
    case 'FREE_BLADES':
      gen(FROST_WATER_KNIFE,8,true);gen(FROST_ICE_KNIFE,8,true);return;
    case 'STONE_SCHEDULE':
      resolveEffects(state,owner,card,source,undefined,events,0,[{
        type:'SCHEDULE_TURN_EFFECTS',turns:4,onceOn:'NEXT_OWNER_TURN',effects:[{type:'FROST_WAVE',action:'STONE_START'}],
      }]);return;
    case 'STONE_START': {
      const reward=p.frostStoneReward;
      const temporary=Math.min(2,manaCapFor(p,'BLUE')-p.manaPool.BLUE);
      p.frostStoneReward={turn:state.turnNumber,spentBefore:p.blueManaSpent??0,temporary:(reward?.temporary??0)+temporary,rewards:(reward?.rewards??0)+1};
      p.manaPool.BLUE+=temporary;emitManaUpdated(state,owner,events);return;
    }
    case 'SEARCH_COMBO':
      for(let i=0;i<(effect.count??1);i++) {
        const idx=p.deck.findIndex(c=>findCardDef(c.cardId)?.keywords.includes('COMBO'));
        if(idx<0)break;
        const found=drawCards(state,owner,1,events,idx)[0];
        if(effect.discount&&found)combineFrostHand(state,owner,found.instanceId);
      }return;
    case 'VOLLEY': {
      const victims=living();
      if(!victims.length)return;
      const mode=effect.mode??'FREEZE';
      const shuffled=effect.repeat?undefined:shuffleWithRng(victims,state.rngState);
      if(shuffled)state.rngState=shuffled.nextState;
      for(let i=0;i<(effect.count??1);i++) {
        const pool=effect.repeat?living():undefined;
        const victim=pool?(pool.length?pool[roll(pool.length)]:undefined):shuffled?.items[i];
        if(!victim)break;
        const t=ref(victim.instanceId);
        if(hasState(t,'freeze')||(mode==='MIXED'&&hasState(t,'wet'))) {
          dealt(t,effect.damage??1);
          if(getEffectiveCreatureStats(state,victim).health<=0)resolveDeaths(state,events);
        } else {
          const key=mode==='FREEZE'||roll(2)===0?'freeze':'wet';
          status(t,key,key==='wet'?effect.wet??1:1);
        }
      }return;
    }
    case 'DUAL_EDGE': {
      const m=target?.kind==='MINION'?findMinionOnBoard(state,target.instanceId)?.minion:undefined;
      if(m){m.frostDualEdgeStacks=(m.frostDualEdgeTurn===state.turnNumber?(m.frostDualEdgeStacks??0):0)+1;m.frostDualEdgeTurn=state.turnNumber;}
      return;
    }
    case 'KNIFE_RAIN_BOTH': {
      const knives=p.hand.filter(c=>c.cardId===FROST_WATER_KNIFE||c.cardId===FROST_ICE_KNIFE);
      if(!knives.length)return;
      const ids=new Set(knives.map(c=>c.instanceId));
      p.hand=p.hand.filter(c=>!ids.has(c.instanceId));
      const creatures=[...getBoardMinions(p),...getBoardMinions(enemy)]
        .filter(m=>getEffectiveCreatureStats(state,m).health>0);
      // Process water then ice, regardless of their positions in the hand.
      for(const family of [FROST_WATER_KNIFE,FROST_ICE_KNIFE]){
        for(const knife of knives.filter(c=>c.cardId===family)){
          addCardToGraveyard(state,owner,knife,events,false);
          if(!creatures.length)continue;
          const target={kind:'MINION' as const,instanceId:creatures[roll(creatures.length)]!.instanceId};
          applyStatus(state,owner,target,family===FROST_WATER_KNIFE?'wet':'freeze',1,events);
        }
      }
      return;
    }
    case 'RAIN': {
      const blades=p.hand.filter(c=>c.cardId===FROST_WATER_KNIFE||c.cardId===FROST_ICE_KNIFE);
      const killed=castFrostKnives(state,owner,blades,events);
      if(card.id==='ccr-blue-139'&&killed)resolveEffects(state,owner,card,source,undefined,events,0,[
        {type:'ADD_GENERATED_CARD_TO_HAND',cardId:FROST_WATER_KNIFE,count:killed*2},
        {type:'ADD_GENERATED_CARD_TO_HAND',cardId:FROST_ICE_KNIFE,count:killed*2},
      ]);
      return;
    }
    case 'AVATARS': {
      if(!getFrostAvatarOptions(state,owner).includes(x))return;
      const count=Math.ceil(x/6);const droplets=(x-1)%6+1;
      spendSupplementalResource(state,owner,"BLUE",droplets,events);
      resolveEffects(state,owner,card,source,undefined,events,0,[{type:'MODIFY_COLOR_MAX_MANA',color:'BLUE',amount:-4*count}]);
      const avatar=getCardDef(F(17));
      for(let i=0;i<count;i++){
        const slot=chooseFreeBoardSlot(p);
        if(slot===undefined)break;
        const summoned=placeMinionInSlot(state,owner,avatar,allocInstanceId(state),slot,{isToken:true,bonusHealth:droplets-1},events);
        summoned.baseHealth=droplets;
      }return;
    }
    case 'MASTER_ETB':
      for(const m of living()){
        const t=ref(m.instanceId);dealt(t,2);status(t,'freeze',1);
      }return;
    case 'KNIFE':
      if(target){if(hasState(target,'freeze'))dealt(target,1);else status(target,'freeze',1);}return;
    case 'SPEED': {
      const blades=p.graveyard.filter(c=>ALL_BLADES.has(c.cardId)).slice(0,effect.count??0);
      remove(blades,'graveyard');
      const mode=effect.mode;
      const harmony=mode==='MIXED';
      let bonus=0;
      for(const _ of blades){
        const pool=living();if(!pool.length)break;
        const m=pool[roll(pool.length)]!;const t=ref(m.instanceId);
        if(mode==='WATER_DAMAGE'||hasState(t,'freeze')||(harmony&&hasState(t,'wet'))) {
          dealt(t,(harmony?2:1)+bonus);
          if(getEffectiveCreatureStats(state,m).health<=0) {
            const beforeDeath=events.length;
            resolveDeaths(state,events);
            if(!events.slice(beforeDeath).some(e=>e.type==='MINION_DIED'&&e.instanceId===m.instanceId))continue;
            bonus=harmony?Math.min(7,bonus+1):bonus+1;
            if(harmony){
              const validStatuses:Array<'freeze'|'wet'>=[];
              if(!hasState(enemyHero,'freeze'))validStatuses.push('freeze');
              if(enemy.hero.statuses.wet<6)validStatuses.push('wet');
              if(validStatuses.length){
                const at=events.length;
                status(enemyHero,validStatuses[roll(validStatuses.length)]!,1);
                const applied=events[at];
                if(applied?.type==='STATUS_APPLIED'){
                  applied.sourceCardId=card.id;
                  applied.sourceInstanceId=source;
                }
              }
            }
          }
        }else {
          const at=events.length;
          status(t,mode==='FREEZE'||roll(2)===0?'freeze':'wet',1);
          // Attribute only confirmed Winter Speed and Harmony impacts to their respective cast.
          const applied=events[at];
          if(applied?.type==='STATUS_APPLIED'&&(card.id==='dec13-frost-023'||(card.id==='dec13-frost-022'&&applied.status==='freeze'))){
            applied.sourceCardId=card.id;
            applied.sourceInstanceId=source;
          }
        }
      }return;
    }
    case 'QINGLING': {
      const removed=p.hand.filter(c=>ALL_BLADES.has(c.cardId));remove(removed,'hand');
      for (const _ of removed) {
        const choices=[...living().map(m=>ref(m.instanceId)),enemyHero];
        status(choices[roll(choices.length)]!,roll(2)===0?'freeze':'wet',1);
      }return;
    }
    case 'ACADEMY': {
      const count=Math.min(6,2+(p.field?.activatedUseCount??0));
      if(p.field)p.field.activatedUseCount=(p.field.activatedUseCount??0)+1;
      gen(FROST_WATER_KNIFE,count);gen(FROST_ICE_KNIFE,count);return;
    }
  }
}
