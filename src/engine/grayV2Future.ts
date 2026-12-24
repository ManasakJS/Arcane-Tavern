import {findCardDef,getRandomCollectibleCards} from './cardRegistry';
import {allocInstanceId,checkClockExpiration,chooseFreeBoardSlot,placeMinionInSlot} from './effects';
import {spendGrayCardTime} from './grayCore';
import {nextInt} from './rng';
import {edenBlocksCard} from './whiteEden';
import type {GameEvent} from './events';
import type {GameAction,GameState,PendingBoardKeepChoice,PlayerId} from './types';

export const BUY_HOPE='gray-v2-085',PAST_GIFT='gray-v2-093',DISTURB_SIGN='gray-v2-123',TIME_GACHA='gray-v2-124';
export const GACHA_STOP='gray-gacha-stop',GACHA_PAY='gray-gacha-pay';
const opposite=(side:PlayerId):PlayerId=>side==='player'?'ai':'player';

export function buyGrayV2Hope(s:GameState,owner:PlayerId,x:number,_events:GameEvent[]):void{
 if(!Number.isInteger(x)||x<1||x>10)throw new Error('ซื้อความหวังจากอนาคต: เลือก X ตั้งแต่ 1 ถึง 10');
 const roll=nextInt(s.rngState,6);s.rngState=roll.nextState;
 // Generic Gray deliveries already handle actual owner starts, time acceleration,
 // hidden opponent projections, and Eden blocking. X belongs to this specific token.
 (s.players[owner].grayV2Deliveries??=[]).push({card:{cardId:PAST_GIFT,instanceId:allocInstanceId(s),createdToken:true,timeReturnX:x},
   dueTurn:s.turnNumber+2*(roll.value+5),cardId:BUY_HOPE});
}

export function installGrayV2Disturb(s:GameState,owner:PlayerId,sourceId:string):void{
 (s.players[owner].grayV2DisturbJobs??=[]).push({sourceId,remaining:3});
}
export function armGrayV2Disturb(s:GameState,owner:PlayerId):void{
 const p=s.players[owner];
 p.grayV2DisturbJobs=p.grayV2DisturbJobs?.filter(j=>j.remaining>0).map(j=>{
   const roll=nextInt(s.rngState,0x7fffffff);s.rngState=roll.nextState;
   return {...j,dueTurn:s.turnNumber+1,seed:roll.value};
 });
}
export function consumeGrayV2Disturb(before:GameState,after:GameState,action:GameAction,events:GameEvent[]):void{
 if(action.type!=='PLAY_CARD'||before.activePlayer!==action.playerId||!events.some(e=>e.type==='CARD_PLAYED'&&e.playerId===action.playerId&&e.instanceId===action.instanceId))return;
 const caster=opposite(action.playerId);
 const jobs=after.players[caster].grayV2DisturbJobs;if(!jobs)return;
 after.players[caster].grayV2DisturbJobs=jobs.flatMap(j=>{
   if(j.dueTurn!==before.turnNumber)return [j];
   return j.remaining>1?[{sourceId:j.sourceId,remaining:j.remaining-1}]:[];
 });
}
export function getGrayV2GachaOptions(paid:number,s:GameState,owner:PlayerId):string[]{
 return [GACHA_STOP,...(paid<100&&s.clock.remainingMs[owner]>=10000?[GACHA_PAY]:[])];
}
function offerGacha(s:GameState,owner:PlayerId,source:string,paid:number):void{
 const options=getGrayV2GachaOptions(paid,s,owner);
 s.pendingBoardKeepChoice={outcome:'GRAY_MODE_CHOICE',casterCardId:TIME_GACHA,sourceInstanceId:source,
   casterId:owner,playerId:owner,limit:1,casterMustMaximize:true,eligibleInstanceIds:options,grayV2GachaPaid:paid};
}
export function startGrayV2Gacha(s:GameState,owner:PlayerId,source:string):void{
 if(s.pendingBoardKeepChoice||s.pendingDrawHandChoice)return;
 offerGacha(s,owner,source,0);
}
function rewardGacha(s:GameState,owner:PlayerId,rarity:'EPIC'|'RARE',events:GameEvent[]):void{
 const p=s.players[owner],slot=chooseFreeBoardSlot(p);
 if(slot===undefined)return;
 const cards=getRandomCollectibleCards().filter(d=>d.type==='CREATURE'&&d.rarity===rarity&&!edenBlocksCard(s,owner,d.id));
 if(!cards.length)return;
 const roll=nextInt(s.rngState,cards.length);s.rngState=roll.nextState;
 const d=findCardDef(cards[roll.value].id);if(!d)return;
 placeMinionInSlot(s,owner,d,allocInstanceId(s),slot,{},events);
}
export function settleGrayV2Gacha(s:GameState,owner:PlayerId,mode:string,pending:PendingBoardKeepChoice|undefined,events:GameEvent[]):void{
 if(!pending||pending.casterCardId!==TIME_GACHA||pending.playerId!==owner||!pending.eligibleInstanceIds?.includes(mode))throw new Error('Invalid Time Gacha choice');
 if(mode===GACHA_STOP){rewardGacha(s,owner,'RARE',events);return;}
 if(mode!==GACHA_PAY||s.clock.remainingMs[owner]<10000)throw new Error('เวลาไม่พอจ่าย 10 วินาที');
 const chance=(pending.grayV2GachaPaid??0)+10;
 if(chance>100||chance<10||chance%10!==0)throw new Error('Invalid Gacha probability');
 spendGrayCardTime(s,owner,10000,events);
 checkClockExpiration(s,events);if(s.phase==='GAME_OVER')return;
 const roll=nextInt(s.rngState,100);s.rngState=roll.nextState;
 const result=chance===100||roll.value<chance;
 // Exactly one roll per explicit payment, one reward upon success or stop.
 if(result){rewardGacha(s,owner,'EPIC',events);return;}
 offerGacha(s,owner,pending.sourceInstanceId,chance);
}
