import {buyGrayV2Hope,installGrayV2Disturb,startGrayV2Gacha,armGrayV2Disturb,consumeGrayV2Disturb} from './grayV2Future';
import {beginGrayV2AutoTurn,addGrayV2TimelineTime,isGrayV2AutoTurn,rewardRestPlatformAfk} from './grayV2Timeline';
import {spendGrayCardTime,grayV2BankAdjust} from './grayCore';
import {findCardDef,getRandomCollectibleCards} from './cardRegistry';
import {addCardToGraveyard,allocEventId,allocInstanceId,applyDamage,applyStatus,buffCreature,chooseFreeBoardSlot,exileCreature,recordExiledBoardCard,drawCards,resolveDeaths,checkHeroDeath,emitClockUpdated,findMinionOnBoard,gainArmor,regularTurnDraw,healTarget,phaseCreature,placeMinionInSlot,putPhasedCreatureBack,setCreatureTapped} from './effects';
import type {GameEvent} from './events';
import {isGrayAfk} from './grayClockControl';
import {getBoardMinions,getFreeBoardSlots} from './positioning';
import {nextInt} from './rng';
import type {CardInstance,ManaColor,PendingBoardKeepChoice,PhasedOutMinion,FieldInstance,CardDefinition,GameAction,GameState,MinionInstance,PlayerId,TargetRef} from './types';
import {recordPermanentExile} from './grayTimeline';
import {edenBlocksCard} from './whiteEden';
import {grayPugReturnReward} from './grayChaos';
import {MANA_COLOR_ORDER,withInstanceManaCost} from './mana';
import {getOpponentId,hasKeyword} from './validation';

export type GrayV2Action='BUY_HOPE'|'DISTURB_SIGN'|'GACHA'|'REST_PLATFORM'|'SACRED_TIMELINE'|'CLOCK_COMPARE'|'GRAY_WAVE'|'AFK_HEAL'|'BLANKET'|'SHEEP_BED'|'CAT_SCENT'|'MONKEY_DICE'|'INSPECTOR'|'DICE_CAT'|'TICKET_LUCK'|'VOID_TICKET'|'AFK_BLAST'|'AFK_ARMOR'|'ALARM'|'AFK_COMMON_REWARD'|'SLOT_APPOINTMENT'|'GRAVE_TICKET'|'GRAVE_CAPSULE'|'GRAVE_AUCTION'|'TIMETABLE'|'DICE_STATS'|'LOST_LUGGAGE'|'SLOTS_ROLL'|'LETTER'|'PARCEL'|'PILLOW'|'BOX'|'FUTURE_EXILE'|'WHEEL'|'COLOR_ORDER'|'PLATFORM_LOCK'|'FATE_WHEEL'|'TOP_ORDER'|'JACKPOT'|'MALL_ROLL'|'MALL_REDEEM'|'BOUQUET'|'BRIDE_WORK'|'BANK_WITHDRAW'|'OUTSIDE_TIME'|'DREAM_GIFT'|'RAIL_ENGINEER'|'DICE_ARMOR';
export type GrayAfkReward=({kind:'BUFF';attack:number;health:number}|{kind:'CLOCK';seconds:number}|{kind:'HEAL';amount:number}|{kind:'TAP_ENEMY'}|{kind:'COMMON'}|{kind:'OWL'}|{kind:'PHASE';turns:number;attack:number;health:number})&{maxUses?:number};
const SHEEP='gray-v2-049';
function sample<T>(s:GameState,pool:T[]):T|undefined{
 if(!pool.length)return;
 const roll=nextInt(s.rngState,pool.length);s.rngState=roll.nextState;
 return pool.splice(roll.value,1)[0];
}
export function noteGrayV2Activity(before:GameState,after:GameState,action:GameAction,_events:GameEvent[]):void{
 if(before===after||before.phase!=='PLAYING'||before.turnNumber!==after.turnNumber||!('playerId' in action)||before.activePlayer!==action.playerId||isGrayV2AutoTurn(after,action.playerId))return;
 switch(action.type){
 case 'PLAY_CARD':case 'ACTIVATE_ABILITY':case 'USE_GRAVEYARD_RESOURCE':break;
 case 'CONFIRM_ATTACKERS':if(!(action.attackerInstanceIds??before.combat?.attackers??[]).length)return;break;
 default:return;
 }
 after.players[action.playerId].grayV2ActedAtTurn=before.turnNumber;
}
/** AFK requires no deliberate play, activated ability, paid resource or attack.
 * Ending via the turn guideline may count, but a lost match never grants AFK.
 * Effects that explicitly force AFK do not count for voluntary rewards.
 */
export function finishGrayV2Afk(s:GameState,owner:PlayerId,manual:boolean,events:GameEvent[]):void{
 const p=s.players[owner],foe=getOpponentId(owner);
 for(const m of [...getBoardMinions(p),...p.phasedOut.map(x=>x.minion)]){
   if(!m.grayV2Alarm||m.grayV2Alarm.castTurn===s.turnNumber)continue;
   if(m.grayV2Alarm.turns<=1){delete m.grayV2Alarm;buffCreature(s,m,2,2,false,undefined,events);}else m.grayV2Alarm={...m.grayV2Alarm,turns:m.grayV2Alarm.turns-1};
 }
 const spentMs=Math.max(0,(s.clock.ownerTurnElapsedMs?.[owner]??0)-(p.timeClockStartedAt??0));
 grayV2BankAdjust(s,owner,Math.floor(spentMs/2000),events);
 const forced=isGrayAfk(s,owner);
 const eligible=s.phase==='PLAYING'&&(isGrayV2AutoTurn(s,owner)||(!forced&&p.grayV2ActedAtTurn!==s.turnNumber));
 p.grayV2LastOwnTurnWasAfk=eligible;
 if(!eligible)return;
 armGrayV2Disturb(s,owner);rewardRestPlatformAfk(s,owner,events);
 events.push({id:allocEventId(s),type:'GRAY_V2_AFK_COMPLETED',playerId:owner,mode:isGrayV2AutoTurn(s,owner)?'forced':manual?'manual':'timeout'});
 for(const m of getBoardMinions(p)){
   if(m.enteredBoardAtTurn===s.turnNumber||m.health<=0)continue;
   const reward=findCardDef(m.cardId)?.grayV2AfkReward;
   if(reward&&(m.grayV2AfkUses??0)<(reward.maxUses??Infinity)){
     m.grayV2AfkUses=(m.grayV2AfkUses??0)+1;
     switch(reward.kind){
     case 'BUFF':buffCreature(s,m,reward.attack,reward.health,false,undefined,events);break;
     case 'CLOCK':s.clock.remainingMs[owner]+=reward.seconds*1000;emitClockUpdated(s,events);break;
     case 'HEAL':healTarget(s,owner,m.cardId,{kind:'HERO',playerId:owner},reward.amount,events);break;
     case 'PHASE':phaseCreature(s,m.instanceId,events,{turns:reward.turns,bonusAttack:reward.attack,bonusHealth:reward.health,retryIfBoardFull:true});break;
     case 'OWL':p.grayV2OwlPending=(p.grayV2OwlPending??0)+1;break;
     case 'COMMON':(p.scheduledBlueEffects??=[]).push({turns:1,dueTurn:s.turnNumber+2,ownerOnly:true,sourceInstanceId:m.instanceId,cardId:m.cardId,effects:[{type:'GRAY_V2',action:'AFK_COMMON_REWARD'}]});break;
     case 'TAP_ENEMY':{
       const victim=sample(s,getBoardMinions(s.players[foe]).filter(t=>!hasKeyword(t,'UNTAPPABLE',s)));
       if(victim){setCreatureTapped(s,foe,victim,true,events);if(victim.tapped)victim.skipUntapOwnerTurns=Math.max(victim.skipUntapOwnerTurns??0,1);}
       break;
     }
     }
   }
   const blankets=m.grayV2BlanketLayers??[];
   if(blankets.length){buffCreature(s,m,0,blankets.length,false,undefined,events);m.grayV2BlanketLayers=blankets.flatMap(n=>n>1?[n-1]:[]);}
 }
 const next:number[]=[];
 for(const remaining of p.grayV2SheepBeds??[]){
   const slot=chooseFreeBoardSlot(p),def=findCardDef(SHEEP);if(slot!==undefined&&def){placeMinionInSlot(s,owner,def,allocInstanceId(s),slot,{isToken:true},events);if(remaining>1)next.push(remaining-1);}else next.push(remaining);
 }
 p.grayV2SheepBeds=next;
 p.grayV2AfkJobs=(p.grayV2AfkJobs??[]).flatMap(job=>{
   if(job.kind==='ARMOR')gainArmor(s,owner,{kind:'HERO',playerId:owner},3,events);
   if(job.remaining>1)return [{...job,remaining:job.remaining-1}];
   if(job.kind==='BLAST')(p.scheduledBlueEffects??=[]).push({turns:1,dueTurn:s.turnNumber+2,ownerOnly:true,sourceInstanceId:job.sourceInstanceId,cardId:'gray-v2-118',effects:[{type:'AOE_ENEMY_MINIONS',amount:8}]});
   return [];
 });
}
export function resolveGrayV2(s:GameState,owner:PlayerId,def:CardDefinition,source:string,target:TargetRef|undefined,action:GrayV2Action,events:GameEvent[],xValue=0):void{
 const foe=getOpponentId(owner);
 switch(action){
  case 'BUY_HOPE':buyGrayV2Hope(s,owner,xValue,events);return;
  case 'DISTURB_SIGN':installGrayV2Disturb(s,owner,source);return;
  case 'GACHA':startGrayV2Gacha(s,owner,source);return;
  case 'REST_PLATFORM':beginGrayV2AutoTurn(s,owner);return;
  case 'SACRED_TIMELINE':addGrayV2TimelineTime(s,owner,events);return;
  case 'DREAM_GIFT':{
   const p=s.players[owner],d=sample(s,getRandomCollectibleCards().filter(c=>c.colors.includes('GRAY')&&c.rarity==='COMMON'&&(c.type==='INSTANT'||c.type==='SORCERY')&&!edenBlocksCard(s,owner,c.id)));
   if(d)giveGrayV2Card(s,owner,{cardId:d.id,instanceId:allocInstanceId(s),...(p.grayV2LastOwnTurnWasAfk&&{coloredManaDiscount:{GRAY:1}})},events);return;
  }
  case 'DICE_ARMOR':{
   const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;if(!m||m.ownerId!==owner)return;
   const r=nextInt(s.rngState,6);s.rngState=r.nextState;const n=r.value+1;buffCreature(s,m,n,n,false,undefined,events);return;
  }
  case 'RAIL_ENGINEER':returnGrayV2Rail(s,owner,events);return;
  case 'OUTSIDE_TIME':{
   for(const side of ['player','ai'] as const){
     const p=s.players[side];
     for(const m of [...getBoardMinions(p)]){
       phaseCreature(s,m.instanceId,events,{turns:1,retryIfBoardFull:true});
       const entry=p.phasedOut.find(c=>c.minion.instanceId===m.instanceId);if(entry){entry.grayV2Outside=true;entry.turnsRemaining=0;}
     }
     if(p.field){events.push({id:allocEventId(s),type:'GRAY_V2_OUTSIDE_FIELD_PHASED',playerId:side,instanceId:p.field.instanceId,cardId:p.field.cardId});(p.grayV2OutsideFields??=[]).push(p.field);p.field=null;}
   }return;
  }
  case 'BANK_WITHDRAW':{
   const f=s.players[owner].field;if(f?.instanceId!==source)return;
   const targets=getBoardMinions(s.players[foe]).filter(m=>m.diveState?.level!=='ABYSSAL');
   s.pendingBoardKeepChoice={outcome:'GRAY_MODE_CHOICE',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:1,casterMustMaximize:true,eligibleInstanceIds:['gray-bank-draw',...(targets.length?['gray-bank-damage']:[])]};return;
  }
  case 'MALL_ROLL':{
   const p=s.players[owner],f=p.field;if(!f||f.instanceId!==source||s.clock.remainingMs[owner]<5000)return;
   spendGrayCardTime(s,owner,5000,events);const roll=nextInt(s.rngState,6);s.rngState=roll.nextState;const face=roll.value+1;
   if(face===1){p.field=null;addCardToGraveyard(s,owner,{cardId:f.cardId,instanceId:f.instanceId},events);giveGrayV2Card(s,owner,{cardId:'gray-v2-thanks',instanceId:allocInstanceId(s)},events);}
   else f.grayV2MallPoints=Math.min(30,(f.grayV2MallPoints??0)+face);
   events.push({id:allocEventId(s),type:'GRAY_V2_MALL_ROLLED',playerId:owner,face,points:f.grayV2MallPoints??0,destroyed:face===1});return;
  }
  case 'MALL_REDEEM':{
   const f=s.players[owner].field;if(f?.instanceId!==source)return;
   const modes=[6,12,18,24,30].filter(n=>(f.grayV2MallPoints??0)>=n).map(n=>'gray-mall-'+n);
   if(modes.length)s.pendingBoardKeepChoice={outcome:'GRAY_MODE_CHOICE',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:1,casterMustMaximize:true,eligibleInstanceIds:modes};return;
  }
  case 'BOUQUET':resolveGrayV2Bouquet(s,owner,events);return;
  case 'BRIDE_WORK':{
   const p=s.players[owner];p.grayV2BrideAfkTurnsRemaining=Math.max(p.grayV2BrideAfkTurnsRemaining??0,getBoardMinions(p).some(m=>m.cardId==='dec12-gray-058')?2:3);events.push({id:allocEventId(s),type:'GRAY_V2_BRIDE_WORK_PROGRESS',playerId:owner,remaining:p.grayV2BrideAfkTurnsRemaining,received:0,initial:true});return;
  }
  case 'JACKPOT':resolveGrayV2Jackpot(s,owner,events);return;
  case 'FATE_WHEEL':{
   const a=nextInt(s.rngState,5);s.rngState=a.nextState;const b=nextInt(s.rngState,6);s.rngState=b.nextState;const x=b.value+1;
   events.push({id:allocEventId(s),type:'GRAY_V2_FATE_ROLLED',playerId:owner,outcome:a.value,pips:x});
   switch(a.value){
    case 0:s.clock.remainingMs[owner]+=x*10000;emitClockUpdated(s,events);break;
    case 1:for(const c of drawCards(s,owner,x,events))grayV2ReduceCost(c,2);break;
    case 2:{const pool=getBoardMinions(s.players[foe]);for(let i=0;i<x&&pool.length;i++){const m=sample(s,pool)!;applyDamage(s,owner,source,def.id,{kind:'MINION',instanceId:m.instanceId},5,events);}break;}
    case 3:{const pool=getRandomCollectibleCards().filter(c=>c.type==='CREATURE'&&c.rarity==='EPIC'&&!edenBlocksCard(s,owner,c.id));for(let i=0;i<x&&pool.length;i++){const slot=chooseFreeBoardSlot(s.players[owner]);if(slot===undefined)break;const d=sample(s,[...pool])!;placeMinionInSlot(s,owner,d,allocInstanceId(s),slot,{},events);}break;}
    case 4:for(const m of getBoardMinions(s.players[owner]))buffCreature(s,m,x,x,false,undefined,events);break;
   }return;
  }
  case 'TOP_ORDER':{
   const cards=s.players[owner].deck.slice(0,5).map(c=>({...c}));if(cards.length)s.pendingBoardKeepChoice={outcome:'GRAY_V2_ORDER',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:cards.length,casterMustMaximize:true,privateCards:cards};return;
  }
  case 'LETTER':case 'PARCEL':case 'PILLOW':{
   const p=s.players[owner];let cards:CardInstance[]=[];
   if(action==='LETTER')cards=p.deck.slice(0,3).map(c=>({...c}));
   else {
     const pool=getRandomCollectibleCards().filter(c=>c.colors.includes('GRAY')&&c.rarity===(action==='PARCEL'?'COMMON':'RARE')&&!edenBlocksCard(s,owner,c.id));
     for(let i=0;i<(action==='PARCEL'?3:2);i++){const c=sample(s,pool);if(c)cards.push({instanceId:allocInstanceId(s),cardId:c.id});}
   }
   if(cards.length)s.pendingBoardKeepChoice={outcome:'GRAY_V2_PICK',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:1,casterMustMaximize:true,privateCards:cards};
   return;
  }
  case 'BOX':{
   const p=s.players[owner],drawn=drawCards(s,owner,2,events).slice(0,2);
   if(drawn.length===2){const hidden=sample(s,[...drawn])!,pair=drawn.find(c=>c.instanceId!==hidden.instanceId)!;p.hand=p.hand.filter(c=>c.instanceId!==hidden.instanceId);(p.grayV2Boxes??=[]).push({card:hidden,pairId:pair.instanceId,sourceId:source});}return;
  }
  case 'FUTURE_EXILE':{
   const victim=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId):undefined;
   if(victim?.ownerId===foe&&findCardDef(victim.minion.cardId)?.rarity!=='LEGENDARY')(s.players[owner].grayV2ExileJobs??=[]).push({targetId:victim.minion.instanceId,attackTurn:s.turnNumber+1,dueTurn:s.turnNumber+4});return;
  }
  case 'WHEEL':{
   const target=sample(s,getBoardMinions(s.players[foe]).filter(m=>!hasKeyword(m,'UNTAPPABLE',s)&&m.diveState?.level!=='ABYSSAL'));
   if(!target)return;
   s.pendingBoardKeepChoice={outcome:'GRAY_MODE_CHOICE',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:1,casterMustMaximize:true,grayV2WheelTarget:target.instanceId,eligibleInstanceIds:['gray-wheel-keep',...(s.clock.remainingMs[owner]>=20000?['gray-wheel-reroll']:[])]};return;
  }
  case 'COLOR_ORDER':{
   s.pendingBoardKeepChoice={outcome:'GRAY_MODE_CHOICE',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:1,casterMustMaximize:true,eligibleInstanceIds:MANA_COLOR_ORDER.map(c=>'gray-order-'+c)};return;
  }
  case 'PLATFORM_LOCK':{
   const slots=getFreeBoardSlots(s.players[foe]);
   if(slots.length)s.pendingBoardKeepChoice={outcome:'GRAY_V2_SLOT',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:2,casterMustMaximize:true,eligibleInstanceIds:slots.map(i=>'gray-v2-slot-'+i)};return;
  }
  case 'TIMETABLE':{
   const p=s.players[owner],pool=p.hand.filter(c=>findCardDef(c.cardId)?.rarity!=='LEGENDARY');
   for(let i=0;i<3&&pool.length;i++){
     const c=sample(s,pool)!,d=findCardDef(c.cardId);if(!d)continue;
     const replacement=sample(s,getRandomCollectibleCards().filter(x=>x.rarity===d.rarity&&x.rarity!=='LEGENDARY'&&!edenBlocksCard(s,owner,x.id)));if(!replacement)continue;
     p.hand=p.hand.filter(x=>x.instanceId!==c.instanceId);p.deck.push(c);
     p.hand.push({instanceId:allocInstanceId(s),cardId:replacement.id});
   }return;
  }
  case 'DICE_STATS':{
   const m=findMinionOnBoard(s,source)?.minion;if(!m)return;
   const dice=[0,0,0].map(()=>{const roll=nextInt(s.rngState,6);s.rngState=roll.nextState;return roll.value+1;});
   const attack=dice[0]!+dice[2]!,hp=dice[1]!+dice[2]!;
   buffCreature(s,m,attack-m.attack,hp-m.maxHealth,false,undefined,events);
   m.health=m.maxHealth;
   const event=events.slice().reverse().find(e=>e.type==='MINION_BUFFED'&&e.targetInstanceId===m.instanceId);if(event?.type==='MINION_BUFFED')event.newHealth=m.health;return;
  }
  case 'LOST_LUGGAGE':{
   const enemy=s.players[foe],card=sample(s,[...enemy.hand]);if(!card)return;
   enemy.hand=enemy.hand.filter(c=>c.instanceId!==card.instanceId);
   const roll=nextInt(s.rngState,4);s.rngState=roll.nextState;
   (enemy.grayV2Luggage??=[]).push({card,dueTurn:s.turnNumber+2*(1+roll.value)});return;
  }
  case 'SLOTS_ROLL':{
   const symbols=[0,0,0].map(()=>{const roll=nextInt(s.rngState,4);s.rngState=roll.nextState;return roll.value;});
   const unique=new Set(symbols);
   if(unique.size===2){for(const m of getBoardMinions(s.players[foe]))applyDamage(s,owner,source,def.id,{kind:'MINION',instanceId:m.instanceId},1,events);}
   if(unique.size===1)switch(symbols[0]){
    case 0:s.clock.remainingMs[owner]+=60000;emitClockUpdated(s,events);break;
    case 1:drawCards(s,owner,2,events);break;
    case 2:for(const m of getBoardMinions(s.players[owner]))buffCreature(s,m,1,1,false,undefined,events);break;
    case 3:generateGrayV2(s,owner,d=>d.rarity==='EPIC',events);break;
   }
   events.push({id:allocEventId(s),type:'GRAY_V2_SLOTS_ROLLED',playerId:owner,symbols:symbols as [number,number,number]});return;
  }
  case 'ALARM':{
   const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
   if(m&&m.ownerId===owner&&m.diveState?.level!=='ABYSSAL'&&!(m.cardId==='dec13-time-007'&&m.timeDragonAwake))m.grayV2Alarm={turns:2,castTurn:s.turnNumber};return;
  }
  case 'AFK_COMMON_REWARD':generateGrayV2(s,owner,d=>d.rarity==='COMMON'&&d.type==='CREATURE'&&d.cost<=2,events);return;
  case 'SLOT_APPOINTMENT':{
   const knight=def.id==='gray-v2-104',slots=knight?getFreeBoardSlots(s.players[owner]):s.players[owner].board.map((_,i)=>i);
   if(slots.length)s.pendingBoardKeepChoice={outcome:'GRAY_V2_SLOT',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit:knight?2:1,casterMustMaximize:knight?undefined:true,eligibleInstanceIds:slots.map(i=>'gray-v2-slot-'+i)};
   return;
  }
  case 'GRAVE_TICKET':case 'GRAVE_CAPSULE':case 'GRAVE_AUCTION':{
   const cards=action==='GRAVE_TICKET'?[...s.players[owner].graveyard,...s.players[foe].graveyard]:s.players[owner].graveyard;
   const limit=action==='GRAVE_TICKET'?2:action==='GRAVE_CAPSULE'?3:4;
   if(cards.length&&(action!=='GRAVE_AUCTION'||cards.length>=4))s.pendingBoardKeepChoice={outcome:'GRAY_V2_GRAVE',playerId:owner,casterId:owner,sourceInstanceId:source,casterCardId:def.id,limit,casterMustMaximize:action==='GRAVE_AUCTION'?true:undefined,privateCards:cards.map(c=>({...c}))};
   return;
  }
  case 'VOID_TICKET':{
   const victim=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId):undefined;
   if(!victim||victim.ownerId!==foe||findCardDef(victim.minion.cardId)?.rarity==='LEGENDARY')return;
   const roll=nextInt(s.rngState,6);s.rngState=roll.nextState;
   phaseCreature(s,victim.minion.instanceId,events,{turns:roll.value+1,exileIfBoardFull:true,sourceSpellId:def.id});return;
  }
  case 'AFK_BLAST':case 'AFK_ARMOR':(s.players[owner].grayV2AfkJobs??=[]).push({kind:action==='AFK_BLAST'?'BLAST':'ARMOR',remaining:3,sourceInstanceId:source});return;
  case 'CLOCK_COMPARE':{
   if(target?.kind!=='MINION')return;
   const m=findMinionOnBoard(s,target.instanceId)?.minion;if(!m)return;
   const diff=s.clock.remainingMs[owner]-s.clock.remainingMs[foe];if(!diff)return;
   buffCreature(s,m,diff<0?2:1,diff<0?1:2,true,undefined,events);return;
  }
  case 'GRAY_WAVE':{
   const targets=(['player','ai'] as const).flatMap(side=>getBoardMinions(s.players[side]));
   for(const m of targets){const card=findCardDef(m.cardId);const amount=(card?.manaCost.colored.GRAY??0)>0?1:2;applyDamage(s,owner,source,def.id,{kind:'MINION',instanceId:m.instanceId},amount,events);}
   return;
  }
  case 'DICE_CAT':case 'TICKET_LUCK':{
    const m=findMinionOnBoard(s,source)?.minion,max=action==='DICE_CAT'?1:2;
    if(!m||s.clock.remainingMs[owner]<10000||(m.grayV2LuckWins??0)>=max)return;
    spendGrayCardTime(s,owner,10000,events);
    const odds=action==='DICE_CAT'?null:Math.min(100,25+25*(m.grayV2LuckFailures??0));
    const roll=nextInt(s.rngState,action==='DICE_CAT'?6:100);s.rngState=roll.nextState;
    const success=action==='DICE_CAT'?roll.value===5:roll.value<odds!;
    if(success){m.grayV2LuckWins=(m.grayV2LuckWins??0)+1;m.grayV2LuckFailures=0;buffCreature(s,m,2,2,false,undefined,events);}
    else if(action==='TICKET_LUCK')m.grayV2LuckFailures=Math.min(3,(m.grayV2LuckFailures??0)+1);
    events.push({id:allocEventId(s),type:'GRAY_V2_LUCK_ROLLED',playerId:owner,sourceInstanceId:source,kind:action, ...(action==='DICE_CAT'?{face:roll.value+1}:{odds:odds!}),success});return;
  }
  case 'CAT_SCENT':{
    const m=target?.kind==='MINION'?findMinionOnBoard(s,target.instanceId)?.minion:undefined;
    if(m?.ownerId===owner&&m.cardId==='dec12-gray-053')m.grayV2CatScent=true;return;
  }
  case 'MONKEY_DICE':{
    const m=findMinionOnBoard(s,source)?.minion;if(!m)return;
    const roll=nextInt(s.rngState,6);s.rngState=roll.nextState;const face=roll.value+1;
    if(face<=2){m.grayV2ReturnReward='MONKEY';phaseCreature(s,source,events,{turns:face,retryIfBoardFull:true});}
    else buffCreature(s,m,face<=4?1:2,face<=4?1:2,false,undefined,events);
    return;
  }
  case 'INSPECTOR':{
    const m=findMinionOnBoard(s,source)?.minion;if(!m)return;
    const roll=nextInt(s.rngState,4);s.rngState=roll.nextState;m.grayV2ReturnReward='INSPECTOR';phaseCreature(s,source,events,{turns:roll.value+1,retryIfBoardFull:true});return;
  }
  case 'AFK_HEAL':healTarget(s,owner,def.id,{kind:'HERO',playerId:owner},s.players[owner].grayV2LastOwnTurnWasAfk?6:3,events);return;
  case 'BLANKET':{
    const walls=getBoardMinions(s.players[owner]).filter(m=>hasKeyword(m,'WALL',s));
    for(let i=0;i<3&&walls.length;i++){const m=sample(s,walls)!;m.grayV2BlanketLayers=[...(m.grayV2BlanketLayers??[]),3];}return;
  }
  case 'SHEEP_BED':(s.players[owner].grayV2SheepBeds??=[]).push(3);return;
 }
}

export function grayV2OnReturn(s:GameState,m:MinionInstance,events:GameEvent[]):void{
  if(m.grayV2SevenReset){delete m.grayV2SevenReset;buffCreature(s,m,7-m.attack,7-m.maxHealth,false,undefined,events);m.health=m.maxHealth;}
  if(m.grayV2PhaseStartedTurn!==undefined){m.grayV2PhaseActual=(m.grayV2PhaseActual??0)+Math.floor((s.turnNumber-m.grayV2PhaseStartedTurn)/2);delete m.grayV2PhaseStartedTurn;}
  const reward=m.grayV2ReturnReward;delete m.grayV2ReturnReward;
  if(reward==='INSPECTOR')drawCards(s,m.ownerId,2,events);
  if(reward==='MONKEY'){const roll=nextInt(s.rngState,4);s.rngState=roll.nextState;const n=roll.value<2?1:2;buffCreature(s,m,n,n,false,undefined,events);}
}
export function settleGrayV2PhaseChoice(s:GameState,id:string,source:string,mode:string,events:GameEvent[]):void{
  const turns=Number(mode.slice(-1));if(![1,2,3,4,5,6].includes(turns)||id!=='dec12-gray-026'&&turns>3)return;
  const tree=id==='gray-v2-018',m=findMinionOnBoard(s,source)?.minion;if(!m)return;
  if(id==='dec12-gray-026'){m.grayV2PhaseStartedTurn=s.turnNumber;phaseCreature(s,source,events,{turns,bonusAttack:turns,bonusHealth:turns,grantOnReturn:'UNTIRING',retryIfBoardFull:true});return;}
  phaseCreature(s,source,events,{turns,bonusAttack:tree?(turns===3?2:1):turns,bonusHealth:tree?(turns===1?1:2):1,retryIfBoardFull:true,...(tree&&turns>=2&&{grantOnReturn:'REACH' as const})});
}

function generateGrayV2(s:GameState,owner:PlayerId,filter:(d:CardDefinition)=>boolean,events:GameEvent[]):void{
 const d=sample(s,getRandomCollectibleCards().filter(d=>filter(d)&&!edenBlocksCard(s,owner,d.id)));if(!d)return;
 const p=s.players[owner],instanceId=allocInstanceId(s);p.hand.push({instanceId,cardId:d.id});
 events.push({type:'CARD_DRAWN',id:allocEventId(s),playerId:owner,instanceId,cardId:d.id,handCount:p.hand.length,deckRemaining:p.deck.length});
}
export function settleGrayV2Choice(s:GameState,owner:PlayerId,ids:string[],events:GameEvent[]):void{
 const pending=s.pendingBoardKeepChoice;if(!pending)return;delete s.pendingBoardKeepChoice;
 const p=s.players[owner];
 if(pending.outcome==='GRAY_V2_SLOT'){
   for(const id of ids){const slot=Number(id.slice('gray-v2-slot-'.length));if(pending.eligibleInstanceIds?.includes(id)){if(pending.casterCardId==='gray-v2-122'){const foe=s.players[getOpponentId(owner)];foe.slotLockedThroughTurn={...foe.slotLockedThroughTurn,[slot]:Math.max(foe.slotLockedThroughTurn?.[slot]??0,s.turnNumber+4)};}else (p.grayV2SlotJobs??=[]).push({dueTurn:s.turnNumber+4,slot,cardId:pending.casterCardId??'gray-v2-071'});}}
 }else if(pending.outcome==='GRAY_V2_TARGET'){
   if(ids[0]&&pending.eligibleInstanceIds?.includes(ids[0]))(p.grayV2BankDamageJobs??=[]).push({targetId:ids[0],dueTurn:s.turnNumber+2});
 }else if(pending.outcome==='GRAY_V2_ORDER'){
   const top=p.deck.slice(0,ids.length);const ordered=ids.map(id=>top.find(c=>c.instanceId===id)).filter((c):c is CardInstance=>!!c);
   if(ordered.length===top.length){p.deck=[...ordered,...p.deck.slice(top.length)];(p.grayV2OrderGroups??=[]).push(ids);}
 }else if(pending.outcome==='GRAY_V2_PICK'){
   const top=pending.privateCards??[],chosen=top.find(c=>c.instanceId===ids[0]);if(!chosen)return;
   const type=pending.casterCardId;
   if(type==='gray-v2-045'){
     const actual=p.deck.find(c=>c.instanceId===chosen.instanceId);if(!actual)return;
     const removed=p.deck.filter(c=>top.some(x=>x.instanceId===c.instanceId));
     p.deck=p.deck.filter(c=>!removed.some(x=>x.instanceId===c.instanceId));p.deck.push(...top.filter(c=>c.instanceId!==chosen.instanceId&&removed.some(x=>x.instanceId===c.instanceId)));
     (p.grayV2Deliveries??=[]).push({card:actual,dueTurn:s.turnNumber+2*(top.indexOf(chosen)+1),cardId:type});
   }else if(type==='gray-v2-046'){
     const card={...chosen,coloredManaDiscount:{...chosen.coloredManaDiscount,GRAY:1}};
     (p.grayV2Deliveries??=[]).push({card,dueTurn:s.turnNumber+4,cardId:type});
   }else if(type==='gray-v2-089')giveGrayV2Card(s,owner,chosen,events);
 }else if(pending.outcome==='GRAY_V2_OWL'){
   const selected=p.deck.find(c=>c.instanceId===ids[0]),other=pending.privateCards?.find(c=>c.instanceId!==ids[0]);
   if(selected){p.deck=p.deck.filter(c=>c.instanceId!==selected.instanceId&&c.instanceId!==other?.instanceId);if(other)p.deck.push(other);if(edenBlocksCard(s,owner,selected.cardId))recordPermanentExile(s,owner,selected);else {p.hand.push(selected);events.push({type:'CARD_DRAWN',id:allocEventId(s),playerId:owner,instanceId:selected.instanceId,cardId:selected.cardId,handCount:p.hand.length,deckRemaining:p.deck.length});}}
   p.grayV2OwlPending=Math.max(0,(p.grayV2OwlPending??1)-1);
 }else if(pending.outcome==='GRAY_V2_GRAVE'){
   let count=0;
   for(const side of [owner,getOpponentId(owner)]){
     const zone=s.players[side],removed=zone.graveyard.filter(c=>ids.includes(c.instanceId));if(!removed.length)continue;
     zone.graveyard=zone.graveyard.filter(c=>!ids.includes(c.instanceId));count+=removed.length;
     for(const c of removed)recordPermanentExile(s,side,c);
     events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:side,count:zone.graveyard.length,removedCardIds:removed.map(c=>c.cardId)});
   }
   if(pending.casterCardId==='gray-v2-040'&&count){s.clock.remainingMs[owner]+=10000*count;emitClockUpdated(s,events);}
   if(pending.casterCardId==='gray-v2-080'&&count)(p.grayV2ClockJobs??=[]).push({seconds:15*count,dueTurn:s.turnNumber+4});
   if(pending.casterCardId==='gray-v2-120'&&count===4)generateGrayV2(s,owner,d=>d.rarity==='RARE'&&d.colors.includes('GRAY'),events);
 }
}
export function advanceGrayV2Jobs(s:GameState,owner:PlayerId,events:GameEvent[]):void{
 const p=s.players[owner];
 for(const job of p.grayV2BankDamageJobs??[])if(job.dueTurn<=s.turnNumber){
   const target=findMinionOnBoard(s,job.targetId)?.minion;if(target?.ownerId!==owner&&target)applyDamage(s,owner,undefined,'gray-v2-127',{kind:'MINION',instanceId:target.instanceId},2,events);
   resolveDeaths(s,events);checkHeroDeath(s,events);
 }
 p.grayV2BankDamageJobs=p.grayV2BankDamageJobs?.filter(j=>j.dueTurn>s.turnNumber);
 for(const job of p.grayV2Deliveries??[])if(job.dueTurn<=s.turnNumber)giveGrayV2Card(s,owner,job.card,events);
 p.grayV2Deliveries=p.grayV2Deliveries?.filter(j=>j.dueTurn>s.turnNumber);
 for(const job of p.grayV2ExileJobs??[])if(job.dueTurn<=s.turnNumber)exileGrayV2Target(s,getOpponentId(owner),job.targetId,events);
 p.grayV2ExileJobs=p.grayV2ExileJobs?.filter(j=>j.dueTurn>s.turnNumber);
 for(const job of p.grayV2WheelJobs??[])if(job.dueTurn<=s.turnNumber){
   const m=findMinionOnBoard(s,job.targetId)?.minion;if(m&&(m.skipUntapOwnerTurns??0)===0){delete m.skipUntapOwnerTurns;setCreatureTapped(s,m.ownerId,m,false,events);}
 }
 p.grayV2WheelJobs=p.grayV2WheelJobs?.filter(j=>j.dueTurn>s.turnNumber);
 for(const side of ['player','ai'] as const){
   const q=s.players[side],jobs=q.grayV2Luggage??[];
   for(const job of jobs)if(job.dueTurn<=s.turnNumber){if(edenBlocksCard(s,side,job.card.cardId))recordPermanentExile(s,side,job.card);else q.hand.push(job.card);}
   q.grayV2Luggage=q.grayV2Luggage?.filter(j=>j.dueTurn>s.turnNumber);
 }
 for(const job of p.grayV2SlotJobs??[])if(job.dueTurn<=s.turnNumber){const m=p.board[job.slot];if(m)buffCreature(s,m,3,3,false,undefined,events);}
 p.grayV2SlotJobs=p.grayV2SlotJobs?.filter(job=>job.dueTurn>s.turnNumber);
 for(const job of p.grayV2ClockJobs??[])if(job.dueTurn<=s.turnNumber){s.clock.remainingMs[owner]+=job.seconds*1000;emitClockUpdated(s,events);}
 p.grayV2ClockJobs=p.grayV2ClockJobs?.filter(job=>job.dueTurn>s.turnNumber);
}

/** Owl choice is private and occurs before the normal turn draw; all queued owls resolve in order. */
export function resumeGrayV2OwlDraw(s:GameState,events:GameEvent[]):void{
 const owner=s.activePlayer,p=s.players[owner];
 if(!p.grayV2NormalDrawPending||s.phase!=='PLAYING'||s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
 while((p.grayV2OwlPending??0)>0){
   if(!p.deck.length){p.grayV2OwlPending=0;break;}
   if(p.deck.length===1){
     const c=p.deck.shift()!;if(edenBlocksCard(s,owner,c.cardId))recordPermanentExile(s,owner,c);else {p.hand.push(c);events.push({type:'CARD_DRAWN',id:allocEventId(s),playerId:owner,instanceId:c.instanceId,cardId:c.cardId,handCount:p.hand.length,deckRemaining:0});}p.grayV2OwlPending=(p.grayV2OwlPending??1)-1;continue;
   }
   const top=p.deck.slice(0,2).map(c=>({...c}));
   s.pendingBoardKeepChoice={outcome:'GRAY_V2_OWL',playerId:owner,casterId:owner,sourceInstanceId:'gray-owl-'+s.turnNumber+'-'+p.grayV2OwlPending,casterCardId:'gray-v2-062',limit:1,casterMustMaximize:true,privateCards:top};return;
 }
 delete p.grayV2NormalDrawPending;regularTurnDraw(s,owner,events);
}

function giveGrayV2Card(s:GameState,side:PlayerId,c:CardInstance,events:GameEvent[]):void{
 const p=s.players[side];if(edenBlocksCard(s,side,c.cardId)){recordPermanentExile(s,side,c);return;}
 p.hand.push(c);events.push({type:'CARD_DRAWN',id:allocEventId(s),playerId:side,instanceId:c.instanceId,cardId:c.cardId,handCount:p.hand.length,deckRemaining:p.deck.length});
}
function exileGrayV2Target(s:GameState,side:PlayerId,id:string,events:GameEvent[]):void{
 if(findMinionOnBoard(s,id)?.ownerId===side){exileCreature(s,id,events);return;}
 const p=s.players[side],entry=p.phasedOut.find(e=>e.minion.instanceId===id);if(!entry)return;
 p.phasedOut=p.phasedOut.filter(e=>e!==entry);recordExiledBoardCard(s,entry.minion);
 events.push({id:allocEventId(s),type:'CREATURE_LEFT_BOARD',ownerId:side,instanceId:id,cardId:entry.minion.cardId,destination:'EXILE'});
}
export function grayV2OnAttack(s:GameState,side:PlayerId,ids:string[],events:GameEvent[]):void{
 const p=s.players[getOpponentId(side)];
 p.grayV2ExileJobs=p.grayV2ExileJobs?.filter(job=>{
   if(job.attackTurn!==s.turnNumber||!ids.includes(job.targetId))return true;
   exileGrayV2Target(s,side,job.targetId,events);return false;
 });
}
export function grayV2OnPlay(before:GameState,after:GameState,action:GameAction,events:GameEvent[]):void{
 if(action.type!=='PLAY_CARD'||before===after||!before.players[action.playerId].hand.some(c=>c.instanceId===action.instanceId))return;
 consumeGrayV2Disturb(before,after,action,events);
 const p=after.players[action.playerId];
 p.grayV2Boxes=p.grayV2Boxes?.filter(job=>{
   if(job.sourceId===action.instanceId)return true;
   let success=job.pairId===action.instanceId;
   if(!success){const roll=nextInt(after.rngState,1000);after.rngState=roll.nextState;success=roll.value<25;}
   if(success)giveGrayV2Card(after,action.playerId,job.card,events);
   return !success;
 });
}
export function settleGrayV2Mode(s:GameState,owner:PlayerId,id:string,mode:string,pending:PendingBoardKeepChoice|undefined,events:GameEvent[]):void{
 const p=s.players[owner],foe=getOpponentId(owner);
 if(id==='gray-v2-081'){
   let target=pending?.grayV2WheelTarget?findMinionOnBoard(s,pending.grayV2WheelTarget)?.minion:undefined;
   if(mode==='gray-wheel-reroll'&&s.clock.remainingMs[owner]>=20000){
     spendGrayCardTime(s,owner,20000,events);target=sample(s,getBoardMinions(s.players[foe]).filter(m=>!hasKeyword(m,'UNTAPPABLE',s)&&m.diveState?.level!=='ABYSSAL'));
   }
   if(target){setCreatureTapped(s,foe,target,true,events);if(target.tapped){target.skipUntapOwnerTurns=Math.max(1,target.skipUntapOwnerTurns??0);(p.grayV2WheelJobs??=[]).push({targetId:target.instanceId,dueTurn:s.turnNumber+2});}}
 }else if(id==='gray-v2-127'){
   if(p.field?.cardId!==id||p.field.instanceId!==pending?.sourceInstanceId)return;
   grayV2BankAdjust(s,owner,-20,events);
   if(mode==='gray-bank-draw')drawCards(s,owner,1,events);
   else if(mode==='gray-bank-damage'){
     const targets=getBoardMinions(s.players[foe]).filter(m=>m.diveState?.level!=='ABYSSAL');
     if(targets.length)s.pendingBoardKeepChoice={outcome:'GRAY_V2_TARGET',playerId:owner,casterId:owner,sourceInstanceId:pending!.sourceInstanceId,casterCardId:id,limit:1,casterMustMaximize:true,eligibleInstanceIds:targets.map(m=>m.instanceId)};
   }
 }else if(id==='gray-v2-125'){
   const f=p.field,amount=Number(mode.slice('gray-mall-'.length));if(f?.cardId!==id||!pending||f.instanceId!==pending.sourceInstanceId||![6,12,18,24,30].includes(amount)||(f.grayV2MallPoints??0)<amount)return;
   f.grayV2MallPoints=(f.grayV2MallPoints??0)-amount;
   if(amount===6&&p.deck.length){const roll=nextInt(s.rngState,p.deck.length);s.rngState=roll.nextState;drawCards(s,owner,1,events,roll.value);}
   if(amount===12||amount===18)for(let i=0;i<6;i++){
     const targets=[...getBoardMinions(p),...getBoardMinions(s.players[foe])].filter(m=>m.health>0&&m.diveState?.level!=='ABYSSAL');
     const m=sample(s,targets);if(!m)break;
     if(amount===12){applyDamage(s,owner,pending.sourceInstanceId,id,{kind:'MINION',instanceId:m.instanceId},1,events);resolveDeaths(s,events);checkHeroDeath(s,events);if(s.phase==="GAME_OVER")break;}
     else{const roll=nextInt(s.rngState,2);s.rngState=roll.nextState;buffCreature(s,m,roll.value,1-roll.value,false,undefined,events);}
   }
   if(amount===24)for(const rarity of ['COMMON','RARE','EPIC'] as const)generateGrayV2(s,owner,d=>d.colors.includes('GRAY')&&d.rarity===rarity,events);
   if(amount===30){const roll=nextInt(s.rngState,100);s.rngState=roll.nextState;if(roll.value<5)giveGrayV2Card(s,owner,{instanceId:allocInstanceId(s),cardId:'dec12-gray-036'},events);else f.grayV2MallPoints=Math.min(30,(f.grayV2MallPoints??0)+24);}
 }else if(id==='gray-v2-087'){
   const color=mode.slice('gray-order-'.length) as ManaColor;if(!MANA_COLOR_ORDER.includes(color))return;
   const d=sample(s,getRandomCollectibleCards().filter(c=>c.colors.includes(color)&&c.rarity!=='LEGENDARY'&&!edenBlocksCard(s,owner,c.id)));if(!d)return;
   const roll=nextInt(s.rngState,4);s.rngState=roll.nextState;(p.grayV2Deliveries??=[]).push({card:{cardId:d.id,instanceId:allocInstanceId(s)},dueTurn:s.turnNumber+2*(roll.value+1),cardId:id});
 }
}

export function grayV2ReduceCost(card:CardInstance,amount:number):void{
 const d=findCardDef(card.cardId);if(!d||amount<=0)return;const discount={...card.coloredManaDiscount};
 let left=amount;
 for(const color of d.colors){const n=Math.min(left,Math.max(0,(d.manaCost.colored[color]??0)-(discount[color]??0)));if(n){discount[color]=(discount[color]??0)+n;left-=n;}}
 if(left&&d.manaCost.generic>0)discount.GENERIC=(discount.GENERIC??0)+Math.min(left,Math.max(0,d.manaCost.generic-(discount.GENERIC??0)));
 card.coloredManaDiscount=discount;
}
export function grayV2OnDraw(s:GameState,owner:PlayerId,card:CardInstance):void{
 const p=s.players[owner];
 p.grayV2OrderGroups=p.grayV2OrderGroups?.flatMap(group=>{
   if(!group.includes(card.instanceId))return [group];
   if(findCardDef(card.cardId)?.type==='CREATURE'){grayV2ReduceCost(card,2);return [];}
   const rest=group.filter(id=>id!==card.instanceId);return rest.length?[rest]:[];
 });
}

export function grayV2RedistributeCosts(s:GameState,owner:PlayerId):{increase:number;decrease:number}{
 const cards=[...s.players[owner].hand],increases=new Map<string,number>(),decreases=new Map<string,number>();
 const remaining=new Map(cards.map(c=>[c.instanceId,withInstanceManaCost(findCardDef(c.cardId)!,c,s,owner).cost]));
 let increase=0,decrease=0;
 for(let i=0;i<7&&cards.length;i++){const c=sample(s,[...cards])!;increases.set(c.instanceId,(increases.get(c.instanceId)??0)+1);increase++;}
 for(let i=0;i<7;i++){const c=sample(s,cards.filter(x=>(remaining.get(x.instanceId)??0)>0));if(!c)break;
   remaining.set(c.instanceId,(remaining.get(c.instanceId)??0)-1);decreases.set(c.instanceId,(decreases.get(c.instanceId)??0)+1);decrease++;
 }
 for(const c of cards)c.grayV2CostShift=(c.grayV2CostShift??0)+(increases.get(c.instanceId)??0)-(decreases.get(c.instanceId)??0);
 return {increase,decrease};
}
function resolveGrayV2Jackpot(s:GameState,owner:PlayerId,events:GameEvent[]):void{
 const p=s.players[owner],pool=[1,2,3,4,5,6,7],order:number[]=[];
 while(pool.length)order.push(sample(s,pool)!);
 const marker:Extract<GameEvent,{type:'GRAY_V2_JACKPOT_RESOLVED'}>={id:allocEventId(s),type:'GRAY_V2_JACKPOT_RESOLVED',playerId:owner,order,results:[]};
 events.push(marker);
 for(const result of order){
  const graveBefore=p.graveyard.length,phaseBefore=p.phasedOut.length,handBefore=p.hand.length;
  let shifts:{increase:number;decrease:number}|undefined;
  switch(result){
  case 1:{const cards=[...p.graveyard],removed:CardInstance[]=[];for(let i=0;i<7&&cards.length;i++)removed.push(sample(s,cards)!);
   p.graveyard=p.graveyard.filter(c=>!removed.some(x=>x.instanceId===c.instanceId));for(const c of removed)recordPermanentExile(s,owner,c);
   if(removed.length)events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:owner,count:p.graveyard.length,removedCardIds:removed.map(c=>c.cardId)});break;}
  case 2:{const candidates=getBoardMinions(p);for(let i=0;i<7&&candidates.length;i++){const m=sample(s,candidates)!;phaseCreature(s,m.instanceId,events,{turns:7,retryIfBoardFull:true});if(p.phasedOut.some(e=>e.minion.instanceId===m.instanceId))m.grayV2SevenReset=true;}break;}
  case 3:for(const color of MANA_COLOR_ORDER)generateGrayV2(s,owner,d=>d.colors.includes(color),events);break;
  case 4:drawCards(s,owner,7,events);break;
  case 5:shifts=grayV2RedistributeCosts(s,owner);break;
  case 6:{const cards=[...p.hand];for(let i=0;i<7&&cards.length;i++){const c=sample(s,cards)!;p.hand=p.hand.filter(x=>x.instanceId!==c.instanceId);addCardToGraveyard(s,owner,c,events,false);}break;}
  case 7:s.clock.remainingMs[owner]+=77000;emitClockUpdated(s,events);break;
  }
  const count=result===1?graveBefore-p.graveyard.length:result===2?p.phasedOut.length-phaseBefore:result===3||result===4?p.hand.length-handBefore:result===5?shifts?.increase??0:result===6?handBefore-p.hand.length:77;
  marker.results!.push({result,count:Math.max(0,count),...(shifts&&{decrease:shifts.decrease})});
 }
}

function resolveGrayV2Bouquet(s:GameState,owner:PlayerId,events:GameEvent[]):void{
 const sides=['player','ai'] as const;
 for(let round=0;;round++){
   const candidates=sides.map(side=>{
     const p=s.players[side],board=getBoardMinions(p).filter(m=>findCardDef(m.cardId)?.rarity!=='LEGENDARY'&&m.diveState?.level!=='ABYSSAL'&&m.health>0);
     return {side,board,grave:p.graveyard.filter(c=>findCardDef(c.cardId)?.rarity!=='LEGENDARY')};
   });
   if(candidates.some(c=>!c.board.length&&!c.grave.length))break;
   if(round>=3){const roll=nextInt(s.rngState,1_000_000);s.rngState=roll.nextState;if(roll.value>=1_000_000*Math.pow(.5,round-2))break;}
   let removed=0;
   for(const {side,board,grave} of candidates){
     if(board.length){const m=sample(s,board)!;exileCreature(s,m.instanceId,events);s.clock.remainingMs[side]+=30000;emitClockUpdated(s,events);removed++;}
     else{
       const cards:CardInstance[]=[];for(let i=0;i<5&&grave.length;i++)cards.push(sample(s,grave)!);
       const p=s.players[side];p.graveyard=p.graveyard.filter(c=>!cards.some(x=>x.instanceId===c.instanceId));
       for(const c of cards)recordPermanentExile(s,side,c);removed+=cards.length;events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:side,count:p.graveyard.length,removedCardIds:cards.map(c=>c.cardId)});
     }
   }
   for(const m of getBoardMinions(s.players[owner]))if(m.cardId==='dec12-gray-058')buffCreature(s,m,removed,removed,false,undefined,events);
 }
}

export function advanceGrayV2Outside(s:GameState,events:GameEvent[]):void{
 type Entry={side:PlayerId;cardId:string;minion?:PhasedOutMinion;field?:FieldInstance};
 const queue:Entry[]=[];
 for(const side of ['player','ai'] as const){
   const p=s.players[side];for(const entry of p.phasedOut)if(entry.grayV2Outside)queue.push({side,cardId:entry.minion.cardId,minion:entry});
   for(const field of p.grayV2OutsideFields??[])queue.push({side,cardId:field.cardId,field});
 }
 if(!queue.length)return;
 const cheapest=Math.min(...queue.map(e=>findCardDef(e.cardId)?.cost??Infinity));
 const chosen=sample(s,queue.filter(e=>(findCardDef(e.cardId)?.cost??Infinity)===cheapest));if(!chosen)return;
 const p=s.players[chosen.side];
 if(chosen.field){
   if(p.field)return;
   p.grayV2OutsideFields=p.grayV2OutsideFields?.filter(f=>f!==chosen.field);
   p.field=chosen.field;if(s.activePlayer===chosen.side){p.field.tapped=false;p.field.activatedUsedThisTurn=false;}
   events.push({id:allocEventId(s),type:'GRAY_V2_OUTSIDE_RETURNED',playerId:chosen.side,cardId:chosen.cardId,instanceId:p.field.instanceId});return;
 }
 const entry=chosen.minion;if(!entry)return;
 const slot=chooseFreeBoardSlot(p,entry.minion.slotIndex);if(slot===undefined)return;
 p.phasedOut=p.phasedOut.filter(e=>e!==entry);delete entry.grayV2Outside;putPhasedCreatureBack(s,chosen.side,entry,slot,events);
 applyGrayV2OutsideStatuses(s,chosen.side,entry.minion,events);
}

function applyGrayV2OutsideStatuses(s:GameState,side:PlayerId,m:MinionInstance,events:GameEvent[]):void{
 const ref={kind:'MINION' as const,instanceId:m.instanceId};
 events.push({id:allocEventId(s),type:'GRAY_V2_OUTSIDE_RETURNED',playerId:side,cardId:m.cardId,instanceId:m.instanceId});
 for(const [status,amount] of [['sleep',1],['vulnerable',3],['weakened',3]] as const)applyStatus(s,side,ref,status,amount,events);
 const roll=nextInt(s.rngState,4);s.rngState=roll.nextState;
 const pool=['poison','bleeding','burn','wet','freeze','phase'] as const,candidates=[...pool];let phaseTurns=0;
 for(let i=0;i<=roll.value;i++){
   const status=sample(s,candidates)!;if(status==='poison'||status==='freeze')applyStatus(s,side,ref,status,1,events);
   else{const r=nextInt(s.rngState,3);s.rngState=r.nextState;if(status==='phase')phaseTurns=r.value+1;else applyStatus(s,side,ref,status,r.value+1,events);}
 }
 if(phaseTurns&&m.health>0)phaseCreature(s,m.instanceId,events,{turns:phaseTurns,retryIfBoardFull:true});
 resolveDeaths(s,events);checkHeroDeath(s,events);
}
function returnGrayV2Rail(s:GameState,owner:PlayerId,events:GameEvent[]):void{
 const p=s.players[owner];
 // Return only our existing physical cards; generated future parcels/orders are not phases.
 for(const entry of [...p.phasedOut]){
   const slot=chooseFreeBoardSlot(p,entry.minion.slotIndex);if(slot===undefined)continue;
   const m=entry.minion,outside=entry.grayV2Outside,pug=entry.grayPugAway;
   p.phasedOut=p.phasedOut.filter(e=>e!==entry);delete m.timePhase;delete m.timePhaseWait;delete entry.grayV2Outside;
   putPhasedCreatureBack(s,owner,entry,slot,events);
   if(pug)grayPugReturnReward(s,owner,m,events);
   if(outside)applyGrayV2OutsideStatuses(s,owner,m,events);
 }
 if(!p.field&&p.grayV2OutsideFields?.length)p.field=p.grayV2OutsideFields.shift()!;
 for(const job of p.grayV2Luggage??[])giveGrayV2Card(s,owner,job.card,events);p.grayV2Luggage=[];
 for(const job of p.grayV2Boxes??[])giveGrayV2Card(s,owner,job.card,events);p.grayV2Boxes=[];
 p.grayV2Deliveries=p.grayV2Deliveries?.filter(job=>{if(job.cardId!=='gray-v2-045')return true;giveGrayV2Card(s,owner,job.card,events);return false;});
 p.timeJobs=p.timeJobs?.filter(job=>{if(job.kind==='DICE'){giveGrayV2Card(s,owner,job.card,events);return false;}if(job.kind==='TRAVEL'){giveGrayV2Card(s,owner,{...job.card,timeReturnX:job.x},events);return false;}return true;});
}
