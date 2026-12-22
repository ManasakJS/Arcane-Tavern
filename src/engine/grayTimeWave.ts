import {getAllCards,getCardDef,getRandomCollectibleCards} from './cardRegistry';
import {addCardToGraveyard,allocEventId,allocInstanceId,buffCreature,chooseFreeBoardSlot,drawCards,emitClockUpdated,emitManaUpdated,exileCreature,findMinionOnBoard,gainResource,phaseCreature,placeMinionInSlot,putPhasedCreatureBack,removeCreatureFromCombatTracking} from './effects';
import {getEndTurnHandLimit} from './endTurnHandLimit';
import type {GameEvent} from './events';
import {GRAY_CORE,grayFreeReturnSlots,spendGrayCardTime} from './grayCore';
import {MANA_COLOR_ORDER} from './mana';
import {getBoardMinions,getFreeBoardSlots} from './positioning';
import {nextInt} from './rng';
import {MAX_MANA_PER_COLOR,type CardDefinition,type CardInstance,type GameAction,type GameState,type ManaColor,type ManaPool,type MinionInstance,type PlayerId} from './types';
import {getOpponentId} from './validation';

export const timeId=(n:number)=>'dec13-time-'+String(n).padStart(3,'0');
export const TIME_DRAGON='dec13-time-007';
export type TimeMode='HEADS'|'TAILS'|'OVER'|'UNDER';
export type TimeAction='STATION_ENTER'|'STATION_TAP'|'FISH'|'FUTURE_NOTES'|'DICE'|'COIN'|'THIEF'|'WAKE_KNIGHT'|'WAKE_DRAGON'|'HOURGLASS'|'BANK'|'PAWN'|'HEIR'|'WATCHER'|'TRAVEL'|'BELL'|'COIN_TWO'|'FLOWER';
export type TimePhase='JESTER'|'HEIR'|'HIDE'|'FROG'|'GATE_CAT'|'WALKER';
export type TimeJob =
  | {kind:'TRAIN';turns:number;count:number;refund:boolean}
  | {kind:'NOTES'|'BELL'|'SPIN';turns:number}
  | {kind:'DICE';turns:number;card:CardInstance}
  | {kind:'COIN';turns:number;turnsInitial:number;guess:TimeMode}
  | {kind:'HOURGLASS';turns:number;record:Partial<ManaPool>;total:number;castTurn:number}
  | {kind:'PAWN'|'PAWN_REWARD';turns:number}
  | {kind:'WATCH';turns:number;guess:TimeMode}
  | {kind:'TRAVEL';turns:number;card:CardInstance;x:number};
const chance=(s:GameState,n:number,cap=100)=>roll(s,cap)<n;
const sum=(p:Partial<ManaPool>)=>Object.values(p).reduce((a,b)=>a+(b??0),0);
const cap=(n:number)=>Math.max(0,Math.min(MAX_MANA_PER_COLOR,n));
const fresh=(s:GameState,cardId:string):CardInstance=>({cardId,instanceId:allocInstanceId(s)});
const find=(s:GameState,id:string)=>findMinionOnBoard(s,id)?.minion;
const timeElapsed=(s:GameState,side:PlayerId)=>Math.max(0,(s.clock.ownerTurnElapsedMs?.[side]??0)-(s.players[side].timeClockStartedAt??0));
const roll=(s:GameState,n:number)=>{const r=nextInt(s.rngState,n);s.rngState=r.nextState;return r.value;};
const sample=<T>(s:GameState,list:readonly T[])=>list.length?list[roll(s,list.length)]:undefined;
const add=(s:GameState,p:PlayerId,seconds:number,e:GameEvent[])=>{
  s.clock.remainingMs[p]=Math.max(0,s.clock.remainingMs[p]+seconds*1000);emitClockUpdated(s,e);
};
const temporary=(s:GameState,side:PlayerId,c:ManaColor,n:number,e:GameEvent[])=>{
  if(n<=0)return;
  const p=s.players[side];p.manaPool[c]+=n;
  p.timeTempMana={...p.timeTempMana,[c]:(p.timeTempMana?.[c]??0)+n};emitManaUpdated(s,side,e);
};
function store(s:GameState,p:PlayerId,job:TimeJob){
  const side=s.players[p];side.timeJobs=[...(side.timeJobs??[]),job];
}
function phase(s:GameState,m:MinionInstance,kind:TimePhase,e:GameEvent[],due=1){
  m.timePhase=kind;m.timePhaseWait=due;
  phaseCreature(s,m.instanceId,e,{turns:1,retryIfBoardFull:true});
}
function returnPhase(s:GameState,side:PlayerId,m:MinionInstance,events:GameEvent[]){
  const p=s.players[side],entry=p.phasedOut.find(x=>x.minion.instanceId===m.instanceId);
  if(!entry)return false;
  const slot=chooseFreeBoardSlot(p,m.slotIndex);
  if(slot===undefined||slot<0)return false;
  p.phasedOut=p.phasedOut.filter(c=>c!==entry);
  delete m.timePhase;delete m.timePhaseWait;
  putPhasedCreatureBack(s,side,entry,slot,events);
  return true;
}
function dieBank(s:GameState,owner:PlayerId,e:GameEvent[]){
  const p=s.players[owner],f=p.field;if(!f||f.cardId!==timeId(9))return;
  p.field=null;addCardToGraveyard(s,owner,{cardId:f.cardId,instanceId:f.instanceId},e);
  add(s,owner,-180,e);
}
export function timeBankPayment(s:GameState,owner:PlayerId,ms:number,e:GameEvent[]){
  const f=s.players[owner].field;
  if(!f||f.cardId!==timeId(9))return;
  f.timeBankSeconds=(f.timeBankSeconds??0)-Math.floor(ms/2000);
  if(f.timeBankSeconds<0)dieBank(s,owner,e);
}
function wake(s:GameState,m:MinionInstance,e:GameEvent[]){
  if(m.timeDragonAwake)return;
  m.timeDragonAwake=true;m.statuses.sleep=0;
  e.push({id:allocEventId(s),type:'TIME_DRAGON_AWAKENED',playerId:m.ownerId,instanceId:m.instanceId,slotIndex:m.slotIndex});
}
export function timeDragonIsAsleep(m:MinionInstance){return m.cardId===TIME_DRAGON&&!m.timeDragonAwake;}
export function timeCastModeOkay(def:CardDefinition,mode:TimeMode|undefined,x:number){
  if(def.id===timeId(2))return (mode==='HEADS'||mode==='TAILS')&&Number.isInteger(x)&&x>=1&&x<=10;
  if(def.id===timeId(12))return mode==='OVER'||mode==='UNDER';
  if(def.id===timeId(10))return mode===undefined&&Number.isInteger(x)&&x>=5&&x<=10;
  return mode===undefined;
}
function stableForecast(s:GameState,owner:PlayerId,guess:TimeMode,turns:number){
  if((chance(s,50)?'HEADS':'TAILS')!==guess){
    s.players[owner].hand.push(fresh(s,chance(s,80)?timeId(3):'dec12-gray-010'));
    return;
  }
  const collection=getRandomCollectibleCards().filter(c=>c.type==='CREATURE'&&c.colors.includes('GRAY')&&c.rarity!=='LEGENDARY');
  const tiers=(['COMMON','RARE','EPIC'] as const).filter(tier=>collection.some(c=>c.rarity===tier));
  const rarity=sample(s,tiers),d=sample(s,collection.filter(c=>c.rarity===rarity));
  if(d)s.players[owner].hand.push({...fresh(s,d.id),coloredManaDiscount:{GRAY:turns}});
}
function dice(s:GameState,owner:PlayerId,card:CardInstance,e:GameEvent[]){
  const value=roll(s,6)+1;
  if(value%2===0){add(s,owner,10*value,e);addCardToGraveyard(s,owner,card,e);return;}
  store(s,owner,{kind:'DICE',turns:value,card});
}
function randomFlower(s:GameState):NonNullable<CardInstance['timeFlower']>{
  const color=sample(s,MANA_COLOR_ORDER)!;
  return {color,amount:roll(s,['WHITE','BLACK','YELLOW','GRAY'].includes(color)?9:5)};
}
export function timeAct(s:GameState,owner:PlayerId,d:CardDefinition,source:string,e:GameEvent[],action:TimeAction,x=0,mode?:TimeMode,card?:CardInstance){
  const p=s.players[owner],m=find(s,source);
  switch(action){
    case 'STATION_ENTER':store(s,owner,{kind:'TRAIN',turns:1,count:3,refund:false});return;
    case 'STATION_TAP':spendGrayCardTime(s,owner,45_000,e);store(s,owner,{kind:'TRAIN',turns:1+roll(s,2),count:roll(s,4),refund:true});return;
    case 'FISH':{
      const pool=getAllCards().filter(c=>c.id!==d.id&&!c.retired&&!c.graveyardOnly&&c.rarity!=='LEGENDARY'&&c.name.includes('ปลา'));
      const limit=getEndTurnHandLimit(s,owner);
      while(p.hand.length<limit&&pool.length){
        const pick=sample(s,pool)!;
        p.hand.push({...fresh(s,pick.id),fixedManaPip:pick.colors.find(color=>(pick.manaCost.colored[color]??0)>0)??pick.colors[0]??'GENERIC'});
      }return;
    }
    case 'FUTURE_NOTES':store(s,owner,{kind:'NOTES',turns:3});return;
    case 'DICE':dice(s,owner,card??{cardId:d.id,instanceId:source},e);return;
    case 'COIN':if(mode)store(s,owner,{kind:'COIN',turns:x,turnsInitial:x,guess:mode});return;
    case 'THIEF':
      add(s,owner,-30,e);
      if(m&&chance(s,90))exileCreature(s,m.instanceId,e);
      return;
    case 'WAKE_KNIGHT':if(m){spendGrayCardTime(s,owner,20_000,e);m.statuses.sleep=0;}return;
    case 'WAKE_DRAGON':
      if(m&&!m.timeDragonAwake){
        spendGrayCardTime(s,owner,20_000,e);
        const attempts=m.timeDragonAttemptTurn===s.turnNumber?m.timeDragonAttemptCount??0:0;
        m.timeDragonAttemptTurn=s.turnNumber;m.timeDragonAttemptCount=attempts+1;
        if(chance(s,50+(m.timeDragonFailedAttempts??0)*75,10_000))wake(s,m,e);
        else m.timeDragonFailedAttempts=(m.timeDragonFailedAttempts??0)+1;
      }return;
    case 'HOURGLASS':{
      const record={...p.timeManaSpent};store(s,owner,{kind:'HOURGLASS',turns:3,record,total:sum(record),castTurn:s.turnNumber});return;
    }
    case 'BANK':if(p.field)p.field.timeBankSeconds=0;return;
    case 'PAWN':store(s,owner,{kind:'PAWN',turns:x});return;
    case 'HEIR':if(m){m.timeHeirAt=timeElapsed(s,owner);phase(s,m,'HEIR',e);}return;
    case 'WATCHER':if(mode)store(s,owner,{kind:'WATCH',turns:1,guess:mode});return;
    case 'TRAVEL':
      if(card?.timeReturnX!==undefined){
        const n=card.timeReturnX;p.maxManaPool.GRAY=cap(p.maxManaPool.GRAY+n);temporary(s,owner,'GRAY',n,e);
        addCardToGraveyard(s,owner,{instanceId:source,cardId:d.id},e);return;
      }
      if(card&&x>0){
        p.maxManaPool.GRAY=cap(p.maxManaPool.GRAY-x);
        p.manaPool.GRAY=Math.min(p.manaPool.GRAY,p.maxManaPool.GRAY);p.tappedLands.GRAY=Math.min(p.tappedLands.GRAY,p.maxManaPool.GRAY);
        store(s,owner,{kind:'TRAVEL',turns:roll(s,10)+1,x,card});emitManaUpdated(s,owner,e);
      }return;
    case 'BELL':store(s,owner,{kind:'BELL',turns:1});return;
    case 'COIN_TWO':p.timeTwoCoinTurn=s.turnNumber;store(s,owner,{kind:'SPIN',turns:1});return;
    case 'FLOWER':{const f=card?.timeFlower??randomFlower(s);if(f.amount)gainResource(s,owner,f.color,f.amount,d.id,e);return;}
  }
}
export function timeManaSpent(s:GameState,side:PlayerId,color:ManaColor,spent:number){
  if(spent<=0)return;
  const p=s.players[side];
  if(s.activePlayer===side)p.timeManaSpent={...p.timeManaSpent,[color]:(p.timeManaSpent?.[color]??0)+spent};
  const temp=p.timeTempMana?.[color]??0;
  if(temp)p.timeTempMana={...p.timeTempMana,[color]:Math.max(0,temp-spent)};
  if(s.activePlayer!==side)return;
  const used=sum(p.timeManaSpent??{});
  if(p.timeJobs?.some(j=>j.kind==='HOURGLASS'&&j.castTurn!==s.turnNumber&&used>=j.total))
    p.timeJobs=p.timeJobs.filter(j=>j.kind!=='HOURGLASS'||j.castTurn===s.turnNumber||used<j.total);
}
export function timeBeforeStart(s:GameState,side:PlayerId){
  s.clock.ownerTurnElapsedMs??={player:0,ai:0};
  const p=s.players[side];p.timeClockStartedAt=s.clock.ownerTurnElapsedMs[side];p.timeManaSpent={};p.timeCasts=0;p.timeTurnBusy=false;
  if(p.timeJobs?.some(j=>j.kind==='PAWN'&&j.turns===1)){
    p.timeAfkThisTurn=true;
    p.timeJobs=p.timeJobs.filter(j=>j.kind!=='PAWN'||j.turns!==1);
    store(s,side,{kind:'PAWN_REWARD',turns:2});
  }
}
export function timeTurnStart(s:GameState,side:PlayerId,e:GameEvent[]){
  const p=s.players[side],other=getOpponentId(side),opp=s.players[other];
  for(const q of [p,opp])for(const c of q.hand)if(c.cardId===timeId(20))c.timeFlower=randomFlower(s);
  // Pending forecasts watch the opponent's next full turn, not temporary combat priority.
  if(opp.timeJobs?.some(j=>j.kind==='WATCH'))opp.timeJobs=opp.timeJobs.map(j=>j.kind==='WATCH'?{...j,turns:Math.max(0,j.turns-1)}:j);
  const incoming=p.timeJobs??[];
  p.timeJobs=incoming.flatMap<TimeJob>(j=>j.kind==='WATCH'?[j]:j.turns>1?[{...j,turns:j.turns-1}]:[]);
  for(const j of incoming)if(j.kind!=='WATCH'&&j.turns<=1){
    switch(j.kind){
      case 'TRAIN':{
        const slots=grayFreeReturnSlots(s,side);
        for(const slot of slots.slice(0,j.count))placeMinionInSlot(s,side,getCardDef(GRAY_CORE.passenger),allocInstanceId(s),slot,{isToken:true},e);
        if(!slots.length&&j.count>0&&j.refund)add(s,side,15,e);
        break;
      }
      case 'NOTES':drawCards(s,side,4,e);break;
      case 'DICE':dice(s,side,j.card,e);break;
      case 'COIN':stableForecast(s,side,j.guess,j.turnsInitial);break;
      case 'HOURGLASS':{
        const portions=Object.fromEntries(MANA_COLOR_ORDER.map(c=>[c,Math.floor((j.record[c]??0)/2)])) as ManaPool;
        let spare=Math.floor(j.total/2)-sum(portions);
        for(const c of MANA_COLOR_ORDER){
          if(spare>0&&(j.record[c]??0)%2===1){portions[c]++;spare--;}
          temporary(s,side,c,portions[c],e);
        }
        break;
      }
      case 'PAWN_REWARD':{
        const pool=getRandomCollectibleCards().filter(c=>c.rarity==='EPIC'&&!c.graveyardOnly);
        for(let i=0;i<2;i++){
          const d=sample(s,pool);if(d){
            const coloredManaDiscount:CardInstance['coloredManaDiscount']=Object.fromEntries(d.colors.filter(color=>(d.manaCost.colored[color]??0)>0).map(c=>[c,1+roll(s,5)]));
            p.hand.push({...fresh(s,d.id),coloredManaDiscount});
          }
        }break;
      }
      case 'TRAVEL':p.hand.push({...j.card,timeReturnX:j.x});break;
      case 'BELL':p.timeBellTarget=roll(s,6)+1;break;
      case 'SPIN':if(chance(s,50))temporary(s,side,'GRAY',2,e);else drawCards(s,side,1,e);break;
    }
  }
  const bank=p.field;
  if(bank?.cardId===timeId(9)){
    add(s,side,-5,e);bank.timeBankSeconds=(bank.timeBankSeconds??0)+8;
    if(bank.timeBankSeconds>60)dieBank(s,side,e);
  }
  const ownOn=[...getBoardMinions(p)],oppOn=[...getBoardMinions(opp)];
  // Return attempts snapshot the isolated phase zones before removals this turn.
  for(const entry of [...p.phasedOut]){
    const m=entry.minion;
    if(m.timePhase&&['HIDE','FROG','WALKER'].includes(m.timePhase)){
      m.timePhaseWait=Math.max(0,(m.timePhaseWait??1)-1);
      const kind=m.timePhase;
      if(m.timePhaseWait===0&&returnPhase(s,side,m,e)){
        if(kind==='HIDE'&&(m.timeHideReturns??0)<3){m.timeHideReturns=(m.timeHideReturns??0)+1;buffCreature(s,m,0,1,false,undefined,e);}
        if(kind==='FROG')buffCreature(s,m,4,4,false,undefined,e);
      }
    }
  }
  for(const entry of [...opp.phasedOut]){
    const m=entry.minion;
    if(m.timePhase==='GATE_CAT'&&chance(s,50)&&returnPhase(s,other,m,e)){
      m.timeGateCatDone=true;buffCreature(s,m,3,3,false,undefined,e);if(!m.keywords.includes('REACH'))m.keywords.push('REACH');
    }
  }
  for(const m of oppOn)if(m.cardId===timeId(19)&&!m.timeGateCatDone&&chance(s,50))phase(s,m,'GATE_CAT',e);
  for(const m of [...ownOn,...oppOn]){
    if(m.ownerId===side&&m.cardId===TIME_DRAGON&&!m.timeDragonAwake){
      if(chance(s,50,10_000))wake(s,m,e);
      else m.statuses.sleep=1;
    }
    if(m.cardId===timeId(21)&&chance(s,80)){
      const row=s.players[m.ownerId].board,slot=sample(s,grayFreeReturnSlots(s,m.ownerId));
      if(slot===undefined)phase(s,m,'WALKER',e);
      else{
        const fromSlot=m.slotIndex;row[fromSlot]=null;row[slot]=m;m.slotIndex=slot;
        e.push({id:allocEventId(s),type:'CREATURE_MOVED',ownerId:m.ownerId,instanceId:m.instanceId,cardId:m.cardId,fromSlot,toSlot:slot});
      }
    }
  }
  for(const m of ownOn){
    if(m.cardId===timeId(5))m.statuses.sleep=1;
    if(m.cardId===timeId(17)&&m.timeSleeper){
      if(chance(s,50)){m.timeSleeper=false;m.statuses.sleep=0;}
      else{m.statuses.sleep=1;if((m.timeSleeperBuffs??0)<3){m.timeSleeperBuffs=(m.timeSleeperBuffs??0)+1;buffCreature(s,m,0,1,false,undefined,e);}}
    }
  }
  timeTick(s,side,e);
}
export function timeAfterPug(s:GameState,side:PlayerId,e:GameEvent[]){
 const p=s.players[side];
 for(const m of getBoardMinions(p).filter(c=>c.cardId===timeId(4)))if(chance(s,80)){
   const hit=sample(s,p.hand);
   if(hit){p.hand=p.hand.filter(c=>c.instanceId!==hit.instanceId);p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;}
   p.board[m.slotIndex]=null;removeCreatureFromCombatTracking(s,m.instanceId);
   s.permanentExileCount=(s.permanentExileCount??0)+(hit?2:1);
   e.push({id:allocEventId(s),type:'CREATURE_LEFT_BOARD',ownerId:side,instanceId:m.instanceId,cardId:m.cardId,destination:'EXILE'});
 }
}
export function timeMainPhase(s:GameState,side:PlayerId,e:GameEvent[]){
 const p=s.players[side],out=[...p.phasedOut],on=getBoardMinions(p);
 for(const m of on)if(m.cardId===timeId(6)&&chance(s,50))phase(s,m,'JESTER',e);
 for(const {minion:m} of out)if(m.timePhase==='JESTER'&&chance(s,50))returnPhase(s,side,m,e);
}
export function timeTick(s:GameState,side:PlayerId,e:GameEvent[]){
 const p=s.players[side];
 for(const {minion:m} of [...p.phasedOut])if(m.timePhase==='HEIR'&&m.enteredBoardAtTurn!==s.turnNumber&&m.timeHeirAttemptTurn!==s.turnNumber&&timeElapsed(s,side)>=(m.timeHeirAt??0)){
   if(!getFreeBoardSlots(p).length)continue;
   m.timeHeirAttemptTurn=s.turnNumber;if(chance(s,50))returnPhase(s,side,m,e);
 }
}
export function timeTurnEnd(s:GameState,owner:PlayerId,manuallyEnded:boolean,e:GameEvent[]){
  const p=s.players[owner],other=getOpponentId(owner),opp=s.players[other];
  const watches=(opp.timeJobs??[]).filter(j=>j.kind==='WATCH'&&j.turns===0);
  for(const j of watches)if(j.kind==='WATCH'){
    const time=timeElapsed(s,owner);
    const right=j.guess===(time>=45_000?'OVER':'UNDER');
    add(s,other,right?90:-90,e);if(right)drawCards(s,other,1,e);
  }
  if(watches.length)opp.timeJobs=opp.timeJobs?.filter(j=>j.kind!=='WATCH'||j.turns>0);
  if(p.timeBellTarget){
    const right=p.timeBellTarget===(p.timeCasts??0);
    delete p.timeBellTarget;
    if(right){p.maxManaPool.GRAY=cap(p.maxManaPool.GRAY+1);emitManaUpdated(s,owner,e);}
    add(s,owner,right?30:-30,e);
  }
  for(const m of getBoardMinions(p)){
    if(m.cardId===timeId(15))phase(s,m,'HIDE',e);
    if(m.cardId===timeId(16)&&!m.timeFrogDone&&m.enteredBoardAtTurn!==s.turnNumber&&manuallyEnded&&!p.timeTurnBusy){
      m.timeFrogDone=true;phase(s,m,'FROG',e,2);
    }
    if(m.cardId===timeId(17)){m.timeSleeper=true;m.statuses.sleep=1;}
  }
  delete p.timeAfkThisTurn;
  for(const c of MANA_COLOR_ORDER){
    const n=p.timeTempMana?.[c]??0;if(n>0)p.manaPool[c]=Math.max(0,p.manaPool[c]-n);
  }
  if(p.timeTempMana){delete p.timeTempMana;emitManaUpdated(s,owner,e);}
}
export function timeNoteAction(before:GameState,after:GameState,a:GameAction,e:GameEvent[]){
 const side=after.activePlayer,p=after.players[side];
 if(after.phase!=='PLAYING'||after===before)return;
 for(const q of Object.values(after.players))for(const c of q.hand)if(c.cardId===timeId(20)&&!c.timeFlower)c.timeFlower=randomFlower(after);
 if(before.turnNumber===after.turnNumber&&'playerId' in a&&a.playerId===side&&
   !['PICK_TURN_MANA','END_TURN','TICK_CLOCK','CONFIRM_MULLIGAN','RESOLVE_DRAW_HAND_CHOICE','RESOLVE_BOARD_KEEP_CHOICE'].includes(a.type))p.timeTurnBusy=true;
 if(after.turnStep==='MAIN_1'||after.turnStep==='MAIN_2'){
   const key=after.turnNumber+':'+after.turnStep;
   if(p.timeMainPhaseKey!==key){p.timeMainPhaseKey=key;timeMainPhase(after,side,e);}
 }
}
