/**
 * Gray V2 rest-platform and sacred-timeline effects.
 * The reducer owns each takeover marker, the server/store choose actual AI actions.
 * Never expose another seat's untriggered timeline assignments.
 */
import { getRandomCollectibleCards,findCardDef } from './cardRegistry';
import { allocEventId,allocInstanceId,buffCreature,emitClockUpdated,gainArmor,phaseCreature,placeMinionInSlot,syncActiveClockPlayer } from './effects';
import type { GameEvent } from './events';
import type { CardDefinition,CardInstance,GameState,PlayerId,PlayerState } from './types';
import { getBoardMinions } from './positioning';
import { nextInt } from './rng';
import { edenBlocksCard } from './whiteEden';
import { recordPermanentExile } from './grayTimeline';

export const GRAY_V2_REST_PLATFORM='gray-v2-090';
export const GRAY_V2_SACRED_TIMELINE='gray-v2-155';
export const grayV2TimelineThresholds=[675_000,450_000,225_000,45_000] as const;
export const grayV2TimelineLabels=['11:15','7:30','3:45','0:45'] as const;
export const grayV2TimelineOptions=[
  { id:'ROAR',th:'เสียงคำรามแห่งมังกรเวลา',en:'Roar of the Time Dragon' },
  { id:'JESTER',th:'เทพแห่งตัวตลกเส้นเวลา',en:'God of the Timeline Jesters' },
  { id:'IDLE',th:'เทพกาลเวลาที่ไม่เล่นเวลา',en:'God of Idle Time' },
  { id:'GIANTS',th:'เส้นเวลาผันผวน',en:'Unstable Timeline' },
] as const;
export type GrayV2TimelinePower=(typeof grayV2TimelineOptions)[number]['id'];

export function isGrayV2AutoTurn(s:GameState,owner:PlayerId):boolean {
  return s.phase==='PLAYING' && s.activePlayer===owner && s.players[owner].grayV2AutoTurn===s.turnNumber;
}
export function grayV2ActingSeat(s:GameState):PlayerId {
  return s.pendingBoardKeepChoice?.playerId??s.pendingDrawHandChoice?.playerId??
    (s.turnStep==='DECLARE_BLOCKERS' ? s.combat?.defendingPlayer : s.turnStep==='COMBAT_TRICKS' ? s.combat?.priorityPlayer : undefined)??s.activePlayer;
}
export function beginGrayV2AutoTurn(s:GameState,owner:PlayerId):void {
  if(s.phase!=='PLAYING')return;
  // A threshold may be crossed while this seat holds priority during the other
  // seat's turn. In that case reserve the next own turn rather than automating
  // the opponent's turn or taking over a non-owner seat.
  s.players[owner].grayV2AutoTurn=s.turnNumber+(s.activePlayer===owner?0:1);
}
export function clearGrayV2AutoTurn(s:GameState,owner:PlayerId):void {
  if((s.players[owner].grayV2AutoTurn??Infinity)<=s.turnNumber)delete s.players[owner].grayV2AutoTurn;
}

function rand(s:GameState,max:number):number{
  const r=nextInt(s.rngState,max);s.rngState=r.nextState;return r.value;
}
function sample<T>(s:GameState,pool:T[]):T|undefined {
  return pool.length?pool[rand(s,pool.length)]:undefined;
}
function give(s:GameState,owner:PlayerId,d:CardDefinition,events:GameEvent[],modifiers:Partial<CardInstance>={}):void{
  const c:CardInstance={...modifiers,cardId:d.id,instanceId:allocInstanceId(s)};
  if(edenBlocksCard(s,owner,d.id)){recordPermanentExile(s,owner,c);return;}
  const p=s.players[owner];p.hand.push(c);
  events.push({type:'CARD_DRAWN',id:allocEventId(s),playerId:owner,instanceId:c.instanceId,cardId:c.cardId,handCount:p.hand.length,deckRemaining:p.deck.length});
}
function pickReward(s:GameState,owner:PlayerId,filter:(d:CardDefinition)=>boolean):CardDefinition|undefined{
  return sample(s,getRandomCollectibleCards().filter(d=>filter(d)&&!d.startOfGameContract&&!edenBlocksCard(s,owner,d.id)));
}

export function rewardRestPlatformAfk(s:GameState,owner:PlayerId,events:GameEvent[]):void{
  const field=s.players[owner].field;if(field?.cardId!==GRAY_V2_REST_PLATFORM)return;
  field.grayV2RestAfks=(field.grayV2RestAfks??0)+1;
  if(field.grayV2RestAfks<2)return;
  field.grayV2RestAfks-=2;
  const rarity=rand(s,100)<70?'RARE':'EPIC';
  const d=pickReward(s,owner,d=>d.rarity===rarity&&d.colors.length===1&&d.colors[0]==='GRAY');
  if(d)give(s,owner,d,events,{coloredManaDiscount:{GRAY:Math.min(3,d.manaCost.colored.GRAY??0),GENERIC:Math.min(d.manaCost.generic,Math.max(0,3-(d.manaCost.colored.GRAY??0)))}});
}
export function markGrayV2TimelineContract(p:PlayerState):void {
  if([...p.deck,...p.hand].some(c=>c.cardId===GRAY_V2_SACRED_TIMELINE))p.grayV2Timeline={powers:[],fired:0};
}
export function offerGrayV2TimelineSetup(s:GameState):void{
  if(s.phase!=='PLAYING'||s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
  // First-player assignment first; the other's secret selection follows.
  const order:PlayerId[]=[s.firstPlayer,s.firstPlayer==='player'?'ai':'player'];
  for(const owner of order){
    const contract=s.players[owner].grayV2Timeline;
    if(!contract||contract.powers.length>=4)continue;
    s.pendingBoardKeepChoice={outcome:'GRAY_V2_TIMELINE_SETUP',playerId:owner,casterId:owner,casterCardId:GRAY_V2_SACRED_TIMELINE,
      sourceInstanceId:'gray-v2-timeline-'+owner+'-'+contract.powers.length,limit:1,casterMustMaximize:true,
      eligibleInstanceIds:grayV2TimelineOptions.map(x=>x.id).filter(id=>!contract.powers.includes(id))};
    syncActiveClockPlayer(s);return;
  }
}
export function settleGrayV2TimelineSetup(s:GameState,owner:PlayerId,ids:string[],_events:GameEvent[]):void{
  const p=s.pendingBoardKeepChoice,contract=s.players[owner].grayV2Timeline;
  if(!contract||p?.outcome!=='GRAY_V2_TIMELINE_SETUP'||p.playerId!==owner||ids.length!==1||!p.eligibleInstanceIds?.includes(ids[0]))throw Error('Invalid timeline assignment');
  const power=ids[0] as GrayV2TimelinePower;
  if(contract.powers.includes(power)||contract.powers.length>=4)throw Error('Duplicate timeline power');
  contract.powers.push(power);
  delete s.pendingBoardKeepChoice;
  offerGrayV2TimelineSetup(s);
  syncActiveClockPlayer(s);
}
export function addGrayV2TimelineTime(s:GameState,owner:PlayerId,events:GameEvent[]):void{
  s.clock.remainingMs[owner]+=120_000;emitClockUpdated(s,events);
}

const inAdvance=new WeakSet<GameState>();
export function advanceGrayV2TimelineOnClock(s:GameState,events:GameEvent[]):void{
  if(s.phase!=='PLAYING'||inAdvance.has(s))return;
  // Clock defeat precedes any milestone reward. A contract is not a time resurrection.
  if(s.clock.remainingMs.player<=0||s.clock.remainingMs.ai<=0)return;
  inAdvance.add(s);
  try{
    for(const owner of ['player','ai'] as const){
      const contract=s.players[owner].grayV2Timeline;if(!contract||contract.powers.length!==4)continue;
      while(contract.fired<4&&s.clock.remainingMs[owner]<=grayV2TimelineThresholds[contract.fired]){
        const stage=contract.fired++;
        const power=contract.powers[stage]!;
        events.push({type:'GRAY_V2_TIMELINE_TRIGGER',id:allocEventId(s),playerId:owner,power,stage});
        resolveGrayV2TimelinePower(s,owner,power,stage,events);
        if(s.phase!=='PLAYING')return;
      }
    }
  }finally{inAdvance.delete(s);}
}
export function resolveGrayV2TimelinePower(s:GameState,owner:PlayerId,power:GrayV2TimelinePower,stage:number,events:GameEvent[]):void{
  const p=s.players[owner];
  if(power==='ROAR'){
    for(const m of getBoardMinions(p))buffCreature(s,m,stage+2,stage+2,false,undefined,events);
  }else if(power==='JESTER'){
    for(const rarity of ['COMMON','RARE','EPIC','LEGENDARY'] as const){
      const count=rarity==='LEGENDARY'?(stage===3?1:0):stage+1;
      for(let i=0;i<count;i++){
        const d=pickReward(s,owner,d=>d.rarity===rarity);if(!d)continue;
        const pip=d.colors.find(c=>(d.manaCost.colored[c]??0)>0)??(d.manaCost.xColor??d.colors[0]??'GENERIC');
        give(s,owner,d,events,{fixedManaPip:pip});
      }
    }
  }else if(power==='IDLE'){
    beginGrayV2AutoTurn(s,owner);
    for(let i=0;i<stage+3;i++){
      const d=pickReward(s,owner,d=>stage===3||d.rarity!=='LEGENDARY');if(d)give(s,owner,d,events);
    }
  }else{
    const pool=getBoardMinions(p).filter(m=>m.diveState?.level!=='ABYSSAL'&&!m.soulHarvestSpent);
    const lower=[1,2,3,5][stage],upper=[3,4,5,7][stage];
    const count=Math.min(pool.length,lower+rand(s,upper-lower+1));
    const vacancies:number[]=[];
    for(let i=0;i<count;i++){
      const m=pool.splice(rand(s,pool.length),1)[0]!;
      const slot=m.slotIndex;phaseCreature(s,m.instanceId,events,{turns:1,retryIfBoardFull:true,sourceSpellId:GRAY_V2_SACRED_TIMELINE});
      if(p.phasedOut.some(e=>e.minion.instanceId===m.instanceId)&&p.board[slot]===null)vacancies.push(slot);
    }
    const giants=['dec12-gray-041','dec12-gray-042','dec12-gray-043','dec12-gray-044'].map(findCardDef).filter((d):d is CardDefinition=>!!d&&!d.retired&&d.type==='CREATURE');
    // A giant fills every slot actually vacated by a phased creature. It stays
    // in play normally; only the original creature has a phase-return timer.
    for(const slot of vacancies){
      const giant=sample(s,giants);if(!giant)continue;
      const m=placeMinionInSlot(s,owner,giant,allocInstanceId(s),slot,{isToken:true},events);
      gainArmor(s,owner,{kind:'MINION',instanceId:m.instanceId},stage+3+rand(s,3),events);
    }
  }
}
